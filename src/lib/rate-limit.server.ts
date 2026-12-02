/**
 * Rate limiter simples backed by Postgres.
 *
 * Nota: o backend não tem primitivo padronizado de rate limiting; este é um
 * limitador ad-hoc, best-effort, para reduzir abuso nos endpoints de
 * pagamento. Não substitui um WAF/edge rate limiter.
 *
 * Estratégia: janela fixa por chave (ex.: IP + rota). A função SQL
 * `consumir_limite` incrementa o contador de forma atômica (requisições
 * simultâneas não escapam); se ela ainda não existir no banco, cai no modo
 * antigo (ler e gravar). Se estourar o limite, lança com a mensagem.
 */
type SupabaseAdmin = Awaited<
  typeof import("@/integrations/supabase/client.server")
>["supabaseAdmin"];

/** Erro de limite excedido (a mensagem já vem pronta para o cliente). */
export class LimiteExcedido extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LimiteExcedido";
  }
}

export type RateLimitOptions = {
  key: string;
  limit: number;
  windowSeconds: number;
  /** Mensagem exibida ao usuário; `{s}` é substituído pelos segundos restantes. */
  message?: string;
};

function mensagemLimite(opts: RateLimitOptions, segundos: number) {
  const template = opts.message ?? "Muitas tentativas. Aguarde {s}s e tente novamente.";
  return template.replace("{s}", String(Math.max(1, segundos)));
}

export async function enforceRateLimit(opts: RateLimitOptions): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const supa: SupabaseAdmin = supabaseAdmin;

  // Caminho principal: contador atômico no banco.
  try {
    const { data, error } = await supa.rpc("consumir_limite", {
      p_chave: opts.key,
      p_limite: opts.limit,
      p_janela_segundos: opts.windowSeconds,
    });
    if (!error && typeof data === "number") {
      if (data > 0) throw new LimiteExcedido(mensagemLimite(opts, data));
      return;
    }
  } catch (e) {
    if (e instanceof LimiteExcedido) throw e;
    /* função ainda não criada no banco: usa o modo antigo abaixo */
  }

  const now = new Date();
  const windowMs = opts.windowSeconds * 1000;

  const { data: row } = await supa
    .from("rate_limits")
    .select("key, window_start, count")
    .eq("key", opts.key)
    .maybeSingle();

  const currentStart = row ? new Date((row as { window_start: string }).window_start).getTime() : 0;
  const expired = !row || now.getTime() - currentStart > windowMs;

  if (expired) {
    await supa
      .from("rate_limits")
      .upsert(
        {
          key: opts.key,
          window_start: now.toISOString(),
          count: 1,
          updated_at: now.toISOString(),
        },
        { onConflict: "key" },
      );
    return;
  }

  const nextCount = ((row as { count: number }).count ?? 0) + 1;
  if (nextCount > opts.limit) {
    const retryInSec = Math.max(
      1,
      Math.ceil((currentStart + windowMs - now.getTime()) / 1000),
    );
    throw new LimiteExcedido(mensagemLimite(opts, retryInSec));
  }

  await supa
    .from("rate_limits")
    .update({ count: nextCount, updated_at: now.toISOString() })
    .eq("key", opts.key);
}

/**
 * Lê o saldo da janela atual sem consumir tentativa — usado para exibir
 * "X reenvios restantes" na interface.
 */
export async function peekRateLimit(
  opts: RateLimitOptions,
): Promise<{ restantes: number; resetEmSegundos: number }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const supa: SupabaseAdmin = supabaseAdmin;
  const { data: row } = await supa
    .from("rate_limits")
    .select("key, window_start, count")
    .eq("key", opts.key)
    .maybeSingle();

  const windowMs = opts.windowSeconds * 1000;
  const now = Date.now();
  const start = row
    ? new Date((row as { window_start: string }).window_start).getTime()
    : 0;

  if (!row || now - start > windowMs) {
    return { restantes: opts.limit, resetEmSegundos: 0 };
  }

  const usados = (row as { count: number }).count ?? 0;
  return {
    restantes: Math.max(0, opts.limit - usados),
    resetEmSegundos: Math.max(0, Math.ceil((start + windowMs - now) / 1000)),
  };
}


/** Extrai um identificador estável do chamador (IP) para chavear o limite. */
export function clientKeyFromHeaders(headers: {
  get(name: string): string | null | undefined;
}): string {
  // Na Vercel, estes cabeçalhos são preenchidos pela própria plataforma
  // (o valor enviado pelo navegador é sobrescrito), então não dá para forjar.
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) return vercel.split(",")[0]!.trim();
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  const cf = headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  return "unknown";
}
