import { describe, it, expect } from "vitest";
import {
  freteCobrado,
  ganhaFreteGratis,
  ganhaSacolaTermica,
  totalDePratos,
} from "@/lib/beneficios";

describe("benefícios por quantidade de pratos", () => {
  it('"a partir de 5" inclui o 5: 4 não ganha, 5 ganha a sacola', () => {
    expect(ganhaSacolaTermica(4)).toBe(false);
    expect(ganhaSacolaTermica(5)).toBe(true);
    expect(ganhaSacolaTermica(6)).toBe(true);
  });
  it('"a partir de 10" inclui o 10: 9 paga frete, 10 não', () => {
    expect(ganhaFreteGratis(9)).toBe(false);
    expect(ganhaFreteGratis(10)).toBe(true);
    expect(ganhaFreteGratis(11)).toBe(true);
    expect(freteCobrado(15, 9)).toBe(15);
    expect(freteCobrado(15, 10)).toBe(0);
  });
  it("soma as unidades de todos os itens", () => {
    expect(totalDePratos([{ quantidade: 2 }, { quantidade: 4 }])).toBe(6);
    expect(totalDePratos([])).toBe(0);
  });
});
