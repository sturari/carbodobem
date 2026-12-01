import { describe, it, expect } from "vitest";
import {
  freteCobrado,
  ganhaFreteGratis,
  ganhaSacolaTermica,
  totalDePratos,
} from "@/lib/beneficios";

describe("benefícios por quantidade de pratos", () => {
  it('"acima de 5" é mais de 5: 5 não ganha, 6 ganha a sacola', () => {
    expect(ganhaSacolaTermica(5)).toBe(false);
    expect(ganhaSacolaTermica(6)).toBe(true);
  });
  it('"acima de 10" é mais de 10: 10 paga frete, 11 não', () => {
    expect(ganhaFreteGratis(10)).toBe(false);
    expect(ganhaFreteGratis(11)).toBe(true);
    expect(freteCobrado(15, 10)).toBe(15);
    expect(freteCobrado(15, 11)).toBe(0);
  });
  it("soma as unidades de todos os itens", () => {
    expect(totalDePratos([{ quantidade: 2 }, { quantidade: 4 }])).toBe(6);
    expect(totalDePratos([])).toBe(0);
  });
});
