/**
 * Regras de confirmação do pedido: o e-mail "Pedido confirmado" só sai quando
 * o pagamento é aprovado, uma vez, e o status não volta atrás.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

const state = {
  pedidos: {} as Record<string, { status: string; mercadopago_payment_id?: string | null }>,
  emails: [] as Array<{ template: string; to: string; key?: string }>,
};

function makeAdmin() {
  return {
    from() {
      const ctx: {
        mode: "select" | "update";
        patch: Record<string, unknown>;
        id?: string;
        statusIn?: string[];
      } = { mode: "select", patch: {} };
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = (col: string, val: string) => {
        if (col === "id") ctx.id = val;
        return chain;
      };
      chain.in = (col: string, vals: string[]) => {
        if (col === "status") ctx.statusIn = vals;
        return chain;
      };
      chain.update = (patch: Record<string, unknown>) => {
        ctx.mode = "update";
        ctx.patch = patch;
        return chain;
      };
      chain.maybeSingle = async () => {
        const p = ctx.id ? state.pedidos[ctx.id] : undefined;
        if (!p) return { data: null, error: null };
        return {
          data: {
            id: ctx.id,
            user_id: null,
            valor_total: 105,
            desconto: 0,
            cupom_codigo: null,
            horario_entrega: "2026-12-04T15:00:00.000Z",
            observacoes: null,
            clientes: { nome: "Ana", email: "ana@example.com" },
            enderecos: { cep: "70200000" },
            itens_pedido: [{ quantidade: 2, preco_unitario: 45, produtos: { nome: "Gnocchi" } }],
          },
          error: null,
        };
      };
      chain.then = (resolve: (v: unknown) => void) => {
        const p = ctx.id ? state.pedidos[ctx.id] : undefined;
        if (ctx.mode === "update" && p) {
          if (ctx.statusIn && !ctx.statusIn.includes(p.status))
            return resolve({ data: [], error: null });
          Object.assign(p, ctx.patch);
          return resolve({ data: [{ id: ctx.id }], error: null });
        }
        return resolve({ data: [], error: null });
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
vi.mock("@/lib/email-templates/send-email", () => ({
  sendTemplateEmail: async (template: string, to: string, opts: { idempotencyKey?: string }) => {
    state.emails.push({ template, to, key: opts?.idempotencyKey });
    return { sent: true };
  },
}));
vi.mock("@/lib/mercadopago.server", () => ({ getPublicAppUrl: () => "https://carbodobem.com.br" }));

const { aplicarStatusPagamento } = await import("../pedido-status.server");

describe("aplicarStatusPagamento", () => {
  beforeEach(() => {
    state.pedidos = {};
    state.emails = [];
  });

  it("Pix ainda pendente: grava o pagamento, não confirma nem envia e-mail", async () => {
    state.pedidos.p1 = { status: "pendente" };
    const r = await aplicarStatusPagamento({ pedidoId: "p1", paymentId: "10", status: "pendente" });
    expect(r.confirmadoAgora).toBe(false);
    expect(state.pedidos.p1).toMatchObject({ status: "pendente", mercadopago_payment_id: "10" });
    expect(state.emails).toHaveLength(0);
  });

  it("pagamento aprovado: confirma e envia o e-mail uma única vez", async () => {
    state.pedidos.p2 = { status: "pendente" };
    const a = await aplicarStatusPagamento({
      pedidoId: "p2",
      paymentId: "11",
      status: "pagamento_confirmado",
    });
    // webhook e tela verificando de novo: não pode reenviar
    const b = await aplicarStatusPagamento({
      pedidoId: "p2",
      paymentId: "11",
      status: "pagamento_confirmado",
    });
    expect(a.confirmadoAgora).toBe(true);
    expect(b.confirmadoAgora).toBe(false);
    expect(state.pedidos.p2!.status).toBe("pagamento_confirmado");
    expect(state.emails).toEqual([
      { template: "pedido-confirmado", to: "ana@example.com", key: "pedido-confirmado-p2" },
      { template: "pedido-novo-admin", to: "", key: "pedido-novo-admin-p2" },
    ]);
  });

  it("aviso repetido não desfaz o trabalho da cozinha", async () => {
    state.pedidos.p3 = { status: "em_preparo" };
    await aplicarStatusPagamento({
      pedidoId: "p3",
      paymentId: "12",
      status: "pagamento_confirmado",
    });
    await aplicarStatusPagamento({ pedidoId: "p3", paymentId: "12", status: "cancelado" });
    expect(state.pedidos.p3!.status).toBe("em_preparo");
    expect(state.emails).toHaveLength(0);
  });

  it("Pix pago depois de o pedido expirar: volta a confirmado", async () => {
    state.pedidos.p4 = { status: "cancelado" };
    const r = await aplicarStatusPagamento({
      pedidoId: "p4",
      paymentId: "13",
      status: "pagamento_confirmado",
    });
    expect(r.confirmadoAgora).toBe(true);
    expect(state.pedidos.p4!.status).toBe("pagamento_confirmado");
  });

  it("recusa só cancela pedido ainda pendente", async () => {
    state.pedidos.p5 = { status: "pendente" };
    state.pedidos.p6 = { status: "pagamento_confirmado" };
    await aplicarStatusPagamento({ pedidoId: "p5", paymentId: "14", status: "cancelado" });
    await aplicarStatusPagamento({ pedidoId: "p6", paymentId: "15", status: "cancelado" });
    expect(state.pedidos.p5!.status).toBe("cancelado");
    expect(state.pedidos.p6!.status).toBe("pagamento_confirmado");
  });
});
