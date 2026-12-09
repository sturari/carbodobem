import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const pedidoBaseSchema = z.object({
  cliente: z.object({
    nome: z.string().min(2, "Informe seu nome completo."),
    telefone: z.string().min(10, "Informe um telefone com DDD."),
    email: z.string().email("Informe um e-mail válido."),
    cpf: z.string().length(11, "Informe um CPF com 11 números."),
  }),
  endereco: z.object({
    cep: z.string().length(8, "Informe um CEP com 8 números."),
    rua: z.string().min(1),
    numero: z.string().min(1),
    complemento: z.string().optional().nullable(),
    bairro: z.string().min(1),
    cidade: z.string().min(1),
    uf: z.string().length(2),
  }),
  horario_entrega: z.string().datetime(),
  itens: z
    .array(z.object({ produto_id: z.string().uuid(), quantidade: z.number().int().positive() }))
    .min(1),
  observacoes: z.string().optional().nullable(),
  retirada: z.boolean().optional(),
  cupom: z.string().max(40).optional().nullable(),
  /** Cliente aceitou receber a confirmação do pedido pelo WhatsApp. */
  whatsapp_optin: z.boolean().optional(),
});

const checkoutSchema = pedidoBaseSchema;

export const cartaoSchema = pedidoBaseSchema.extend({
  cartao: z.object({
    token: z.string().min(1),
    payment_method_id: z.string().min(1),
    installments: z.number().int().positive().max(12),
    // O SDK do Mercado Pago devolve o emissor como número; aceita os dois.
    issuer_id: z
      .union([z.string(), z.number()])
      .transform((v) => String(v))
      .nullable()
      .optional(),
  }),
});

const statusSchema = z.object({
  // Obrigatório: o pagamento só é aceito se pertencer a este pedido.
  pedido_id: z.string().uuid(),
  payment_id: z
    .string()
    .regex(/^\d{1,20}$/)
    .optional(),
});

// Resolve user_id opcional pelo header Authorization. Retorna undefined em erro.
async function resolveUserId(): Promise<string | undefined> {
  const { getRequestHeader } = await import("@tanstack/react-start/server");
  try {
    const authHeader = getRequestHeader("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;
    if (!token) return undefined;
    const { createClient } = await import("@supabase/supabase-js");
    const supa = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await supa.auth.getUser(token);
    return data.user?.id;
  } catch {
    return undefined;
  }
}

async function ipDoCliente(): Promise<string> {
  const { getRequestHeader } = await import("@tanstack/react-start/server");
  const { clientKeyFromHeaders } = await import("@/lib/rate-limit.server");
  return clientKeyFromHeaders({ get: (name: string) => getRequestHeader(name) ?? null });
}

/** E-mail normalizado e resumido em hash: a chave do limite não guarda o e-mail. */
async function chaveEmail(email: string): Promise<string> {
  const { createHash } = await import("crypto");
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
}

const MSG_PAGAMENTO = "Muitas tentativas de pagamento. Aguarde {s}s e tente novamente.";

/**
 * Limites dos endpoints de pagamento (contador atômico no banco, ver
 * rate-limit.server.ts). Valem por IP e também por e-mail, para que trocar
 * de rede não libere novas tentativas para o mesmo comprador.
 */
async function limitar(regras: Array<{ key: string; limit: number; windowSeconds: number }>) {
  const { enforceRateLimit } = await import("@/lib/rate-limit.server");
  for (const r of regras) await enforceRateLimit({ ...r, message: MSG_PAGAMENTO });
}

/** Criação de pedido (Pix, cartão ou Checkout Pro): 8 por 10 min por IP e por e-mail. */
async function limitarCriacaoPedido(email: string, cartao = false) {
  const ip = await ipDoCliente();
  const em = await chaveEmail(email);
  await limitar([
    { key: `pedido:ip:${ip}`, limit: 8, windowSeconds: 600 },
    { key: `pedido:email:${em}`, limit: 8, windowSeconds: 600 },
    // Cartão: mais apertado, contra teste de cartões roubados.
    ...(cartao
      ? [
          { key: `cartao:ip:${ip}`, limit: 5, windowSeconds: 600 },
          { key: `cartao:email:${em}`, limit: 5, windowSeconds: 600 },
        ]
      : []),
  ]);
}

/** Retorna a public key do Mercado Pago para uso no SDK JS do cliente. */
export const obterMercadoPagoPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const { getMercadoPagoPublicKey } = await import("@/lib/mercadopago.server");
  return getMercadoPagoPublicKey();
});

/** Fluxo redirect: Checkout Pro (mantido). */
export const iniciarCheckoutMercadoPago = createServerFn({ method: "POST" })
  .inputValidator((raw) => checkoutSchema.parse(raw))
  .handler(async ({ data }) => {
    await limitarCriacaoPedido(data.cliente.email);
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const { criarCheckoutMercadoPago } = await import("@/lib/mercadopago.server");
    const forwardedProto = getRequestHeader("x-forwarded-proto") || "https";
    const forwardedHost = getRequestHeader("x-forwarded-host") || getRequestHeader("host");
    const requestOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : undefined;
    const userId = await resolveUserId();
    return criarCheckoutMercadoPago({
      ...data,
      user_id: userId,
      origin: requestOrigin,
    });
  });

/** Fluxo Pix nativo: retorna QR + copia-e-cola. */
export const criarPagamentoPix = createServerFn({ method: "POST" })
  .inputValidator((raw) => pedidoBaseSchema.parse(raw))
  .handler(async ({ data }) => {
    await limitarCriacaoPedido(data.cliente.email);
    const { criarPagamentoPixMP } = await import("@/lib/mercadopago.server");
    const userId = await resolveUserId();
    return criarPagamentoPixMP({ ...data, user_id: userId });
  });

const regerarPixSchema = z.object({
  pedido_id: z.string().uuid(),
  cliente: z.object({
    nome: z.string().min(2),
    telefone: z.string().min(10),
    email: z.string().email(),
    cpf: z.string().length(11),
  }),
});

/** Reemite Pix para um pedido pendente existente (não recria o pedido). */
export const regerarPagamentoPix = createServerFn({ method: "POST" })
  .inputValidator((raw) => regerarPixSchema.parse(raw))
  .handler(async ({ data }) => {
    const ip = await ipDoCliente();
    await limitar([
      { key: `pix-regen:ip:${ip}`, limit: 10, windowSeconds: 600 },
      { key: `pix-regen:pedido:${data.pedido_id}`, limit: 5, windowSeconds: 600 },
    ]);
    const { regerarPagamentoPixMP } = await import("@/lib/mercadopago.server");
    return regerarPagamentoPixMP({
      pedidoId: data.pedido_id,
      cliente: data.cliente,
    });
  });

/** Fluxo cartão: recebe token gerado no cliente pelo MP.js. */
export const criarPagamentoCartao = createServerFn({ method: "POST" })
  .inputValidator((raw) => cartaoSchema.parse(raw))
  .handler(async ({ data }) => {
    await limitarCriacaoPedido(data.cliente.email, true);
    const { criarPagamentoCartaoMP } = await import("@/lib/mercadopago.server");
    const userId = await resolveUserId();
    return criarPagamentoCartaoMP({ ...data, user_id: userId });
  });

/** Consulta status atual do pagamento (usado no polling do Pix). */
export const confirmarPagamentoMercadoPago = createServerFn({ method: "POST" })
  .inputValidator((raw) => statusSchema.parse(raw))
  .handler(async ({ data }) => {
    // Consulta a API do MP a cada chamada: limite folgado para o polling do Pix.
    await limitar([{ key: `status:ip:${await ipDoCliente()}`, limit: 40, windowSeconds: 60 }]);
    const { sincronizarPagamentoPedido } = await import("@/lib/mercadopago.server");
    return sincronizarPagamentoPedido({
      pedidoId: data.pedido_id,
      paymentId: data.payment_id,
    });
  });

/**
 * Prévia do cupom para o botão "Aplicar" do pagamento. O desconto é
 * calculado com os preços do banco e revalidado ao criar o pedido.
 */
export const validarCupom = createServerFn({ method: "POST" })
  .inputValidator((raw) =>
    z
      .object({
        codigo: z.string().trim().min(1, "Digite o código do cupom.").max(40),
        cliente: z.object({
          email: z.string().email("Informe um e-mail válido."),
          telefone: z.string(),
          cpf: z.string(),
        }),
        itens: pedidoBaseSchema.shape.itens,
      })
      .parse(raw),
  )
  .handler(async ({ data }) => {
    await limitar([{ key: `cupom:ip:${await ipDoCliente()}`, limit: 10, windowSeconds: 60 }]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { avaliarCupom } = await import("@/lib/cupons.server");

    const ids = [...new Set(data.itens.map((i) => i.produto_id))];
    const { data: produtos, error } = await supabaseAdmin
      .from("produtos")
      .select("id, preco")
      .in("id", ids);
    if (error) throw new Error(error.message);
    const preco = new Map((produtos ?? []).map((p) => [p.id, Number(p.preco)]));
    const subtotal = Number(
      data.itens.reduce((s, i) => s + (preco.get(i.produto_id) ?? 0) * i.quantidade, 0).toFixed(2),
    );

    return avaliarCupom(supabaseAdmin, {
      codigo: data.codigo,
      subtotal,
      email: data.cliente.email,
      telefone: data.cliente.telefone,
      cpf: data.cliente.cpf,
      userId: await resolveUserId(),
    });
  });
