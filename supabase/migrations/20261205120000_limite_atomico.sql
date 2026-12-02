-- Limite de requisições atômico (substitui o "lê e depois grava" do app,
-- que deixava passar várias requisições simultâneas).
-- Retorna 0 se a chamada foi aceita; senão, os segundos até liberar.
-- Só o servidor (service_role) pode chamar. Rodar de novo não duplica nada.
CREATE OR REPLACE FUNCTION public.consumir_limite(
  p_chave text,
  p_limite integer,
  p_janela_segundos integer
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inicio timestamptz;
  v_contagem integer;
  v_janela interval := make_interval(secs => p_janela_segundos);
BEGIN
  INSERT INTO public.rate_limits AS rl (key, window_start, count, updated_at)
  VALUES (p_chave, now(), 1, now())
  ON CONFLICT (key) DO UPDATE SET
    window_start = CASE WHEN rl.window_start < now() - v_janela THEN now() ELSE rl.window_start END,
    count = CASE WHEN rl.window_start < now() - v_janela THEN 1 ELSE rl.count + 1 END,
    updated_at = now()
  RETURNING window_start, count INTO v_inicio, v_contagem;

  -- Limpeza ocasional de chaves antigas (≈1 a cada 200 chamadas).
  IF random() < 0.005 THEN
    DELETE FROM public.rate_limits WHERE updated_at < now() - interval '2 days';
  END IF;

  IF v_contagem > p_limite THEN
    RETURN GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_inicio + v_janela - now())))::integer);
  END IF;
  RETURN 0;
END;
$$;

REVOKE ALL ON FUNCTION public.consumir_limite(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consumir_limite(text, integer, integer) TO service_role;
