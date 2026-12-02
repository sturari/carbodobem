import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock, CheckCircle2, Clock, Loader2, RefreshCw, XCircle } from "lucide-react";
import React from "react";

import { confirmarPagamentoMercadoPago } from "@/lib/mercadopago.functions";
import { useCart } from "@/lib/cart-store";
import { descreverHorarioEntrega } from "@/lib/entrega-texto";
import { ENDERECO_LOJA_TEXTO } from "@/lib/retirada";

export const Route = createFileRoute("/checkout/sucesso")({
  validateSearch: (search: Record<string, unknown>) => {
    const pick = (v: unknown): string | undefined => {
      let val: unknown = v;
      if (Array.isArray(val)) val = val.find((x) => x != null && x !== "null" && x !== "");
      if (val == null) return undefined;
      const s = String(val);
      return s === "null" || s === "" ? undefined : s;
    };
    return {
      pedido: pick(search.pedido) ?? pick(search.external_reference),
      status: pick(search.status) ?? pick(search.collection_status),
      payment_id: pick(search.payment_id),
      collection_id: pick(search.collection_id),
      collection_status: pick(search.collection_status),
    };
  },
  head: () => ({
    meta: [
      { title: "Confirmação do pedido — Carbo do Bem" },
      {
        name: "description",
        content: "Acompanhe a confirmação do pagamento e o status do seu pedido.",
      },
      { property: "og:title", content: "Confirmação do pedido — Carbo do Bem" },
      {
        property: "og:description",
        content: "Status do pagamento e do seu pedido na Carbo do Bem.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Sucesso,
});

type UiStatus = "aprovado" | "pendente" | "recusado" | "aguardando";

function normalizar(raw?: string | null): UiStatus {
  if (!raw) return "aguardando";
  if (["approved", "aprovado"].includes(raw)) return "aprovado";
  if (["rejected", "failure", "cancelled", "recusado"].includes(raw)) return "recusado";
  if (["pending", "in_process", "pendente"].includes(raw)) return "pendente";
  return "aguardando";
}

function Sucesso() {
  const { pedido, status, payment_id, collection_id, collection_status } = Route.useSearch();
  const fnConfirmarPagamento = useServerFn(confirmarPagamentoMercadoPago);
  const [statusConfirmado, setStatusConfirmado] = React.useState<string | null>(null);
  const [entrega, setEntrega] = React.useState<{
    horario_entrega: string | null;
    retirada: boolean;
  } | null>(null);
  const [erro, setErro] = React.useState<string | null>(null);
  const [carregando, setCarregando] = React.useState(false);

  const paymentId = payment_id || collection_id;

  const confirmar = React.useCallback(async () => {
    // Sem o pedido não há o que conferir (o servidor exige os dois juntos).
    if (!pedido) return;
    setCarregando(true);
    setErro(null);
    try {
      const res = await fnConfirmarPagamento({
        data: { pedido_id: pedido, payment_id: paymentId },
      });
      setStatusConfirmado(res.status);
      if (res.entrega) setEntrega(res.entrega);
    } catch (e: unknown) {
      // Nunca expor detalhes técnicos (validação/zod/erros do provedor) ao cliente.
      console.error("[checkout/sucesso] falha ao confirmar pagamento", e);
      setErro(
        "Não conseguimos confirmar o pagamento agora. Tente atualizar em alguns instantes — se o pagamento foi aprovado, você receberá o e-mail de confirmação.",
      );
    } finally {
      setCarregando(false);
    }
  }, [fnConfirmarPagamento, paymentId, pedido]);

  React.useEffect(() => {
    void confirmar();
  }, [confirmar]);

  const finalStatus = normalizar(statusConfirmado || collection_status || status);

  const limparCarrinho = useCart((s) => s.limpar);
  React.useEffect(() => {
    if (finalStatus === "aprovado") limparCarrinho();
  }, [finalStatus, limparCarrinho]);

  const config =
    finalStatus === "recusado"
      ? {
          Icon: XCircle,
          color: "text-destructive",
          titulo: "Pagamento não concluído",
          msg: "Seu pagamento não foi aprovado. Tente novamente ou use outro método de pagamento.",
        }
      : finalStatus === "pendente"
        ? {
            Icon: Clock,
            color: "text-warm",
            titulo: "Pagamento em processamento",
            msg: "Recebemos seu pedido e o Mercado Pago está processando o pagamento. Assim que for aprovado, começamos a preparar sua refeição — você também receberá a confirmação por e-mail.",
          }
        : finalStatus === "aprovado"
          ? {
              Icon: CheckCircle2,
              color: "text-primary",
              titulo: "Pedido confirmado!",
              msg: "Pagamento aprovado. Em breve você receberá a confirmação por e-mail e WhatsApp.",
            }
          : {
              Icon: Clock,
              color: "text-warm",
              titulo: "Aguardando confirmação",
              msg: "Seu pedido foi criado e estamos aguardando a confirmação do Mercado Pago. Isso pode levar alguns instantes — atualize para verificar novamente.",
            };

  const { Icon } = config;
  const mostrarAtualizar = finalStatus === "pendente" || finalStatus === "aguardando";

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center rounded-2xl border border-border/70 bg-card p-8 shadow-sm">
        <Icon className={`mx-auto h-16 w-16 ${config.color}`} />
        <h1 className="mt-4 font-display text-2xl font-bold">{config.titulo}</h1>
        <p className="mt-2 text-muted-foreground">{config.msg}</p>

        {entrega &&
          finalStatus !== "recusado" &&
          descreverHorarioEntrega(entrega.horario_entrega) && (
            <div className="mt-5 rounded-xl bg-secondary px-4 py-3 text-left">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary">
                <CalendarClock className="h-4 w-4" />
                {entrega.retirada ? "Retirada na loja" : "Entrega agendada"}
              </p>
              <p className="mt-1 font-display text-base font-semibold text-foreground first-letter:uppercase">
                {descreverHorarioEntrega(entrega.horario_entrega)}
              </p>
              {entrega.retirada && (
                <p className="mt-1 text-xs text-muted-foreground">{ENDERECO_LOJA_TEXTO}</p>
              )}
            </div>
          )}

        <div className="mt-4 space-y-1 text-xs text-muted-foreground">
          {pedido && (
            <p>
              Número do pedido: <span className="font-mono">{pedido.slice(0, 8)}</span>
            </p>
          )}
          {paymentId && (
            <p>
              Pagamento: <span className="font-mono">{paymentId}</span>
            </p>
          )}
          <p>
            Status: <span className="font-semibold capitalize text-foreground">{finalStatus}</span>
          </p>
        </div>

        {erro && <p className="mt-3 text-xs text-destructive">{erro}</p>}

        <div className="mt-6 flex flex-col items-center gap-2">
          {mostrarAtualizar && (
            <button
              type="button"
              onClick={() => void confirmar()}
              disabled={carregando}
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              {carregando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Atualizar status
            </button>
          )}
          <Link
            to="/"
            className="inline-block rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Voltar à loja
          </Link>
        </div>

        <div className="mt-6 rounded-xl border border-primary/20 bg-primary/5 p-4 text-left text-sm">
          <p className="font-semibold">Quer acompanhar esse e outros pedidos mais facilmente?</p>
          <p className="mt-1 text-muted-foreground">
            Crie uma conta em segundos <strong>com o mesmo e-mail usado neste pedido</strong>:
            depois de confirmar o e-mail, este e os próximos pedidos aparecem em “Meus pedidos”.
          </p>
          <Link
            to="/auth"
            search={{ redirect: "/meus-pedidos" }}
            className="mt-3 inline-block rounded-full border border-primary px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition"
          >
            Criar conta
          </Link>
        </div>
      </div>
    </div>
  );
}
