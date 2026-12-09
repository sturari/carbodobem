-- Confirmação de pedido pelo WhatsApp (API oficial da Meta).
--
-- 1. pedidos.whatsapp_optin: o cliente marcou, no checkout, que aceita receber
--    as atualizações do pedido pelo WhatsApp (exigência da Meta e da LGPD).
-- 2. whatsapp_envios: uma linha por mensagem (pedido + evento). A chave única
--    impede mensagem repetida; o webhook da Meta atualiza o status
--    (enviado -> entregue -> lido, ou falhou).
--
-- Rode no SQL Editor do Supabase ANTES de publicar o código: o checkout grava
-- whatsapp_optin no pedido. Pode rodar mais de uma vez.

ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS whatsapp_optin boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.whatsapp_envios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
  evento text NOT NULL,
  telefone text NOT NULL,
  status text NOT NULL DEFAULT 'enviando'
    CHECK (status IN ('enviando', 'enviado', 'entregue', 'lido', 'falhou')),
  wamid text UNIQUE,
  erro text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pedido_id, evento)
);

DROP TRIGGER IF EXISTS trg_whatsapp_envios_updated ON public.whatsapp_envios;
CREATE TRIGGER trg_whatsapp_envios_updated BEFORE UPDATE ON public.whatsapp_envios
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Só o servidor (service role) grava; o painel (admin logado) apenas lê.
GRANT SELECT ON public.whatsapp_envios TO authenticated;
ALTER TABLE public.whatsapp_envios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "whatsapp_envios_admin_read" ON public.whatsapp_envios;
CREATE POLICY "whatsapp_envios_admin_read" ON public.whatsapp_envios
  FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));
