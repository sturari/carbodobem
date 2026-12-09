/**
 * WhatsApp (API oficial da Meta): regras puras, sem rede nem banco.
 *
 * Mensagem enviada hoje: confirmação de pagamento aprovado, pelo modelo
 * (template) "pedido_confirmado", em pt_BR, com um botão que abre a página
 * de acompanhamento do pedido. O texto do modelo fica cadastrado na Meta:
 *
 *   Oi, {{1}}! Recebemos o pagamento do seu pedido #{{2}} na Carbo do Bem.
 *
 *   Total: {{3}}
 *   {{4}}
 *
 *   Acompanhe o status do seu pedido pelo botão abaixo.
 *
 *   Botão (URL dinâmica): https://www.carbodobem.com.br/pedido/{{1}}
 */
import { createHmac, timingSafeEqual } from "crypto";

export const EVENTO_CONFIRMACAO = "confirmacao";
export const TEMPLATE_CONFIRMACAO_PADRAO = "pedido_confirmado";
export const IDIOMA_PADRAO = "pt_BR";

/**
 * Telefone digitado no checkout -> número internacional só com dígitos
 * ("(61) 99999-0000" -> "5561999990000"). Null se não der para usar.
 */
export function telefoneWhatsapp(telefone: string | null | undefined): string | null {
  const d = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return d;
  return null;
}

export const numeroPedido = (pedidoId: string) => pedidoId.slice(0, 8).toUpperCase();

export const primeiroNome = (nome: string | null | undefined) =>
  (nome ?? "").trim().split(/\s+/)[0] || "tudo bem";

// Espaço comum no lugar do não separável que o toLocaleString usa ("R$ 45,00").
const formatarTotal = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\s/g, " ");

/** "Entrega agendada para sexta-feira, 12/12, às 12:00." (horário de Brasília). */
export function descricaoEntrega(horario: string, retirada: boolean): string {
  const d = new Date(horario);
  const tz = "America/Sao_Paulo";
  const dia = d.toLocaleDateString("pt-BR", { timeZone: tz, weekday: "long" });
  const data = d.toLocaleDateString("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit" });
  const hora = d.toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  return `${retirada ? "Retirada na loja" : "Entrega"} agendada para ${dia}, ${data}, às ${hora}.`;
}

export type DadosConfirmacao = {
  pedidoId: string;
  nome: string | null;
  valorTotal: number;
  horarioEntrega: string;
  retirada: boolean;
};

/** Corpo da chamada POST /{phone-number-id}/messages da Cloud API. */
export function mensagemConfirmacao(
  para: string,
  dados: DadosConfirmacao,
  opcoes: { template?: string; idioma?: string } = {},
) {
  const texto = (t: string) => ({ type: "text" as const, text: t });
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: para,
    type: "template",
    template: {
      name: opcoes.template || TEMPLATE_CONFIRMACAO_PADRAO,
      language: { code: opcoes.idioma || IDIOMA_PADRAO },
      components: [
        {
          type: "body",
          parameters: [
            texto(primeiroNome(dados.nome)),
            texto(numeroPedido(dados.pedidoId)),
            texto(formatarTotal(dados.valorTotal)),
            texto(descricaoEntrega(dados.horarioEntrega, dados.retirada)),
          ],
        },
        // Botão "Acompanhar pedido": a URL base fica no modelo; aqui vai o final.
        { type: "button", sub_type: "url", index: "0", parameters: [texto(dados.pedidoId)] },
      ],
    },
  };
}

// ---------- webhook da Meta ----------

/** Confere o cabeçalho X-Hub-Signature-256 (HMAC-SHA256 do corpo com o App Secret). */
export function assinaturaMetaValida(
  corpo: string,
  cabecalho: string | null,
  segredo: string,
): boolean {
  if (!cabecalho?.startsWith("sha256=") || !segredo) return false;
  const esperado = createHmac("sha256", segredo).update(corpo, "utf8").digest("hex");
  const a = Buffer.from(cabecalho.slice(7), "utf8");
  const b = Buffer.from(esperado, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export type StatusEnvio = "enviando" | "enviado" | "entregue" | "lido" | "falhou";

const DA_META: Record<string, StatusEnvio> = {
  sent: "enviado",
  delivered: "entregue",
  read: "lido",
  failed: "falhou",
};

/** Ordem de avanço: um aviso atrasado ("entregue" depois de "lido") não volta o status. */
const ORDEM: Record<StatusEnvio, number> = {
  enviando: 0,
  enviado: 1,
  entregue: 2,
  lido: 3,
  falhou: 4,
};

export const avancaStatus = (atual: StatusEnvio, novo: StatusEnvio) =>
  novo === "falhou" ? atual !== "lido" && atual !== "entregue" : ORDEM[novo] > ORDEM[atual];

export type AtualizacaoStatus = { wamid: string; status: StatusEnvio; erro: string | null };

/** Extrai os avisos de status (enviado/entregue/lido/falhou) do corpo do webhook. */
export function statusDoWebhook(corpo: unknown): AtualizacaoStatus[] {
  const out: AtualizacaoStatus[] = [];
  const entries = (corpo as { entry?: unknown[] })?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const ch of changes) {
      const statuses = (ch as { value?: { statuses?: unknown[] } })?.value?.statuses;
      if (!Array.isArray(statuses)) continue;
      for (const s of statuses as Array<{
        id?: string;
        status?: string;
        errors?: Array<{ code?: number; title?: string; message?: string }>;
      }>) {
        const status = DA_META[s?.status ?? ""];
        if (!s?.id || !status) continue;
        const e = s.errors?.[0];
        out.push({
          wamid: s.id,
          status,
          erro: e ? `${e.code ?? ""} ${e.title ?? e.message ?? ""}`.trim() : null,
        });
      }
    }
  }
  return out;
}
