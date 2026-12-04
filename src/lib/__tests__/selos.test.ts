/** Selos da marca: cada um tem ícone salvo e os pratos usam só os que valem. */
import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { MOLHOS } from "@/lib/pre-lancamento";
import { SELOS, TODOS_OS_SELOS, selosExceto } from "@/lib/selos";

describe("selos", () => {
  it("são 8 e cada um tem o ícone em public/icones", () => {
    expect(TODOS_OS_SELOS).toHaveLength(8);
    for (const id of TODOS_OS_SELOS) {
      expect(existsSync(`public/icones/selo-${id}.png`), id).toBe(true);
      expect(SELOS[id].texto.length).toBeGreaterThan(0);
    }
  });

  it("selosExceto tira só o que foi pedido, mantendo a ordem", () => {
    expect(selosExceto("sem-lactose")).toEqual(TODOS_OS_SELOS.filter((s) => s !== "sem-lactose"));
  });

  it("ragu tem os 8; funghi não tem 'Sem lactose' nem 'Sem conservantes'", () => {
    const ragu = MOLHOS.find((m) => m.nome.startsWith("Ragu"))!;
    const funghi = MOLHOS.find((m) => m.nome.startsWith("Funghi"))!;
    expect(ragu.selos).toEqual(TODOS_OS_SELOS);
    expect(funghi.selos).not.toContain("sem-lactose");
    expect(funghi.selos).not.toContain("sem-conservantes");
    expect(funghi.selos).toHaveLength(6);
    expect(funghi.ingredientes).toMatch(/molho bechamel caseiro/);
  });
});
