import { describe, it, expect } from "vitest";
import { idsPedidosConvidadoDoUsuario } from "@/lib/pedidos-conta.server";

type Cliente = { id: string; email: string };
type Pedido = { id: string; cliente_id: string; user_id: string | null };

function admin(
  user: { email?: string; email_confirmed_at?: string | null },
  clientes: Cliente[],
  pedidos: Pedido[],
) {
  return {
    auth: { admin: { getUserById: async () => ({ data: { user }, error: null }) } },
    from(tabela: string) {
      const filtros: Array<(r: Record<string, unknown>) => boolean> = [];
      const chain: Record<string, unknown> = {
        select: () => chain,
        // ILIKE com escapes: converte o padrão em regex (sem curingas, pois o código escapa)
        ilike: (col: string, padrao: string) => {
          const literal = padrao.replace(/\\([\\%_])/g, "$1");
          filtros.push((r) => String(r[col]).toLowerCase() === literal.toLowerCase());
          return chain;
        },
        in: (col: string, vals: string[]) => {
          filtros.push((r) => vals.includes(String(r[col])));
          return chain;
        },
        is: (col: string, val: null) => {
          filtros.push((r) => r[col] === val);
          return chain;
        },
        then: (resolve: (v: unknown) => void) => {
          const base = (tabela === "clientes" ? clientes : pedidos) as unknown as Record<
            string,
            unknown
          >[];
          resolve({ data: base.filter((r) => filtros.every((f) => f(r))), error: null });
        },
      };
      return chain;
    },
  } as never;
}

const clientes: Cliente[] = [
  { id: "c1", email: "Ana_Lima@Example.com" }, // compra sem conta (maiúsculas diferentes)
  { id: "c2", email: "anaxlima@example.com" }, // parecido, mas é outra pessoa
];
const pedidos: Pedido[] = [
  { id: "p1", cliente_id: "c1", user_id: null },
  { id: "p2", cliente_id: "c1", user_id: "outro-usuario" }, // já é de uma conta
  { id: "p3", cliente_id: "c2", user_id: null },
];

describe("pedidos feitos sem conta aparecem para a conta do mesmo e-mail", () => {
  it("e-mail confirmado: traz os pedidos de convidado desse e-mail", async () => {
    const ids = await idsPedidosConvidadoDoUsuario(
      admin({ email: "ana_lima@example.com", email_confirmed_at: "2026-12-01" }, clientes, pedidos),
      "u1",
    );
    expect(ids).toEqual(["p1"]);
  });

  it("e-mail NÃO confirmado: não traz nada", async () => {
    const ids = await idsPedidosConvidadoDoUsuario(
      admin({ email: "ana_lima@example.com", email_confirmed_at: null }, clientes, pedidos),
      "u1",
    );
    expect(ids).toEqual([]);
  });

  it("'_' do e-mail não funciona como curinga (não pega o e-mail parecido)", async () => {
    const ids = await idsPedidosConvidadoDoUsuario(
      admin({ email: "ana_lima@example.com", email_confirmed_at: "2026-12-01" }, clientes, pedidos),
      "u1",
    );
    expect(ids).not.toContain("p3");
  });

  it("sem pedidos com esse e-mail: lista vazia", async () => {
    const ids = await idsPedidosConvidadoDoUsuario(
      admin({ email: "bia@example.com", email_confirmed_at: "2026-12-01" }, clientes, pedidos),
      "u1",
    );
    expect(ids).toEqual([]);
  });
});
