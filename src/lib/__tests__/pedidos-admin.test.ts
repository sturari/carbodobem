import { describe, it, expect } from "vitest";
import { filtroAEntregar, horasAteSumir, limiteCancelados } from "@/lib/pedidos-admin";

const agora = new Date("2026-12-03T12:00:00.000Z");

describe("abas de pedidos do painel", () => {
  it("cancelados aparecem só nas últimas 48 h", () => {
    expect(limiteCancelados(agora)).toBe("2026-12-01T12:00:00.000Z");
    expect(filtroAEntregar(agora)).toBe(
      "status.in.(pagamento_confirmado,em_preparo,saiu_para_entrega),and(status.eq.cancelado,updated_at.gte.\"2026-12-01T12:00:00.000Z\")",
    );
  });

  it("conta as horas até o cancelado sair da tela", () => {
    expect(horasAteSumir("2026-12-03T11:00:00.000Z", agora)).toBe(47);
    expect(horasAteSumir("2026-12-01T12:30:00.000Z", agora)).toBe(1);
    expect(horasAteSumir("2026-11-30T00:00:00.000Z", agora)).toBe(0);
  });
});
