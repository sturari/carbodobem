import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { filtroAEntregar } from "@/lib/pedidos-admin";

const statusEnum = z.enum([
  "pendente",
  "pagamento_confirmado",
  "em_preparo",
  "saiu_para_entrega",
  "entregue",
  "cancelado",
]);

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export const listarPedidosAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) =>
    z.object({ aba: z.enum(["a_entregar", "entregues"]) }).parse(raw ?? { aba: "a_entregar" }),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    let q = context.supabase
      .from("pedidos")
      .select(
        `
        id, status, valor_total, desconto, cupom_codigo, horario_entrega, observacoes,
        mercadopago_preference_id, mercadopago_payment_id, created_at, updated_at,
        whatsapp_optin, whatsapp_envios ( evento, status, erro, updated_at ),
        clientes:cliente_id ( nome, email, telefone ),
        enderecos:endereco_id ( cep, rua, numero, complemento, bairro, cidade, uf ),
        itens_pedido ( quantidade, preco_unitario, produtos:produto_id ( nome ) )
        `,
      )
      // Só exibe pedidos com pagamento processado pelo webhook do MP.
      // 'pendente' = aguardando pagamento; fica oculto do painel.
      .not("mercadopago_payment_id", "is", null);
    // Cancelados com mais de 48 h somem da tela, mas continuam no banco.
    q =
      data.aba === "entregues"
        ? q.eq("status", "entregue").order("updated_at", { ascending: false })
        : q.or(filtroAEntregar()).order("created_at", { ascending: false });
    const { data: pedidos, error } = await q.limit(200);
    if (error) throw new Error(error.message);
    return pedidos ?? [];
  });

export const atualizarStatusPedido = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) =>
    z.object({ pedido_id: z.string().uuid(), status: statusEnum }).parse(raw),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("pedidos")
      .update({ status: data.status })
      .eq("id", data.pedido_id);
    if (error) throw new Error(error.message);

    // Envia email de mudança de status (não bloqueia o update)
    if (data.status === "saiu_para_entrega" || data.status === "entregue") {
      try {
        const { data: pedido } = await context.supabase
          .from("pedidos")
          .select(
            `id, valor_total, horario_entrega,
             clientes:cliente_id ( nome, email ),
             enderecos:endereco_id ( rua, numero, complemento, bairro, cidade, uf, cep )`,
          )
          .eq("id", data.pedido_id)
          .maybeSingle();
        const email = (pedido as any)?.clientes?.email;
        if (email) {
          const templateName =
            data.status === "saiu_para_entrega" ? "pedido-saiu-para-entrega" : "pedido-entregue";
          const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
          await sendTemplateEmail(templateName, email, {
            idempotencyKey: `${templateName}-${data.pedido_id}`,
            templateData: {
              nome_cliente: (pedido as any)?.clientes?.nome,
              pedido_id: data.pedido_id,
              valor_total: Number((pedido as any)?.valor_total ?? 0),
              horario_entrega: (pedido as any)?.horario_entrega,
              endereco: (pedido as any)?.enderecos,
            },
          });
        }
      } catch (e) {
        console.error("[atualizarStatusPedido] falha ao enviar email:", e);
      }
    }

    return { ok: true };
  });

export const verificarAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    return { isAdmin: !!data, userId: context.userId };
  });

// ============ PRODUTOS ============

const produtoSchema = z.object({
  nome: z.string().min(1).max(200),
  categoria: z.string().min(1).max(80),
  descricao: z.string().max(2000).optional().nullable(),
  preco: z.number().nonnegative(),
  estoque: z.number().int().nonnegative(),
  gramatura_g: z.number().int().nonnegative().optional().nullable(),
  imagem_url: z.string().max(500).optional().nullable().or(z.literal("")),
  ativo: z.boolean(),
});

export const listarProdutosAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("produtos")
      .select("*")
      .order("categoria", { ascending: true })
      .order("nome", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const criarProduto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => produtoSchema.parse(raw))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const payload = {
      ...data,
      imagem_url: data.imagem_url || null,
      descricao: data.descricao || null,
    };
    const { data: row, error } = await context.supabase
      .from("produtos")
      .insert(payload)
      .select()
      .single();
    if (error) throw new Error(error.message);
    const { invalidarCacheProdutos } = await import("@/lib/produtos.functions");
    invalidarCacheProdutos();
    return row;
  });

export const atualizarProduto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) =>
    z.object({ id: z.string().uuid() }).merge(produtoSchema.partial()).parse(raw),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { id, ...updates } = data;
    if (updates.imagem_url === "") updates.imagem_url = null;
    const { data: row, error } = await context.supabase
      .from("produtos")
      .update(updates)
      .eq("id", id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    const { invalidarCacheProdutos } = await import("@/lib/produtos.functions");
    invalidarCacheProdutos();
    return row;
  });

// ============ REEMBOLSO ============

export const reembolsarPedido = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => z.object({ pedido_id: z.string().uuid() }).parse(raw))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);

    const { data: pedido, error: pedidoErr } = await context.supabase
      .from("pedidos")
      .select("id, status, mercadopago_payment_id")
      .eq("id", data.pedido_id)
      .maybeSingle();
    if (pedidoErr) throw new Error(pedidoErr.message);
    if (!pedido) throw new Error("Pedido não encontrado.");
    if (!pedido.mercadopago_payment_id) {
      throw new Error("Pedido sem pagamento vinculado ao Mercado Pago.");
    }
    if (pedido.status === "cancelado") {
      throw new Error("Pedido já está cancelado/reembolsado.");
    }

    const { getMercadoPagoConfig } = await import("@/lib/mercadopago.server");
    const { accessToken } = getMercadoPagoConfig();

    // Reembolso total no Mercado Pago (idempotente por pedido).
    const res = await fetch(
      `https://api.mercadopago.com/v1/payments/${pedido.mercadopago_payment_id}/refunds`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          "X-Idempotency-Key": `refund-${pedido.id}`,
        },
        body: JSON.stringify({}),
      },
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[MP refund] falha", res.status, text);
      throw new Error(`Falha ao reembolsar no Mercado Pago (${res.status}). ${text.slice(0, 200)}`);
    }

    const refund = (await res.json().catch(() => ({}))) as {
      id?: number;
      status?: string;
    };

    // Marca o pedido como cancelado. O webhook do MP também sincroniza o status.
    const { error: updErr } = await context.supabase
      .from("pedidos")
      .update({ status: "cancelado" })
      .eq("id", pedido.id);
    if (updErr) throw new Error(updErr.message);

    return { ok: true, refund_id: refund.id ?? null, status: refund.status ?? null };
  });

// ============ SINCRONIZAR STATUS COM MP ============

/** Reenvia a confirmação pelo WhatsApp (só tenta de novo o que falhou). */
export const reenviarWhatsappPedido = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => z.object({ pedido_id: z.string().uuid() }).parse(raw))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { enviarWhatsappConfirmacao } = await import("@/lib/whatsapp.server");
    return enviarWhatsappConfirmacao(data.pedido_id, { reenviar: true });
  });

/**
 * Confere no Mercado Pago os pedidos que ainda estão "aguardando pagamento"
 * (últimos 3 dias) e confirma os que já foram pagos. Rede de segurança para
 * quando o aviso automático do Mercado Pago (webhook) não chega: o pedido
 * passa a aparecer no painel e os e-mails de confirmação saem.
 */
export const verificarPagamentosPendentes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { reconciliarPedidosPendentes } = await import("@/lib/manutencao-pedidos.server");
    const r = await reconciliarPedidosPendentes({ horas: 72, limite: 30 });
    return { verificados: r.verificados, atualizados: r.atualizados };
  });

export const sincronizarPedidoMP = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => z.object({ pedido_id: z.string().uuid() }).parse(raw))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: pedido, error } = await context.supabase
      .from("pedidos")
      .select("id, mercadopago_payment_id")
      .eq("id", data.pedido_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!pedido?.mercadopago_payment_id) {
      throw new Error("Pedido sem pagamento vinculado ao Mercado Pago.");
    }
    const { sincronizarPagamentoPedido } = await import("@/lib/mercadopago.server");
    return sincronizarPagamentoPedido({
      pedidoId: pedido.id,
      paymentId: pedido.mercadopago_payment_id,
    });
  });

// ============ FRETE (faixas de CEP) ============

const cep8 = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .pipe(z.string().length(8, "O CEP precisa ter 8 números."));

const areaSchema = z.object({
  regiao: z.string().trim().min(1, "Informe o nome da região.").max(80),
  descricao: z.string().trim().max(120).optional().nullable(),
  cep_inicio: cep8,
  cep_fim: cep8,
  taxa_entrega: z
    .number({ message: "Informe o valor do frete." })
    .min(0, "O frete não pode ser negativo.")
    .max(500, "O frete máximo é R$ 500,00."),
  ativo: z.boolean(),
});

// Usa a service role (depois de conferir que é admin): a tabela só expõe ao
// público as faixas ativas, e o painel precisa ver e editar todas.
export const listarAreasAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("areas_cobertura")
      .select("id, regiao, descricao, cep_inicio, cep_fim, taxa_entrega, ativo")
      .order("cep_inicio", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const criarAreaAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) =>
    areaSchema
      .refine((a) => a.cep_inicio <= a.cep_fim, {
        message: "O CEP inicial deve ser menor ou igual ao final.",
        path: ["cep_fim"],
      })
      .parse(raw),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("areas_cobertura").insert({
      ...data,
      descricao: data.descricao || data.regiao,
    });
    if (error) {
      if (error.code === "23505")
        throw new Error("Já existe uma faixa com esse CEP inicial e final.");
      throw new Error(error.message);
    }
    return { ok: true };
  });

export const atualizarAreaAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) =>
    z
      .object({
        id: z.string().uuid(),
        taxa_entrega: areaSchema.shape.taxa_entrega.optional(),
        ativo: z.boolean().optional(),
      })
      .parse(raw),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { id, ...updates } = data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("areas_cobertura").update(updates).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
