/** Envio da confirmação pelo WhatsApp: uma vez por pedido, reenvio só do que falhou. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const PEDIDO = "3f2b1c4d-5e6f-4a70-8b91-0c1d2e3f4a5b";

type Envio = {
  pedido_id: string;
  evento: string;
  telefone: string;
  status: string;
  wamid?: string | null;
  erro?: string | null;
};
const db: { pedido: Record<string, unknown> | null; envios: Envio[] } = {
  pedido: null,
  envios: [],
};

/** Supabase falso: só o que o envio usa (pedidos.select e whatsapp_envios). */
function tabela(nome: string) {
  const filtros: Array<[string, unknown, "eq" | "in"]> = [];
  let op: "select" | "insert" | "update" = "select";
  let payload: Record<string, unknown> = {};
  const casa = (e: Envio) =>
    filtros.every(([c, v, t]) =>
      t === "eq"
        ? (e as Record<string, unknown>)[c] === v
        : (v as unknown[]).includes((e as Record<string, unknown>)[c]),
    );
  const q: Record<string, unknown> = {
    select: () => q,
    eq: (c: string, v: unknown) => (filtros.push([c, v, "eq"]), q),
    in: (c: string, v: unknown[]) => (filtros.push([c, v, "in"]), q),
    maybeSingle: async () => ({ data: nome === "pedidos" ? db.pedido : null, error: null }),
    insert: async (row: Omit<Envio, "status">) => {
      op = "insert";
      if (db.envios.some((e) => e.pedido_id === row.pedido_id && e.evento === row.evento)) {
        return { error: { code: "23505", message: "duplicate" } };
      }
      db.envios.push({ ...row, status: "enviando" });
      return { error: null };
    },
    update: (p: Record<string, unknown>) => ((op = "update"), (payload = p), q),
    then: (res: (v: unknown) => void) => {
      if (op === "update") {
        const alvo = db.envios.filter(casa);
        alvo.forEach((e) => Object.assign(e, payload));
        res({ data: alvo.map(() => ({ id: "x" })), error: null });
      } else res({ data: null, error: null });
    },
  };
  return q;
}

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: (t: string) => tabela(t) },
}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

const { enviarWhatsappConfirmacao } = await import("@/lib/whatsapp.server");

const respostaMeta = (ok: boolean) =>
  new Response(
    JSON.stringify(
      ok
        ? { messages: [{ id: "wamid.ABC" }] }
        : { error: { code: 132001, message: "Template does not exist" } },
    ),
    { status: ok ? 200 : 400 },
  );

beforeEach(() => {
  process.env.WHATSAPP_TOKEN = "tok";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  db.envios = [];
  db.pedido = {
    id: PEDIDO,
    status: "pagamento_confirmado",
    valor_total: 90,
    horario_entrega: "2026-12-12T15:00:00.000Z",
    observacoes: null,
    whatsapp_optin: true,
    clientes: { nome: "Ana Souza", telefone: "(61) 99999-0000" },
  };
  fetchMock.mockReset();
});

describe("enviarWhatsappConfirmacao", () => {
  it("envia uma vez só, para o número do cliente, e grava o wamid", async () => {
    fetchMock.mockResolvedValue(respostaMeta(true));
    expect(await enviarWhatsappConfirmacao(PEDIDO)).toEqual({ enviado: true, wamid: "wamid.ABC" });
    expect(await enviarWhatsappConfirmacao(PEDIDO)).toEqual({
      enviado: false,
      motivo: "Já enviado.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://graph.facebook.com/v23.0/123/messages");
    expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer tok" });
    expect(JSON.parse((init as RequestInit).body as string).to).toBe("5561999990000");
    expect(db.envios[0]).toMatchObject({ status: "enviado", wamid: "wamid.ABC" });
  });

  it("não envia sem aceite, sem pagamento ou sem configuração", async () => {
    db.pedido = { ...db.pedido!, whatsapp_optin: false };
    expect((await enviarWhatsappConfirmacao(PEDIDO)).enviado).toBe(false);
    db.pedido = { ...db.pedido!, whatsapp_optin: true, status: "pendente" };
    expect((await enviarWhatsappConfirmacao(PEDIDO)).enviado).toBe(false);
    delete process.env.WHATSAPP_TOKEN;
    expect(await enviarWhatsappConfirmacao(PEDIDO)).toEqual({
      enviado: false,
      motivo: "WhatsApp não configurado.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("registra a falha e o painel consegue reenviar", async () => {
    fetchMock.mockResolvedValueOnce(respostaMeta(false));
    const r = await enviarWhatsappConfirmacao(PEDIDO);
    expect(r.enviado).toBe(false);
    expect(db.envios[0]).toMatchObject({
      status: "falhou",
      erro: "132001 Template does not exist",
    });

    fetchMock.mockResolvedValueOnce(respostaMeta(true));
    expect((await enviarWhatsappConfirmacao(PEDIDO, { reenviar: true })).enviado).toBe(true);
    expect(db.envios[0]).toMatchObject({ status: "enviado", wamid: "wamid.ABC" });
    // Já enviado: o reenvio não manda de novo.
    expect((await enviarWhatsappConfirmacao(PEDIDO, { reenviar: true })).enviado).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
