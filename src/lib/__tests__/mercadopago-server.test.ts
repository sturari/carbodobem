/**
 * Testes de integração para `criarPedidoBase` — orquestração de banco
 * (cliente, endereço, pedido, itens) + validação de estoque, cobertura e
 * cálculo de valor_total. O cliente do Supabase é mockado por tabela.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

type Insert = { table: string; data: unknown };

type Scenario = {
  areas: Array<{ cep_inicio: string; cep_fim: string; taxa_entrega: number }>;
  produtos: Array<{
    id: string;
    nome: string;
    preco: number | string;
    ativo: boolean;
    estoque: number;
  }>;
  failInsertOn?: string;
  cupons?: Array<{
    codigo: string;
    percentual: number;
    ativo: boolean;
    apenas_primeira_compra: boolean;
    valido_ate: string | null;
  }>;
  /** Resposta da função cliente_ja_comprou. */
  jaComprou?: boolean;
  rpcChamadas?: unknown[];
};

const state: { supabase: unknown; inserts: Insert[]; scenario: Scenario | null } = {
  supabase: null,
  inserts: [],
  scenario: null,
};

function makeSupabaseMock(scenario: Scenario) {
  state.inserts = [];
  const from = (table: string) => {
    let insertData: unknown = null;
    let mode: "select" | "insert" = "select";

    const terminate = (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
      try {
        if (mode === "insert") {
          if (scenario.failInsertOn === table) {
            return Promise.resolve({
              data: null,
              error: { message: `Falha simulada em ${table}` },
            }).then(resolve, reject);
          }
          const arr = Array.isArray(insertData) ? insertData : [insertData];
          arr.forEach((row) => state.inserts.push({ table, data: row }));
          return Promise.resolve({ error: null }).then(resolve, reject);
        }
        if (table === "areas_cobertura") {
          return Promise.resolve({ data: scenario.areas, error: null }).then(resolve, reject);
        }
        if (table === "produtos") {
          return Promise.resolve({ data: scenario.produtos, error: null }).then(resolve, reject);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve, reject);
      } catch (e) {
        return Promise.reject(e).then(null, reject);
      }
    };

    const chain: Record<string, unknown> = {};
    let eqValor: unknown = null;
    const methods = ["select", "in", "order", "not", "or"] as const;
    methods.forEach((m) => {
      chain[m] = () => chain;
    });
    chain.eq = (_col: string, v: unknown) => {
      eqValor = v;
      return chain;
    };
    chain.maybeSingle = async () => {
      if (table === "cupons") {
        return {
          data: (scenario.cupons ?? []).find((c) => c.codigo === eqValor) ?? null,
          error: null,
        };
      }
      return { data: null, error: null };
    };
    chain.insert = (d: unknown) => {
      mode = "insert";
      insertData = d;
      return chain;
    };
    chain.single = async () => {
      if (mode === "insert") {
        if (scenario.failInsertOn === table) {
          return { data: null, error: { message: `Falha simulada em ${table}` } };
        }
        const rec = Array.isArray(insertData) ? insertData[0] : insertData;
        const id = `${table}-id-${state.inserts.length + 1}`;
        state.inserts.push({ table, data: rec });
        return { data: { id }, error: null };
      }
      return { data: null, error: null };
    };
    chain.then = terminate;
    return chain;
  };
  const rpc = async (nome: string, args: unknown) => {
    (scenario.rpcChamadas ??= []).push({ nome, args });
    return { data: scenario.jaComprou ?? false, error: null };
  };
  return { from, rpc };
}

vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return state.supabase;
  },
}));

vi.mock("@/lib/email-templates/send-email", () => ({
  sendTemplateEmail: vi.fn(async () => ({ sent: true })),
}));

import { criarPedidoBase, getPublicAppUrl } from "../mercadopago.server";

const baseInput = {
  cliente: {
    nome: "João Teste",
    telefone: "61999999999",
    email: "joao@example.com",
    cpf: "12345678909",
  },
  endereco: {
    cep: "71500000",
    rua: "SHIN QL 1",
    numero: "10",
    complemento: null,
    bairro: "Lago Norte",
    cidade: "Brasília",
    uf: "DF",
  },
  horario_entrega: "hoje 09:00-12:00",
  itens: [{ produto_id: "p1", quantidade: 2 }],
  observacoes: null,
};

describe("criarPedidoBase", () => {
  beforeEach(() => {
    state.inserts = [];
    state.scenario = null;
    state.supabase = null;
  });

  it("cria cliente, endereço, pedido e itens quando estoque é suficiente", async () => {
    state.supabase = makeSupabaseMock({
      areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 15 }],
      produtos: [{ id: "p1", nome: "Salmão", preco: 50, ativo: true, estoque: 10 }],
    });

    const result = await criarPedidoBase({ ...baseInput });

    expect(result.pedidoId).toMatch(/^pedidos-id-/);
    expect(result.subtotal).toBe(100);
    expect(result.taxaEntrega).toBe(15);
    expect(result.valorTotal).toBe(115);
    expect(result.itensCalc).toHaveLength(1);
    expect(result.itensCalc[0]).toMatchObject({
      produto_id: "p1",
      quantidade: 2,
      preco_unitario: 50,
    });

    const tables = state.inserts.map((i) => i.table);
    expect(tables).toContain("clientes");
    expect(tables).toContain("enderecos");
    expect(tables).toContain("pedidos");
    expect(tables).toContain("itens_pedido");

    // CPF não vaza para tabela clientes.
    const cliente = state.inserts.find((i) => i.table === "clientes")!.data as Record<
      string,
      unknown
    >;
    expect(cliente).not.toHaveProperty("cpf");
    expect(cliente.email).toBe("joao@example.com");

    // valor_total gravado no pedido bate com o retornado.
    const pedido = state.inserts.find((i) => i.table === "pedidos")!.data as Record<
      string,
      unknown
    >;
    expect(pedido.valor_total).toBe(115);
    expect(pedido.status).toBe("pendente");
  });

  it("rejeita quando produto está sem estoque suficiente e não grava nada", async () => {
    state.supabase = makeSupabaseMock({
      areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 15 }],
      produtos: [{ id: "p1", nome: "Salmão", preco: 50, ativo: true, estoque: 1 }],
    });

    await expect(criarPedidoBase({ ...baseInput })).rejects.toThrow(/estoque insuficiente/i);
    // Nenhum insert deve ter ocorrido — falha antes do banco ser tocado.
    expect(state.inserts).toHaveLength(0);
  });

  it("rejeita quando produto está zerado e não grava nada", async () => {
    state.supabase = makeSupabaseMock({
      areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 15 }],
      produtos: [{ id: "p1", nome: "Salmão", preco: 50, ativo: true, estoque: 0 }],
    });
    await expect(criarPedidoBase({ ...baseInput })).rejects.toThrow(/sem estoque/i);
    expect(state.inserts).toHaveLength(0);
  });

  it("rejeita CEP fora da área de cobertura com mensagem clara", async () => {
    state.supabase = makeSupabaseMock({
      areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 15 }],
      produtos: [{ id: "p1", nome: "Salmão", preco: 50, ativo: true, estoque: 10 }],
    });
    await expect(
      criarPedidoBase({
        ...baseInput,
        endereco: { ...baseInput.endereco, cep: "01000000" },
      }),
    ).rejects.toThrow(/fora da área de cobertura/i);
    expect(state.inserts).toHaveLength(0);
  });

  it("valor_total = soma dos itens + taxa de entrega (múltiplos itens)", async () => {
    state.supabase = makeSupabaseMock({
      areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 12.5 }],
      produtos: [
        { id: "p1", nome: "Salmão", preco: 50, ativo: true, estoque: 10 },
        { id: "p2", nome: "Frango", preco: "30.50", ativo: true, estoque: 10 },
      ],
    });

    const result = await criarPedidoBase({
      ...baseInput,
      itens: [
        { produto_id: "p1", quantidade: 2 }, // 100
        { produto_id: "p2", quantidade: 3 }, // 91.50
      ],
    });

    expect(result.subtotal).toBe(191.5);
    expect(result.taxaEntrega).toBe(12.5);
    // Soma exata dos itens + taxa, sem arredondamentos surpresa.
    expect(result.valorTotal).toBe(204);
    expect(result.itensCalc).toHaveLength(2);
  });

  it("suporta taxa de entrega zerada (frete grátis)", async () => {
    state.supabase = makeSupabaseMock({
      areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 0 }],
      produtos: [{ id: "p1", nome: "Salmão", preco: 50, ativo: true, estoque: 10 }],
    });
    const result = await criarPedidoBase({ ...baseInput });
    expect(result.taxaEntrega).toBe(0);
    expect(result.valorTotal).toBe(result.subtotal);
    expect(result.valorTotal).toBe(100);
  });
});

describe("criarPedidoBase com cupom", () => {
  const cupons = [
    {
      codigo: "CARBO10",
      percentual: 10,
      ativo: true,
      apenas_primeira_compra: true,
      valido_ate: null,
    },
    {
      codigo: "VELHO",
      percentual: 20,
      ativo: true,
      apenas_primeira_compra: false,
      valido_ate: "2020-01-01T00:00:00Z",
    },
  ];
  const cenario = (extra: Partial<Scenario> = {}): Scenario => ({
    areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 15 }],
    produtos: [{ id: "p1", nome: "Gnocchi", preco: 50, ativo: true, estoque: 10 }],
    cupons,
    ...extra,
  });

  beforeEach(() => {
    process.env.CPF_HASH_SECRET = "segredo-de-teste";
    state.inserts = [];
  });

  it("aplica 10% só sobre os produtos e grava cupom, desconto e hash do CPF", async () => {
    const sc = cenario();
    state.supabase = makeSupabaseMock(sc);
    const r = await criarPedidoBase({ ...baseInput, cupom: " carbo10 " });
    // 2 x 50 = 100; -10% = 90; + frete 15 = 105
    expect(r.subtotal).toBe(100);
    expect(r.desconto).toBe(10);
    expect(r.valorTotal).toBe(105);
    const pedido = state.inserts.find((i) => i.table === "pedidos")?.data as Record<
      string,
      unknown
    >;
    expect(pedido.valor_total).toBe(105);
    expect(pedido.cupom_codigo).toBe("CARBO10");
    expect(pedido.desconto).toBe(10);
    expect(pedido.cpf_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(pedido)).not.toContain("12345678909");
    // a checagem de primeira compra recebe os dados de identificação
    expect(sc.rpcChamadas?.[0]).toMatchObject({
      nome: "cliente_ja_comprou",
      args: { p_email: "joao@example.com", p_telefone: "61999999999" },
    });
  });

  it("recusa quem já comprou e não cria nada", async () => {
    state.supabase = makeSupabaseMock(cenario({ jaComprou: true }));
    await expect(criarPedidoBase({ ...baseInput, cupom: "CARBO10" })).rejects.toThrow(
      /primeira compra/,
    );
    expect(state.inserts.some((i) => i.table === "pedidos")).toBe(false);
  });

  it("recusa cupom inexistente ou expirado", async () => {
    state.supabase = makeSupabaseMock(cenario());
    await expect(criarPedidoBase({ ...baseInput, cupom: "NAOEXISTE" })).rejects.toThrow(/inválido/);
    await expect(criarPedidoBase({ ...baseInput, cupom: "VELHO" })).rejects.toThrow(/inválido/);
  });

  it("sem cupom: sem desconto e sem consultar compras anteriores, mas guarda o hash do CPF", async () => {
    const sc = cenario();
    state.supabase = makeSupabaseMock(sc);
    const r = await criarPedidoBase(baseInput);
    expect(r.desconto).toBe(0);
    expect(r.valorTotal).toBe(115);
    expect(sc.rpcChamadas ?? []).toHaveLength(0);
    const pedido = state.inserts.find((i) => i.table === "pedidos")?.data as Record<
      string,
      unknown
    >;
    expect(pedido.cupom_codigo).toBeNull();
    expect(pedido.cpf_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("criarPedidoBase: frete grátis a partir de 10 pratos", () => {
  const cenario = (): Scenario => ({
    areas: [{ cep_inicio: "71000000", cep_fim: "71999999", taxa_entrega: 15 }],
    produtos: [{ id: "p1", nome: "Gnocchi", preco: 45, ativo: true, estoque: 99 }],
  });
  const com = (quantidade: number) => ({ ...baseInput, itens: [{ produto_id: "p1", quantidade }] });

  beforeEach(() => {
    state.inserts = [];
  });

  it("9 pratos ainda pagam frete; 10 não pagam", async () => {
    state.supabase = makeSupabaseMock(cenario());
    const nove = await criarPedidoBase(com(9));
    expect(nove.taxaEntrega).toBe(15);
    expect(nove.valorTotal).toBe(420);

    state.supabase = makeSupabaseMock(cenario());
    const dez = await criarPedidoBase(com(10));
    expect(dez.taxaEntrega).toBe(0);
    expect(dez.valorTotal).toBe(450);
    const pedido = state.inserts.find((i) => i.table === "pedidos")?.data as Record<
      string,
      unknown
    >;
    expect(pedido.valor_total).toBe(450);
  });

  it("conta as unidades de todos os itens somadas", async () => {
    state.supabase = makeSupabaseMock({
      ...cenario(),
      produtos: [
        { id: "p1", nome: "Ragu", preco: 45, ativo: true, estoque: 99 },
        { id: "p2", nome: "Funghi", preco: 45, ativo: true, estoque: 99 },
      ],
    });
    const r = await criarPedidoBase({
      ...baseInput,
      itens: [
        { produto_id: "p1", quantidade: 6 },
        { produto_id: "p2", quantidade: 5 },
      ],
    });
    expect(r.taxaEntrega).toBe(0);
  });
});

describe("criarPedidoBase: retirada na loja", () => {
  const cenario = (): Scenario => ({
    // nenhuma faixa: a retirada não pode depender de cobertura de CEP
    areas: [],
    produtos: [{ id: "p1", nome: "Gnocchi", preco: 45, ativo: true, estoque: 99 }],
  });

  beforeEach(() => {
    state.inserts = [];
  });

  it("não cobra frete, não exige área e grava o endereço da loja (ignora o do navegador)", async () => {
    state.supabase = makeSupabaseMock(cenario());
    const r = await criarPedidoBase({
      ...baseInput,
      endereco: { ...baseInput.endereco, cep: "01310100", rua: "Rua Qualquer" },
      observacoes: "sem cebola",
      retirada: true,
    });
    expect(r.taxaEntrega).toBe(0);
    expect(r.valorTotal).toBe(90);
    const end = state.inserts.find((i) => i.table === "enderecos")?.data as Record<string, unknown>;
    expect(end.cep).toBe("71503505");
    expect(end.rua).toBe("SHIN CA 5");
    expect(end.complemento).toBe("Ed. Solarium Center, Loja 87");
    const pedido = state.inserts.find((i) => i.table === "pedidos")?.data as Record<
      string,
      unknown
    >;
    expect(pedido.observacoes).toBe("[RETIRADA NA LOJA] sem cebola");
    expect(pedido.valor_total).toBe(90);
  });

  it("sem retirada, CEP fora da área continua recusado", async () => {
    state.supabase = makeSupabaseMock(cenario());
    await expect(criarPedidoBase(baseInput)).rejects.toThrow(/fora da área/);
  });

  it("cupom vale na retirada (10% sobre os pratos)", async () => {
    process.env.CPF_HASH_SECRET = "segredo";
    state.supabase = makeSupabaseMock({
      ...cenario(),
      cupons: [
        {
          codigo: "CARBO10",
          percentual: 10,
          ativo: true,
          apenas_primeira_compra: false,
          valido_ate: null,
        },
      ],
    });
    const r = await criarPedidoBase({ ...baseInput, retirada: true, cupom: "CARBO10" });
    expect(r.valorTotal).toBe(81);
  });
});

describe("getPublicAppUrl", () => {
  it("sem PUBLIC_APP_URL, o aviso de pagamento vai direto ao www (o endereço sem www redireciona)", () => {
    const anterior = process.env.PUBLIC_APP_URL;
    delete process.env.PUBLIC_APP_URL;
    try {
      expect(getPublicAppUrl()).toBe("https://www.carbodobem.com.br");
    } finally {
      if (anterior !== undefined) process.env.PUBLIC_APP_URL = anterior;
    }
  });
});
