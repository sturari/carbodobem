import { describe, it, expect } from "vitest";
import { lerPerfil, normalizarPerfil, perfilMudou } from "@/lib/perfil";

describe("perfil guardado na conta", () => {
  it("lê e formata o que veio do cadastro", () => {
    const p = lerPerfil({
      user_metadata: { nome: " Ana Lima ", telefone: "61999998888", cpf: "111.444.777-35" },
    });
    expect(p).toEqual({ nome: "Ana Lima", telefone: "(61) 99999-8888", cpf: "11144477735" });
  });
  it("conta antiga, sem dados: tudo vazio (o cliente preenche e salvamos)", () => {
    expect(lerPerfil({ user_metadata: {} })).toEqual({ nome: "", telefone: "", cpf: "" });
    expect(lerPerfil(null)).toEqual({ nome: "", telefone: "", cpf: "" });
  });
  it("CPF incompleto não é usado", () => {
    expect(lerPerfil({ user_metadata: { cpf: "1234" } }).cpf).toBe("");
  });
  it("normaliza para gravar: telefone formatado, CPF só números", () => {
    expect(
      normalizarPerfil({ nome: " Ana ", telefone: "61999998888", cpf: "111.444.777-35" }),
    ).toEqual({
      nome: "Ana",
      telefone: "(61) 99999-8888",
      cpf: "11144477735",
    });
  });
  it("só atualiza a conta quando algo mudou (ignorando formatação)", () => {
    const conta = { nome: "Ana Lima", telefone: "(61) 99999-8888", cpf: "11144477735" };
    expect(
      perfilMudou(conta, { nome: "Ana Lima", telefone: "61999998888", cpf: "111.444.777-35" }),
    ).toBe(false);
    expect(perfilMudou(conta, { ...conta, telefone: "(61) 98888-7777" })).toBe(true);
    expect(perfilMudou({ nome: "", telefone: "", cpf: "" }, conta)).toBe(true);
  });
});
