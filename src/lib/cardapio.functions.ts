import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PratoView } from "@/lib/cardapio";

/**
 * Leitura pública do cardápio (home e /prato/<slug>). Usa a chave pública:
 * as políticas do banco já escondem pratos e produtos inativos. Cache curto
 * em memória, limpo pelo painel ao salvar.
 */
const TTL_MS = 60_000;
let cache: { pratos: PratoView[]; expiraEm: number } | null = null;

export function invalidarCacheCardapio() {
  cache = null;
}

const COLS_PRATO =
  "id, slug, nome, categoria, resumo, imagem_url, sobre, rotulo_variacao, destaque, ordem, ativo";
export const COLS_OPCAO =
  "id, nome, preco, estoque, imagem_url, gramatura_g, ativo, prato_id, variacao, ingredientes, selos, nota_oleos, sobre, ordem";

async function carregarCardapio(): Promise<PratoView[]> {
  if (cache && cache.expiraEm > Date.now()) return cache.pratos;
  const { createClient } = await import("@supabase/supabase-js");
  const { montarCardapio } = await import("@/lib/cardapio");
  const supa = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
  const [pratosR, produtosR] = await Promise.all([
    supa.from("pratos").select(COLS_PRATO).eq("ativo", true),
    supa.from("produtos").select(COLS_OPCAO).eq("ativo", true).not("prato_id", "is", null),
  ]);
  if (pratosR.error || produtosR.error) {
    // Ex.: migração do cardápio ainda não aplicada. O site segue sem cardápio.
    console.error("[cardapio] falha ao carregar", pratosR.error ?? produtosR.error);
    return [];
  }
  const pratos = montarCardapio(pratosR.data ?? [], produtosR.data ?? []);
  cache = { pratos, expiraEm: Date.now() + TTL_MS };
  return pratos;
}

export const listarCardapio = createServerFn({ method: "GET" }).handler(async () => ({
  pratos: await carregarCardapio(),
}));

export const buscarPrato = createServerFn({ method: "GET" })
  .inputValidator((raw) => z.object({ slug: z.string().min(1).max(80) }).parse(raw))
  .handler(async ({ data }) => {
    const pratos = await carregarCardapio();
    return { prato: pratos.find((p) => p.slug === data.slug) ?? null };
  });
