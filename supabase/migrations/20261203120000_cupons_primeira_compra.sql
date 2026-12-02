-- Cupons de desconto + verificação de primeira compra.

-- 1) Cupons. Sem políticas de leitura: só o servidor (service role) consulta,
--    então ninguém lista os cupons pelo navegador.
CREATE TABLE IF NOT EXISTS public.cupons (
  codigo TEXT PRIMARY KEY,
  percentual NUMERIC(5,2) NOT NULL CHECK (percentual > 0 AND percentual <= 100),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  apenas_primeira_compra BOOLEAN NOT NULL DEFAULT FALSE,
  valido_ate TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.cupons ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.cupons TO service_role;

INSERT INTO public.cupons (codigo, percentual, ativo, apenas_primeira_compra)
VALUES ('CARBO10', 10, true, true)
ON CONFLICT (codigo) DO NOTHING;

-- 2) Pedido guarda o cupom usado, o desconto e uma impressão digital do CPF
--    (HMAC calculado no servidor; o CPF em si continua não sendo gravado).
ALTER TABLE public.pedidos ADD COLUMN IF NOT EXISTS cupom_codigo TEXT;
ALTER TABLE public.pedidos ADD COLUMN IF NOT EXISTS desconto NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.pedidos ADD COLUMN IF NOT EXISTS cpf_hash TEXT;
CREATE INDEX IF NOT EXISTS pedidos_cpf_hash_idx ON public.pedidos (cpf_hash);

-- 3) Já comprou? Conta só pedido PAGO (pendente/cancelado não conta) do mesmo
--    CPF, conta, e-mail ou telefone.
CREATE OR REPLACE FUNCTION public.cliente_ja_comprou(
  p_email TEXT,
  p_telefone TEXT,
  p_cpf_hash TEXT,
  p_user_id UUID
) RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pedidos p
    LEFT JOIN public.clientes c ON c.id = p.cliente_id
    -- ::text: compara como texto para funcionar mesmo na mesma transação que
    -- criou o valor 'pagamento_confirmado' do enum (caso do setup-inicial.sql).
    WHERE p.status::text IN ('pagamento_confirmado', 'em_preparo', 'saiu_para_entrega', 'entregue')
      AND (
        (p_user_id IS NOT NULL AND p.user_id = p_user_id)
        OR (p_cpf_hash IS NOT NULL AND p.cpf_hash = p_cpf_hash)
        OR (p_email IS NOT NULL AND lower(c.email) = lower(p_email))
        OR (p_telefone IS NOT NULL AND p_telefone <> ''
            AND regexp_replace(c.telefone, '\D', '', 'g') = p_telefone)
      )
  );
$$;
REVOKE ALL ON FUNCTION public.cliente_ja_comprou(TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cliente_ja_comprou(TEXT, TEXT, TEXT, UUID) TO service_role;
