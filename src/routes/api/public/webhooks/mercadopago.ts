import { createFileRoute } from "@tanstack/react-router";
import { paymentIdValido, verifyMercadoPagoSignature } from "@/lib/mercadopago-pure";

/**
 * Webhook Mercado Pago (notificações de pagamento).
 * URL configurada no painel MP:
 *   https://<dominio>/api/public/webhooks/mercadopago
 *
 * Segurança, nesta ordem:
 * 1. assinatura `x-signature` (HMAC-SHA256 com MERCADOPAGO_WEBHOOK_SECRET),
 *    sobre o `data.id` da URL — o campo que o Mercado Pago assina;
 * 2. o corpo da notificação nunca é usado como verdade: o pagamento é lido
 *    de novo na API do MP com o nosso access token;
 * 3. `external_reference`, moeda e valor são conferidos contra o pedido no
 *    banco antes de qualquer mudança (ver aplicarPagamentoMercadoPago).
 * Repetir uma notificação válida não tem efeito: as transições são
 * idempotentes e o e-mail sai uma vez só.
 */
export const Route = createFileRoute("/api/public/webhooks/mercadopago")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
        const { getMercadoPagoConfig, consultarPagamentoMercadoPago } = await import(
          "@/lib/mercadopago.server"
        );
        let configurado = !!secret;
        try {
          getMercadoPagoConfig();
        } catch {
          configurado = false;
        }
        if (!secret || !configurado) {
          console.error("[MP webhook] segredos ausentes");
          return new Response("Missing config", { status: 500 });
        }

        const url = new URL(request.url);
        let body: { type?: string; action?: string; data?: { id?: string | number } } = {};
        try {
          body = await request.json();
        } catch {
          /* alguns pings vêm sem corpo */
        }

        // O MP assina o data.id da URL (minúsculo, quando alfanumérico).
        const dataIdUrl = url.searchParams.get("data.id");
        const dataId = (dataIdUrl ?? (body?.data?.id != null ? String(body.data.id) : ""))
          .trim()
          .toLowerCase();
        const okSig = verifyMercadoPagoSignature({
          signatureHeader: request.headers.get("x-signature"),
          requestId: request.headers.get("x-request-id"),
          dataId: dataId || null,
          secret,
        });
        if (!okSig) {
          console.warn("[MP webhook] assinatura inválida");
          return new Response("Invalid signature", { status: 401 });
        }

        const type = url.searchParams.get("type") || body?.type || body?.action || "";
        // Só eventos de pagamento, com id numérico (o id entra na URL da API).
        if (!type.includes("payment") || !paymentIdValido(dataId)) {
          return new Response("ok", { status: 200 });
        }

        let payment;
        try {
          payment = await consultarPagamentoMercadoPago(dataId);
        } catch {
          // 5xx faz o Mercado Pago tentar de novo mais tarde.
          return new Response("Payment fetch failed", { status: 502 });
        }

        try {
          const { aplicarPagamentoMercadoPago } = await import("@/lib/pedido-status.server");
          // Pagamento sem pedido nosso ou que não confere: responde 200 para o
          // MP não reenviar; o motivo fica no log.
          await aplicarPagamentoMercadoPago({ payment });
        } catch (error) {
          console.error("[MP webhook] erro ao atualizar pedido", error);
          return new Response("DB error", { status: 500 });
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
