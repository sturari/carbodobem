import { createFileRoute } from "@tanstack/react-router";
import {
  assinaturaMetaValida,
  avancaStatus,
  statusDoWebhook,
  type StatusEnvio,
} from "@/lib/whatsapp";

/**
 * Webhook do WhatsApp (Meta). URL cadastrada no app da Meta:
 *   https://www.carbodobem.com.br/api/public/webhooks/whatsapp
 *
 * GET: verificação do cadastro (hub.verify_token = WHATSAPP_VERIFY_TOKEN).
 * POST: avisos de status das mensagens (enviado, entregue, lido, falhou).
 * Só aceita POST com assinatura X-Hub-Signature-256 válida (WHATSAPP_APP_SECRET).
 * Mensagens que os clientes escrevem chegam no app WhatsApp Business; aqui
 * são ignoradas.
 */
export const Route = createFileRoute("/api/public/webhooks/whatsapp")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        const esperado = process.env.WHATSAPP_VERIFY_TOKEN;
        if (
          esperado &&
          url.searchParams.get("hub.mode") === "subscribe" &&
          url.searchParams.get("hub.verify_token") === esperado
        ) {
          return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
        }
        return new Response("Forbidden", { status: 403 });
      },

      POST: async ({ request }: { request: Request }) => {
        const segredo = process.env.WHATSAPP_APP_SECRET;
        if (!segredo) {
          console.error("[whatsapp webhook] WHATSAPP_APP_SECRET ausente");
          return new Response("Missing config", { status: 500 });
        }
        const corpo = await request.text();
        if (!assinaturaMetaValida(corpo, request.headers.get("x-hub-signature-256"), segredo)) {
          console.warn("[whatsapp webhook] assinatura inválida");
          return new Response("Invalid signature", { status: 401 });
        }
        let json: unknown;
        try {
          json = JSON.parse(corpo);
        } catch {
          return new Response("Bad request", { status: 400 });
        }

        const atualizacoes = statusDoWebhook(json);
        if (atualizacoes.length > 0) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          for (const a of atualizacoes) {
            const { data: atual } = await supabaseAdmin
              .from("whatsapp_envios")
              .select("status")
              .eq("wamid", a.wamid)
              .maybeSingle();
            if (!atual || !avancaStatus(atual.status as StatusEnvio, a.status)) continue;
            await supabaseAdmin
              .from("whatsapp_envios")
              .update({ status: a.status, erro: a.erro })
              .eq("wamid", a.wamid);
          }
        }
        // 200 sempre que a assinatura confere, para a Meta não repetir o aviso.
        return new Response("OK", { status: 200 });
      },
    },
  },
});
