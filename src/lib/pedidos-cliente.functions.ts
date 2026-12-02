import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Retorna os pedidos do usuário autenticado, com itens e endereço: os feitos
 * logado (user_id) e os feitos sem conta com o mesmo e-mail confirmado
 * (ver pedidos-conta.server.ts). Usa supabaseAdmin server-side, mas filtra
 * estritamente pela sessão validada — nenhum cliente vê pedidos de outro.
 */
export const listarMeusPedidos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { idsPedidosConvidadoDoUsuario } = await import("@/lib/pedidos-conta.server");
    const convidado = await idsPedidosConvidadoDoUsuario(supabaseAdmin, context.userId);
    const { data, error } = await supabaseAdmin
      .from("pedidos")
      .select(
        `
        id, status, valor_total, horario_entrega, observacoes,
        mercadopago_payment_id, created_at,
        enderecos:endereco_id ( cep, rua, numero, complemento, bairro, cidade, uf ),
        itens_pedido ( quantidade, preco_unitario, produtos:produto_id ( nome, imagem_url ) )
        `,
      )
      .or(
        convidado.length > 0
          ? `user_id.eq.${context.userId},id.in.(${convidado.join(",")})`
          : `user_id.eq.${context.userId}`,
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const buscarMeuPedido = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => z.object({ pedido_id: z.string().uuid() }).parse(raw))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: pedido, error } = await supabaseAdmin
      .from("pedidos")
      .select(
        `
        id, status, valor_total, horario_entrega, observacoes,
        mercadopago_payment_id, created_at,
        enderecos:endereco_id ( cep, rua, numero, complemento, bairro, cidade, uf ),
        itens_pedido ( quantidade, preco_unitario, produtos:produto_id ( nome, imagem_url ) )
        `,
      )
      .eq("id", data.pedido_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!pedido) return null;
    // Do usuário (feito logado) ou feito sem conta com o mesmo e-mail confirmado.
    const { data: dono } = await supabaseAdmin
      .from("pedidos")
      .select("user_id")
      .eq("id", data.pedido_id)
      .maybeSingle();
    if (dono?.user_id === context.userId) return pedido;
    if (dono?.user_id == null) {
      const { idsPedidosConvidadoDoUsuario } = await import("@/lib/pedidos-conta.server");
      const convidado = await idsPedidosConvidadoDoUsuario(supabaseAdmin, context.userId);
      if (convidado.includes(data.pedido_id)) return pedido;
    }
    return null;
  });

/**
 * Busca pública de pedido — usada no link enviado por e-mail para
 * pedidos de convidado (sem `user_id`). Retorna somente pedidos cujo
 * `user_id` é NULL: pedidos vinculados a uma conta precisam de login.
 */
export const buscarPedidoConvidado = createServerFn({ method: "POST" })
  .inputValidator((raw) => z.object({ pedido_id: z.string().uuid() }).parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: pedido, error } = await supabaseAdmin
      .from("pedidos")
      .select(
        `
        id, status, valor_total, horario_entrega, observacoes,
        mercadopago_payment_id, created_at, user_id,
        enderecos:endereco_id ( cep, rua, numero, complemento, bairro, cidade, uf ),
        itens_pedido ( quantidade, preco_unitario, produtos:produto_id ( nome, imagem_url ) )
        `,
      )
      .eq("id", data.pedido_id)
      .is("user_id", null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return pedido;
  });

/**
 * Reenvia o e-mail de confirmação de um pedido de convidado.
 * Não exige login: valida o e-mail informado contra o cliente do pedido
 * e aplica rate limit por IP para evitar abuso.
 */
export const reenviarEmailConfirmacaoConvidado = createServerFn({ method: "POST" })
  .inputValidator((raw) =>
    z.object({ pedido_id: z.string().uuid(), email: z.string().email() }).parse(raw),
  )
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { enforceRateLimit, clientKeyFromHeaders } = await import("@/lib/rate-limit.server");
    const ip = clientKeyFromHeaders(getRequest().headers);
    const message =
      "Muitos reenvios de e-mail. Aguarde {s}s e tente novamente ou fale com o atendimento.";
    await enforceRateLimit({
      key: `reenvio-confirmacao:${ip}`,
      limit: 5,
      windowSeconds: 600,
      message,
    });
    // Por pedido também: trocar de IP não permite encher a caixa do cliente.
    await enforceRateLimit({
      key: `reenvio-confirmacao:pedido:${data.pedido_id}`,
      limit: 3,
      windowSeconds: 3600,
      message,
    });

    const { reenviarConfirmacaoConvidado } = await import("@/lib/reenviar-confirmacao.server");
    return reenviarConfirmacaoConvidado({
      pedidoId: data.pedido_id,
      email: data.email,
    });
  });

/**
 * Status do último e-mail enviado para o pedido de convidado + saldo de
 * reenvios do IP na janela de 10 minutos. Não expõe o e-mail completo.
 */
export const statusEnvioEmailConvidado = createServerFn({ method: "POST" })
  .inputValidator((raw) => z.object({ pedido_id: z.string().uuid() }).parse(raw))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { clientKeyFromHeaders } = await import("@/lib/rate-limit.server");
    const { statusEnvioPedido } = await import("@/lib/email-status.server");
    return statusEnvioPedido({
      pedidoId: data.pedido_id,
      ip: clientKeyFromHeaders(getRequest().headers),
      limite: 5,
      janelaSegundos: 600,
    });
  });
