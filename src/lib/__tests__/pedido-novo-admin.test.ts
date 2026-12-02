/** Aviso de novo pedido para a loja: destinatário fixo e conteúdo principal. */
import { describe, it, expect } from "vitest";
import * as React from "react";
import { render } from "@react-email/render";
import { TEMPLATES } from "@/lib/email-templates/registry";

describe("template pedido-novo-admin", () => {
  const t = TEMPLATES["pedido-novo-admin"]!;

  it("vai sempre para carbodobemoficial@gmail.com", () => {
    expect(t.to).toBe("carbodobemoficial@gmail.com");
  });

  it("assunto com número do pedido, cliente e retirada", () => {
    const subject = t.subject as (d: Record<string, unknown>) => string;
    expect(
      subject({ pedido_id: "abcd1234-0000", cliente: { nome: "Ana" }, retirada: true }),
    ).toBe("Novo pedido pago #ABCD1234 — Ana (retirada)");
  });

  it("mostra cliente, itens, total e link do WhatsApp", async () => {
    const text = await render(React.createElement(t.component, t.previewData), {
      plainText: true,
    });
    expect(text).toContain("Maria Silva");
    expect(text).toContain("Gnocchi artesanal — Ragu italiano de carne moída");
    expect(text).toMatch(/R\$\s?150,00/);
    expect(text).toContain("wa.me/5561999990000");
  });
});
