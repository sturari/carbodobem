import { describe, it, expect } from "vitest";
import { encontrarArea, regioesAtendidas, listaEmTexto } from "@/lib/frete";
import { mensagemErro } from "@/lib/erros";

const areas = [
  { cep_inicio: "70000000", cep_fim: "70999999", taxa_entrega: 15, regiao: "Plano Piloto" },
  { cep_inicio: "71900000", cep_fim: "71999999", taxa_entrega: 20, regiao: "Águas Claras" },
  { cep_inicio: "73000000", cep_fim: "73199999", taxa_entrega: "30.00", regiao: "Sobradinho" },
  // faixa mais estreita dentro da larga: precisa vencer
  { cep_inicio: "70700000", cep_fim: "70799999", taxa_entrega: 18, regiao: "Asa Norte" },
];

describe("encontrarArea", () => {
  it("acha a região pelo CEP, com ou sem máscara", () => {
    expect(encontrarArea("71909-000", areas)?.regiao).toBe("Águas Claras");
    expect(encontrarArea("73050000", areas)?.regiao).toBe("Sobradinho");
  });
  it("na sobreposição vence a faixa mais estreita, em qualquer ordem", () => {
    expect(encontrarArea("70750-000", areas)?.regiao).toBe("Asa Norte");
    expect(encontrarArea("70750-000", [...areas].reverse())?.regiao).toBe("Asa Norte");
    expect(encontrarArea("70250-000", areas)?.regiao).toBe("Plano Piloto");
  });
  it("limites da faixa são inclusivos", () => {
    expect(encontrarArea("71900000", areas)?.regiao).toBe("Águas Claras");
    expect(encontrarArea("71999999", areas)?.regiao).toBe("Águas Claras");
    expect(encontrarArea("72000000", areas)).toBeNull();
  });
  it("CEP incompleto ou fora da área não atende", () => {
    expect(encontrarArea("7190", areas)).toBeNull();
    expect(encontrarArea("", areas)).toBeNull();
    expect(encontrarArea("01310-100", areas)).toBeNull();
  });
});

describe("regioesAtendidas / listaEmTexto", () => {
  it("lista regiões sem repetir", () => {
    const r = regioesAtendidas([...areas, { ...areas[0] }]);
    expect(r).toEqual(["Plano Piloto", "Águas Claras", "Sobradinho", "Asa Norte"]);
  });
  it("junta com vírgulas e 'e'", () => {
    expect(listaEmTexto(["A", "B", "C"])).toBe("A, B e C");
    expect(listaEmTexto(["A", "B"])).toBe("A e B");
    expect(listaEmTexto(["A"])).toBe("A");
  });
});

describe("mensagemErro", () => {
  const zodCep =
    '[{"code":"too_small","minimum":8,"type":"string","inclusive":true,"exact":true,"message":"String must contain exactly 8 character(s)","path":["cep"]}]';
  it("traduz o erro cru do zod (caso do CEP)", () => {
    expect(mensagemErro(new Error(zodCep))).toBe("O campo CEP deve ter 8 dígitos.");
  });
  it("usa a mensagem em português do schema quando existe", () => {
    const e = new Error(
      '[{"code":"too_small","message":"Informe um CEP com 8 números.","path":["cep"]}]',
    );
    expect(mensagemErro(e)).toBe("Informe um CEP com 8 números.");
  });
  it("e-mail inválido e campo vazio", () => {
    expect(
      mensagemErro(
        new Error(
          '[{"validation":"email","code":"invalid_string","message":"Invalid email","path":["cliente","email"]}]',
        ),
      ),
    ).toBe("Informe um e-mail válido.");
    expect(
      mensagemErro(
        new Error(
          '[{"code":"too_small","minimum":2,"type":"string","message":"String must contain at least 2 character(s)","path":["cliente","nome"]}]',
        ),
      ),
    ).toBe("Preencha o campo nome.");
  });
  it("traduz erros de login do Supabase", () => {
    expect(mensagemErro(new Error("Invalid login credentials"))).toBe(
      "E-mail ou senha incorretos.",
    );
    expect(mensagemErro(new Error("User already registered"))).toMatch(/já tem cadastro/);
    expect(mensagemErro(new Error("Password should be at least 6 characters."))).toMatch(
      /6 caracteres/,
    );
  });
  it("JSON quebrado ou vazio cai no texto padrão", () => {
    expect(mensagemErro(new Error("[oops"), "padrão")).toBe("padrão");
    expect(mensagemErro(undefined, "padrão")).toBe("padrão");
    expect(mensagemErro(new Error("[]"))).toBe("Confira os dados informados e tente novamente.");
  });
  it("esconde erros técnicos do banco", () => {
    for (const m of [
      "column areas_cobertura.regiao does not exist",
      "Could not find the 'cpf_hash' column of 'pedidos' in the schema cache",
      'relation "public.cupons" does not exist',
      "permission denied for table pedidos",
    ]) {
      expect(mensagemErro(new Error(m))).toMatch(/problema técnico/);
    }
  });
  it("mensagens normais passam e falha de rede é amigável", () => {
    expect(mensagemErro(new Error("Produto sem estoque: Gnocchi"))).toBe(
      "Produto sem estoque: Gnocchi",
    );
    expect(mensagemErro(new Error("Failed to fetch"))).toMatch(/Sem conexão/);
  });
});
