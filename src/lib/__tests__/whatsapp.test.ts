import { describe, it, expect } from "vitest";
import { createHmac } from "crypto";
import {
  assinaturaMetaValida,
  avancaStatus,
  descricaoEntrega,
  mensagemConfirmacao,
  primeiroNome,
  statusDoWebhook,
  telefoneWhatsapp,
} from "@/lib/whatsapp";

const PEDIDO = "3f2b1c4d-5e6f-4a70-8b91-0c1d2e3f4a5b";

describe("telefoneWhatsapp", () => {
  it("converte o telefone do checkout para o formato internacional", () => {
    expect(telefoneWhatsapp("(61) 99945-2900")).toBe("5561999452900");
    expect(telefoneWhatsapp("(61) 3344-5566")).toBe("556133445566");
    expect(telefoneWhatsapp("+55 61 99945-2900")).toBe("5561999452900");
    expect(telefoneWhatsapp("061999452900")).toBe("5561999452900");
  });
  it("recusa o que não é telefone brasileiro válido", () => {
    expect(telefoneWhatsapp("")).toBeNull();
    expect(telefoneWhatsapp(null)).toBeNull();
    expect(telefoneWhatsapp("99999")).toBeNull();
  });
});

describe("mensagemConfirmacao", () => {
  it("preenche o modelo com nome, nº do pedido, total, entrega e o link", () => {
    const m = mensagemConfirmacao("5561999452900", {
      pedidoId: PEDIDO,
      nome: "  Maria Clara Silva ",
      valorTotal: 105,
      horarioEntrega: "2026-12-12T15:00:00.000Z",
      retirada: false,
    });
    expect(m.to).toBe("5561999452900");
    expect(m.template.name).toBe("pedido_confirmado");
    expect(m.template.language.code).toBe("pt_BR");
    const [corpo, botao] = m.template.components;
    expect(corpo!.parameters.map((p) => p.text)).toEqual([
      "Maria",
      "3F2B1C4D",
      "R$ 105,00",
      "Entrega agendada para sábado, 12/12, às 12:00.",
    ]);
    expect(botao).toMatchObject({ type: "button", sub_type: "url", index: "0" });
    expect(botao!.parameters[0]!.text).toBe(PEDIDO);
  });
  it("retirada e nome vazio", () => {
    expect(descricaoEntrega("2026-12-12T15:00:00.000Z", true)).toMatch(
      /^Retirada na loja agendada/,
    );
    expect(primeiroNome("")).toBe("tudo bem");
  });
});

describe("webhook da Meta", () => {
  it("valida a assinatura X-Hub-Signature-256", () => {
    const corpo = '{"a":1}';
    const sig = "sha256=" + createHmac("sha256", "seg").update(corpo).digest("hex");
    expect(assinaturaMetaValida(corpo, sig, "seg")).toBe(true);
    expect(assinaturaMetaValida(corpo + " ", sig, "seg")).toBe(false);
    expect(assinaturaMetaValida(corpo, null, "seg")).toBe(false);
    expect(assinaturaMetaValida(corpo, sig, "")).toBe(false);
  });

  it("lê os status e não volta um status que já avançou", () => {
    const r = statusDoWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  { id: "wamid.1", status: "delivered" },
                  {
                    id: "wamid.2",
                    status: "failed",
                    errors: [{ code: 131026, title: "Message undeliverable" }],
                  },
                  { id: "wamid.3", status: "desconhecido" },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(r).toEqual([
      { wamid: "wamid.1", status: "entregue", erro: null },
      { wamid: "wamid.2", status: "falhou", erro: "131026 Message undeliverable" },
    ]);
    expect(statusDoWebhook({})).toEqual([]);
    expect(avancaStatus("enviado", "lido")).toBe(true);
    expect(avancaStatus("lido", "entregue")).toBe(false);
    expect(avancaStatus("enviado", "falhou")).toBe(true);
    expect(avancaStatus("lido", "falhou")).toBe(false);
  });
});
