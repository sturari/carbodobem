/**
 * Consulta de pagamento pela tela (polling do Pix / volta do Checkout Pro):
 * o pagamento precisa pertencer ao pedido informado, senão ninguém poderia
 * usar IDs de pagamento (sequenciais) para descobrir pedidos de outros.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

const PED = "11111111-1111-4111-8111-111111111111";
const OUTRO = "22222222-2222-4222-8222-222222222222";

const state = {
  payment: null as Record<string, unknown> | null,
  urls: [] as string[],
  aplicados: [] as Array<{ pedidoIdEsperado?: string | null }>,
};

vi.mock("@/lib/pedido-status.server", async () => {
  const { conferirPagamento } = await import("@/lib/mercadopago-pure");
  return {
    aplicarPagamentoMercadoPago: async (p: { payment: any; pedidoIdEsperado?: string | null }) => {
      state.aplicados.push({ pedidoIdEsperado: p.pedidoIdEsperado });
      const r = conferirPagamento({ ...p, valorPedido: 90 });
      return r.ok ? { ok: true, pedidoId: r.pedidoId, status: "pagamento_confirmado", confirmadoAgora: true } : r;
    },
    infoEntregaPedido: async () => ({ horario_entrega: null, retirada: false }),
  };
});

vi.stubGlobal("fetch", async (url: string) => {
  state.urls.push(String(url));
  return new Response(JSON.stringify(state.payment), { status: 200 });
});
process.env.MERCADOPAGO_ACCESS_TOKEN_TEST = "TEST-x";

const { sincronizarPagamentoPedido } = await import("../mercadopago.server");

describe("sincronizarPagamentoPedido", () => {
  beforeEach(() => {
    state.urls = [];
    state.aplicados = [];
    state.payment = {
      id: 123,
      status: "approved",
      external_reference: PED,
      transaction_amount: 90,
      currency_id: "BRL",
    };
  });

  it("aceita o pagamento do próprio pedido", async () => {
    const r = await sincronizarPagamentoPedido({ pedidoId: PED, paymentId: "123" });
    expect(r.status).toBe("aprovado");
    expect(r.pedido_id).toBe(PED);
    expect(state.aplicados[0]!.pedidoIdEsperado).toBe(PED);
  });

  it("recusa payment_id de outro pedido", async () => {
    await expect(sincronizarPagamentoPedido({ pedidoId: OUTRO, paymentId: "123" })).rejects.toThrow(
      /não pertence/,
    );
  });

  it("recusa pagamento sem external_reference (não cai no pedido informado)", async () => {
    state.payment = { ...state.payment, external_reference: undefined };
    await expect(sincronizarPagamentoPedido({ pedidoId: PED, paymentId: "123" })).rejects.toThrow(
      /não pertence/,
    );
  });

  it("valor pago menor que o pedido: não confirma", async () => {
    state.payment = { ...state.payment, transaction_amount: 1 };
    const r = await sincronizarPagamentoPedido({ pedidoId: PED, paymentId: "123" });
    expect(r.status).toBe("aguardando");
  });

  it("payment_id não numérico não chega à URL da API", async () => {
    state.payment = { results: [] } as never;
    await sincronizarPagamentoPedido({ pedidoId: PED, paymentId: "../../users/me" });
    expect(state.urls.every((u) => !u.includes(".."))).toBe(true);
    expect(state.urls[0]).toContain("/v1/payments/search");
  });
});
