/**
 * Envio pelo WhatsApp (API oficial da Meta, Cloud API).
 *
 * Variáveis de ambiente (Vercel):
 * - WHATSAPP_TOKEN            token permanente (usuário do sistema)
 * - WHATSAPP_PHONE_NUMBER_ID  identificação do número na Meta
 * - WHATSAPP_APP_SECRET       chave secreta do app (confere o webhook)
 * - WHATSAPP_VERIFY_TOKEN     senha escolhida por você para cadastrar o webhook
 * Opcionais: WHATSAPP_API_URL (padrão https://graph.facebook.com/v23.0),
 * WHATSAPP_TEMPLATE_CONFIRMACAO (padrão "pedido_confirmado"),
 * WHATSAPP_TEMPLATE_IDIOMA (padrão "pt_BR").
 *
 * Sem token ou número configurados, nada é enviado (o pedido segue normal).
 * Uma falha no WhatsApp nunca impede o pedido nem os e-mails.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ehRetirada } from "@/lib/retirada";
import { EVENTO_CONFIRMACAO, mensagemConfirmacao, telefoneWhatsapp } from "@/lib/whatsapp";

export function configWhatsapp() {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return null;
  return {
    token,
    phoneNumberId,
    apiUrl: (process.env.WHATSAPP_API_URL?.trim() || "https://graph.facebook.com/v23.0").replace(
      /\/+$/,
      "",
    ),
    template: process.env.WHATSAPP_TEMPLATE_CONFIRMACAO?.trim() || undefined,
    idioma: process.env.WHATSAPP_TEMPLATE_IDIOMA?.trim() || undefined,
  };
}

export type ResultadoWhatsapp =
  | { enviado: true; wamid: string }
  | { enviado: false; motivo: string };

/**
 * Manda a confirmação de pagamento aprovado ao cliente, uma vez por pedido.
 * `reenviar` (botão do painel) tenta de novo um envio que falhou.
 */
export async function enviarWhatsappConfirmacao(
  pedidoId: string,
  opcoes: { reenviar?: boolean } = {},
): Promise<ResultadoWhatsapp> {
  const cfg = configWhatsapp();
  if (!cfg) return { enviado: false, motivo: "WhatsApp não configurado." };

  const { data: pedido, error } = await supabaseAdmin
    .from("pedidos")
    .select(
      "id, status, valor_total, horario_entrega, observacoes, whatsapp_optin, clientes:cliente_id ( nome, telefone )",
    )
    .eq("id", pedidoId)
    .maybeSingle();
  if (error || !pedido)
    return { enviado: false, motivo: error?.message ?? "Pedido não encontrado." };
  if (!pedido.whatsapp_optin) return { enviado: false, motivo: "Cliente não aceitou o WhatsApp." };
  if (pedido.status === "pendente" || pedido.status === "cancelado") {
    return { enviado: false, motivo: "Pagamento não aprovado." };
  }
  const cliente = pedido.clientes as unknown as { nome: string; telefone: string | null } | null;
  const para = telefoneWhatsapp(cliente?.telefone);
  if (!para) return { enviado: false, motivo: "Telefone inválido." };

  // Reserva o envio: a chave (pedido, evento) garante uma mensagem só.
  const { error: reservaErro } = await supabaseAdmin
    .from("whatsapp_envios")
    .insert({ pedido_id: pedidoId, evento: EVENTO_CONFIRMACAO, telefone: para });
  if (reservaErro) {
    if (reservaErro.code !== "23505") return { enviado: false, motivo: reservaErro.message };
    if (!opcoes.reenviar) return { enviado: false, motivo: "Já enviado." };
    // Reenvio: só retoma o que falhou (ou travou em "enviando").
    const { data: retomado } = await supabaseAdmin
      .from("whatsapp_envios")
      .update({ status: "enviando", erro: null, wamid: null, telefone: para })
      .eq("pedido_id", pedidoId)
      .eq("evento", EVENTO_CONFIRMACAO)
      .in("status", ["falhou", "enviando"])
      .select("id");
    if (!retomado?.length) return { enviado: false, motivo: "Já enviado." };
  }

  const corpo = mensagemConfirmacao(
    para,
    {
      pedidoId,
      nome: cliente?.nome ?? null,
      valorTotal: Number(pedido.valor_total),
      horarioEntrega: pedido.horario_entrega,
      retirada: ehRetirada(pedido.observacoes),
    },
    { template: cfg.template, idioma: cfg.idioma },
  );

  let wamid: string | null = null;
  let erro: string | null = null;
  try {
    const res = await fetch(`${cfg.apiUrl}/${cfg.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { code?: number; message?: string };
    };
    wamid = json.messages?.[0]?.id ?? null;
    if (!res.ok || !wamid) {
      erro = `${json.error?.code ?? res.status} ${json.error?.message ?? "Falha no envio"}`.slice(
        0,
        300,
      );
    }
  } catch (e) {
    erro = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  }

  await supabaseAdmin
    .from("whatsapp_envios")
    .update(wamid && !erro ? { status: "enviado", wamid } : { status: "falhou", erro })
    .eq("pedido_id", pedidoId)
    .eq("evento", EVENTO_CONFIRMACAO);

  if (wamid && !erro) return { enviado: true, wamid };
  console.error("[whatsapp] falha ao enviar confirmação", pedidoId, erro);
  return { enviado: false, motivo: erro ?? "Falha no envio." };
}
