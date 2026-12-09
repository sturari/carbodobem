/**
 * Aplica no pedido o resultado de um pagamento do Mercado Pago e, quando o
 * pagamento é aprovado, envia o e-mail "Pedido confirmado" ao cliente e o
 * aviso "Novo pedido pago" à loja — uma única vez, venha a aprovação do
 * webhook, da verificação na tela ou da rotina diária.
 *
 * Regras de transição (para não desfazer o trabalho da cozinha):
 * - aprovado  -> "pagamento_confirmado", só a partir de "pendente" ou "cancelado"
 *   (cancelado cobre o Pix pago depois de o pedido ter expirado);
 * - recusado/cancelado -> "cancelado", só a partir de "pendente";
 * - pedidos já "em_preparo", "saiu_para_entrega" ou "entregue" não mudam.
 */
import { ehRetirada } from "@/lib/retirada";
import {
  conferirPagamento,
  mapMercadoPagoStatus,
  type PagamentoParaConferir,
} from "@/lib/mercadopago-pure";

export type StatusPedidoPagamento = "pendente" | "pagamento_confirmado" | "cancelado";

/**
 * Porta de entrada para qualquer pagamento lido da API do Mercado Pago
 * (webhook, tela de confirmação, cartão, rotina diária, painel). Antes de
 * mexer no pedido, confere `external_reference` (e o pedido esperado, quando
 * houver) e, se aprovado, moeda e valor contra o `valor_total` do banco.
 * Pagamento que não confere não altera nada e fica registrado no log.
 */
export async function aplicarPagamentoMercadoPago(params: {
  payment: PagamentoParaConferir;
  pedidoIdEsperado?: string | null;
}): Promise<
  | { ok: true; pedidoId: string; status: StatusPedidoPagamento; confirmadoAgora: boolean }
  | { ok: false; motivo: string }
> {
  const { payment, pedidoIdEsperado } = params;
  const previa = conferirPagamento({ payment, pedidoIdEsperado, valorPedido: 0 });
  if (!previa.ok && previa.motivo !== "valor_divergente") {
    console.warn("[pagamento] ignorado", { payment: String(payment.id), motivo: previa.motivo });
    return { ok: false, motivo: previa.motivo };
  }
  const pedidoId = String(payment.external_reference).trim();

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: pedido, error } = await supabaseAdmin
    .from("pedidos")
    .select("id, valor_total")
    .eq("id", pedidoId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!pedido) {
    console.warn("[pagamento] pedido inexistente", { payment: String(payment.id), pedidoId });
    return { ok: false, motivo: "pedido_inexistente" };
  }

  const conferencia = conferirPagamento({
    payment,
    pedidoIdEsperado,
    valorPedido: Number(pedido.valor_total),
  });
  if (!conferencia.ok) {
    console.error("[pagamento] NÃO confere com o pedido — status não alterado", {
      payment: String(payment.id),
      pedidoId,
      motivo: conferencia.motivo,
      pago: payment.transaction_amount,
      moeda: payment.currency_id,
      devido: Number(pedido.valor_total),
    });
    return { ok: false, motivo: conferencia.motivo };
  }

  const status = mapMercadoPagoStatus(payment.status).pedidoStatus;
  const { confirmadoAgora } = await aplicarStatusPagamento({
    pedidoId,
    paymentId: String(payment.id),
    status,
  });
  return { ok: true, pedidoId, status, confirmadoAgora };
}

export async function aplicarStatusPagamento(params: {
  pedidoId: string;
  paymentId: string;
  status: StatusPedidoPagamento;
}): Promise<{ confirmadoAgora: boolean }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const salvarSoPagamento = async () => {
    const { error } = await supabaseAdmin
      .from("pedidos")
      .update({ mercadopago_payment_id: params.paymentId })
      .eq("id", params.pedidoId);
    if (error) throw new Error(error.message);
  };

  if (params.status === "pendente") {
    await salvarSoPagamento();
    return { confirmadoAgora: false };
  }

  const origens =
    params.status === "pagamento_confirmado" ? ["pendente", "cancelado"] : ["pendente"];
  const { data, error } = await supabaseAdmin
    .from("pedidos")
    .update({ status: params.status, mercadopago_payment_id: params.paymentId })
    .eq("id", params.pedidoId)
    .in("status", origens as Array<"pendente" | "cancelado">)
    .select("id");
  if (error) throw new Error(error.message);
  const mudou = (data?.length ?? 0) > 0;
  // Status não pôde mudar (ex.: já "em_preparo"): guarda só o pagamento.
  if (!mudou) await salvarSoPagamento();
  const confirmadoAgora = mudou && params.status === "pagamento_confirmado";
  if (confirmadoAgora) await enviarConfirmacaoPedido(params.pedidoId);
  return { confirmadoAgora };
}

/**
 * Monta, a partir do que está no banco, o e-mail "Pedido confirmado" do
 * cliente e o aviso "Novo pedido pago" da loja (carbodobemoficial@gmail.com),
 * e envia os dois, mais a confirmação pelo WhatsApp. Um envio falhar não
 * impede os outros.
 */
export async function enviarConfirmacaoPedido(pedidoId: string): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: pedido, error } = await supabaseAdmin
      .from("pedidos")
      .select(
        `
        id, user_id, valor_total, desconto, cupom_codigo, horario_entrega, observacoes,
        clientes:cliente_id ( nome, email, telefone ),
        enderecos:endereco_id ( cep, rua, numero, complemento, bairro, cidade, uf ),
        itens_pedido ( quantidade, preco_unitario, produtos:produto_id ( nome ) )
        `,
      )
      .eq("id", pedidoId)
      .maybeSingle();
    if (error || !pedido) throw new Error(error?.message ?? "Pedido não encontrado.");

    const cliente = pedido.clientes as unknown as {
      nome: string;
      email: string;
      telefone: string | null;
    } | null;

    const itens = (
      (pedido.itens_pedido ?? []) as Array<{
        quantidade: number;
        preco_unitario: number;
        produtos: { nome: string } | null;
      }>
    ).map((it) => ({
      nome: it.produtos?.nome ?? "Item",
      quantidade: it.quantidade,
      preco_unitario: Number(it.preco_unitario),
    }));
    const subtotal = Number(
      itens.reduce((s, it) => s + it.quantidade * it.preco_unitario, 0).toFixed(2),
    );
    const valorTotal = Number(pedido.valor_total);
    const desconto = Number(pedido.desconto ?? 0);
    const taxaEntrega = Math.max(0, Number((valorTotal - subtotal + desconto).toFixed(2)));
    const retirada = ehRetirada(pedido.observacoes);

    const { getPublicAppUrl } = await import("@/lib/mercadopago.server");
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    const comuns = {
      pedido_id: pedido.id,
      itens,
      subtotal,
      taxa_entrega: taxaEntrega,
      desconto,
      cupom: pedido.cupom_codigo ?? null,
      valor_total: valorTotal,
      horario_entrega: pedido.horario_entrega,
      endereco: pedido.enderecos,
      observacoes: pedido.observacoes,
      retirada,
    };

    if (cliente?.email) {
      try {
        await sendTemplateEmail("pedido-confirmado", cliente.email, {
          // Mesma chave em qualquer caminho: o Resend descarta envios repetidos.
          idempotencyKey: `pedido-confirmado-${pedido.id}`,
          templateData: {
            ...comuns,
            nome_cliente: cliente.nome,
            tracking_url: pedido.user_id ? null : `${getPublicAppUrl()}/pedido/${pedido.id}`,
          },
        });
      } catch (e) {
        console.error("[pedido] falha ao enviar confirmação ao cliente", pedidoId, e);
      }
    }

    try {
      // O destinatário é fixo no template (carbodobemoficial@gmail.com).
      await sendTemplateEmail("pedido-novo-admin", "", {
        idempotencyKey: `pedido-novo-admin-${pedido.id}`,
        templateData: {
          ...comuns,
          cliente: cliente
            ? { nome: cliente.nome, email: cliente.email, telefone: cliente.telefone }
            : undefined,
          admin_url: `${getPublicAppUrl()}/admin`,
        },
      });
    } catch (e) {
      console.error("[pedido] falha ao enviar aviso de novo pedido à loja", pedidoId, e);
    }
  } catch (e) {
    // O pagamento já foi registrado; falha de e-mail não pode derrubar o webhook.
    console.error("[pedido] falha ao enviar confirmação", pedidoId, e);
  }

  // WhatsApp do cliente (se ele aceitou no checkout). Independente dos e-mails.
  try {
    const { enviarWhatsappConfirmacao } = await import("@/lib/whatsapp.server");
    await enviarWhatsappConfirmacao(pedidoId);
  } catch (e) {
    console.error("[pedido] falha ao enviar WhatsApp", pedidoId, e);
  }
}

/** Dados de entrega para a tela de confirmação. */
export async function infoEntregaPedido(
  pedidoId: string,
): Promise<{ horario_entrega: string | null; retirada: boolean } | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("pedidos")
    .select("horario_entrega, observacoes")
    .eq("id", pedidoId)
    .maybeSingle();
  if (!data) return null;
  return { horario_entrega: data.horario_entrega, retirada: ehRetirada(data.observacoes) };
}
