import { describe, it, expect } from "vitest";
import { cartaoSchema } from "@/lib/mercadopago.functions";
import { descreverHorarioEntrega } from "@/lib/entrega-texto";

const base = {
  cliente: {
    nome: "Ana Lima",
    telefone: "61999998888",
    email: "ana@example.com",
    cpf: "11144477735",
  },
  endereco: {
    cep: "70200000",
    rua: "SQS 105",
    numero: "10",
    complemento: null,
    bairro: "Asa Sul",
    cidade: "Brasília",
    uf: "DF",
  },
  horario_entrega: "2026-12-04T15:00:00.000Z",
  itens: [{ produto_id: "bd98eddb-5bc4-4c09-b463-1a6e105e6ab6", quantidade: 1 }],
  observacoes: null,
};

describe("pagamento com cartão", () => {
  it("aceita o emissor como número (formato do SDK do Mercado Pago)", () => {
    const r = cartaoSchema.parse({
      ...base,
      cartao: { token: "tok", payment_method_id: "master", installments: 1, issuer_id: 24 },
    });
    expect(r.cartao.issuer_id).toBe("24");
  });
  it("aceita o emissor como texto ou ausente", () => {
    const comTexto = cartaoSchema.parse({
      ...base,
      cartao: { token: "t", payment_method_id: "visa", installments: 1, issuer_id: "310" },
    });
    const sem = cartaoSchema.parse({
      ...base,
      cartao: { token: "t", payment_method_id: "visa", installments: 1, issuer_id: null },
    });
    expect(comTexto.cartao.issuer_id).toBe("310");
    expect(sem.cartao.issuer_id).toBeNull();
  });
});

describe("descreverHorarioEntrega", () => {
  it("mostra dia e turno no horário de Brasília", () => {
    // 15:00 UTC = 12:00 em Brasília -> turno das 12h às 15h
    expect(descreverHorarioEntrega("2026-12-04T15:00:00.000Z")).toBe(
      "sexta-feira, 4 de dezembro, das 12h às 15h",
    );
  });
  it("sem data válida não mostra nada", () => {
    expect(descreverHorarioEntrega(null)).toBeNull();
    expect(descreverHorarioEntrega("xx")).toBeNull();
  });
});
