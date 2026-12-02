/**
 * Testes da rotina de manutenção: reconciliação de pedidos pendentes com o
 * Mercado Pago (fonte da verdade) e expiração de pedidos abandonados.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

type Pagamento = {
  id: number;
  status: string;
  external_reference?: string;
  transaction_amount?: number;
  currency_id?: string;
};
/** Pagamento do pedido `ref`, no valor dele (R$ 90). */
const pg = (id: number, status: string, ref: string, valor = 90): Pagamento => ({
  id,
  status,
  external_reference: ref,
  transaction_amount: valor,
  currency_id: "BRL",
});

type Updated = { id: string; patch: Record<string, unknown> };

const state = {
  pedidos: [] as Array<Record<string, unknown>>,
  updates: [] as Updated[],
  payments: {} as Record<string, Pagamento>,
  byPedido: {} as Record<string, Pagamento | null>,
};

function makeAdmin() {
  return {
    from() {
      const ctx: {
        mode: "select" | "update";
        patch: Record<string, unknown>;
        id?: string;
        statusEq?: string;
        statusIn?: string[];
      } = { mode: "select", patch: {} };

      const chain: Record<string, unknown> = {};
      const passthrough = ["select", "gte", "order", "limit", "lt"] as const;
      passthrough.forEach((m) => {
        chain[m] = () => chain;
      });
      chain.eq = (col: string, val: string) => {
        if (col === "id") ctx.id = val;
        if (col === "status") ctx.statusEq = val;
        return chain;
      };
      chain.in = (col: string, vals: string[]) => {
        if (col === "status") ctx.statusIn = vals;
        return chain;
      };
      // Leitura do pedido para conferir o valor: todos custam R$ 90.
      chain.maybeSingle = async () => ({
        data: ctx.id ? { id: ctx.id, valor_total: 90 } : null,
        error: null,
      });
      chain.update = (patch: Record<string, unknown>) => {
        ctx.mode = "update";
        ctx.patch = patch;
        return chain;
      };
      chain.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
        if (ctx.mode === "update") {
          if (ctx.id) {
            // Emula `.in("status", [...])`: só atualiza se o status atual estiver na lista.
            const atual = state.pedidos.find((p) => p.id === ctx.id);
            if (ctx.statusIn && atual && !ctx.statusIn.includes(String(atual.status))) {
              return Promise.resolve({ data: [], error: null }).then(resolve, reject);
            }
            state.updates.push({ id: ctx.id, patch: ctx.patch });
            return Promise.resolve({ data: [{ id: ctx.id }], error: null }).then(resolve, reject);
          }
          // update em lote (expiração)
          const alvo = state.pedidos.filter((p) => p.status === "pendente");
          alvo.forEach((p) => state.updates.push({ id: String(p.id), patch: ctx.patch }));
          return Promise.resolve({
            data: alvo.map((p) => ({ id: p.id })),
            error: null,
          }).then(resolve, reject);
        }
        const rows = state.pedidos.filter((p) => !ctx.statusEq || p.status === ctx.statusEq);
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
      };
      return chain;
    },
  };
}

vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return makeAdmin();
  },
}));

vi.mock("@/lib/mercadopago.server", () => ({
  consultarPagamentoMercadoPago: async (id: string) => {
    const p = state.payments[id];
    if (!p) throw new Error("pagamento não encontrado");
    return p;
  },
  buscarPagamentoPorPedido: async (pedidoId: string) => state.byPedido[pedidoId] ?? null,
  mapMercadoPagoStatus: (status: string) => ({
    pedidoStatus:
      status === "approved"
        ? "pagamento_confirmado"
        : status === "pending" || status === "in_process"
          ? "pendente"
          : "cancelado",
    pagamentoStatus: status,
  }),
}));

const { reconciliarPedidosPendentes, expirarPedidosPendentes } =
  await import("../manutencao-pedidos.server");

describe("reconciliarPedidosPendentes", () => {
  beforeEach(() => {
    state.pedidos = [];
    state.updates = [];
    state.payments = {};
    state.byPedido = {};
  });

  it("confirma pedido pendente cujo pagamento no MP está aprovado", async () => {
    state.pedidos = [
      { id: "00000000-0000-4000-8000-000000000001", status: "pendente", mercadopago_payment_id: "900", created_at: "x" },
    ];
    state.payments["900"] = pg(900, "approved", "00000000-0000-4000-8000-000000000001");

    const r = await reconciliarPedidosPendentes();

    expect(r.verificados).toBe(1);
    expect(r.atualizados).toBe(1);
    expect(r.detalhes[0]).toMatchObject({
      pedido_id: "00000000-0000-4000-8000-000000000001",
      de: "pendente",
      para: "pagamento_confirmado",
      payment_id: "900",
    });
    expect(state.updates[0]!.patch).toMatchObject({
      status: "pagamento_confirmado",
      mercadopago_payment_id: "900",
    });
  });

  it("encontra pagamento por external_reference quando o pedido não tem payment_id", async () => {
    state.pedidos = [
      { id: "00000000-0000-4000-8000-000000000002", status: "pendente", mercadopago_payment_id: null, created_at: "x" },
    ];
    state.byPedido["00000000-0000-4000-8000-000000000002"] = pg(555, "approved", "00000000-0000-4000-8000-000000000002");

    const r = await reconciliarPedidosPendentes();

    expect(r.atualizados).toBe(1);
    expect(state.updates[0]).toMatchObject({
      id: "00000000-0000-4000-8000-000000000002",
      patch: { status: "pagamento_confirmado", mercadopago_payment_id: "555" },
    });
  });

  it("não altera pedido que segue pendente no MP", async () => {
    state.pedidos = [
      { id: "00000000-0000-4000-8000-000000000003", status: "pendente", mercadopago_payment_id: "700", created_at: "x" },
    ];
    state.payments["700"] = pg(700, "pending", "00000000-0000-4000-8000-000000000003");

    const r = await reconciliarPedidosPendentes();

    expect(r.verificados).toBe(1);
    expect(r.atualizados).toBe(0);
    expect(state.updates).toHaveLength(0);
  });

  it("ignora pedido sem pagamento algum no Mercado Pago", async () => {
    state.pedidos = [
      { id: "00000000-0000-4000-8000-000000000004", status: "pendente", mercadopago_payment_id: null, created_at: "x" },
    ];
    const r = await reconciliarPedidosPendentes();
    expect(r.atualizados).toBe(0);
    expect(state.updates).toHaveLength(0);
  });

  it("uma falha isolada não interrompe os demais pedidos", async () => {
    state.pedidos = [
      { id: "00000000-0000-4000-8000-000000000005", status: "pendente", mercadopago_payment_id: "999", created_at: "x" },
      { id: "00000000-0000-4000-8000-000000000006", status: "pendente", mercadopago_payment_id: "901", created_at: "x" },
    ];
    // "999" não existe em state.payments → consulta lança erro.
    state.payments["901"] = pg(901, "approved", "00000000-0000-4000-8000-000000000006");

    const r = await reconciliarPedidosPendentes();

    expect(r.verificados).toBe(2);
    expect(r.atualizados).toBe(1);
    expect(state.updates).toHaveLength(1);
    expect(state.updates[0]!.id).toBe("00000000-0000-4000-8000-000000000006");
  });
});

describe("reconciliação: conferência do pagamento", () => {
  beforeEach(() => {
    state.pedidos = [];
    state.updates = [];
    state.payments = {};
    state.byPedido = {};
  });

  it("pagamento aprovado com valor menor que o pedido não confirma", async () => {
    state.pedidos = [{ id: "00000000-0000-4000-8000-000000000007", status: "pendente", mercadopago_payment_id: "910", created_at: "x" }];
    state.payments["910"] = pg(910, "approved", "00000000-0000-4000-8000-000000000007", 1);
    const r = await reconciliarPedidosPendentes();
    expect(r.atualizados).toBe(0);
    expect(state.updates).toHaveLength(0);
  });

  it("pagamento de outro pedido (external_reference diferente) é ignorado", async () => {
    state.pedidos = [{ id: "00000000-0000-4000-8000-000000000008", status: "pendente", mercadopago_payment_id: "911", created_at: "x" }];
    state.payments["911"] = pg(911, "approved", "00000000-0000-4000-8000-000000000009");
    const r = await reconciliarPedidosPendentes();
    expect(r.atualizados).toBe(0);
    expect(state.updates).toHaveLength(0);
  });

  it("pagamento em outra moeda não confirma", async () => {
    state.pedidos = [{ id: "00000000-0000-4000-8000-000000000007", status: "pendente", mercadopago_payment_id: "912", created_at: "x" }];
    state.payments["912"] = { ...pg(912, "approved", "00000000-0000-4000-8000-000000000007"), currency_id: "00000000-0000-4000-8000-00000000000SD" };
    const r = await reconciliarPedidosPendentes();
    expect(r.atualizados).toBe(0);
  });
});

describe("expirarPedidosPendentes", () => {
  beforeEach(() => {
    state.pedidos = [];
    state.updates = [];
  });

  it("cancela pedidos pendentes antigos", async () => {
    state.pedidos = [
      { id: "old-1", status: "pendente" },
      { id: "old-2", status: "pendente" },
      { id: "pago", status: "pagamento_confirmado" },
    ];

    const r = await expirarPedidosPendentes({ horas: 24 });

    expect(r.cancelados).toBe(2);
    expect(state.updates.map((u) => u.id)).toEqual(["old-1", "old-2"]);
    expect(state.updates[0]!.patch).toMatchObject({ status: "cancelado" });
  });

  it("não cancela nada quando não há pendentes", async () => {
    state.pedidos = [{ id: "pago", status: "entregue" }];
    const r = await expirarPedidosPendentes();
    expect(r.cancelados).toBe(0);
    expect(state.updates).toHaveLength(0);
  });
});
