/**
 * Cardápio do lançamento: um PRATO (o que aparece no cardápio e tem página
 * própria em /prato/<slug>) com uma ou mais OPÇÕES (os produtos: o que vai ao
 * carrinho, com preço, estoque e gramatura). Prato fixo = uma opção sem nome
 * de variação; prato com variação = várias opções (ex.: molhos do Gnocchi).
 *
 * Tudo aqui é puro (sem banco): usado pelo servidor, pelo painel e pelas telas.
 */
import { z } from "zod";
import { TODOS_OS_SELOS, type SeloId } from "@/lib/selos";

export type BlocoSobre = { rotulo: string; destaque?: string | null; texto: string };

export type OpcaoPrato = {
  produtoId: string;
  /** Nome da opção ("Ragu italiano de carne moída"); null em prato fixo. */
  variacao: string | null;
  /** Nome do produto (é o que aparece no carrinho e no pedido). */
  nomeProduto: string;
  preco: number;
  estoque: number;
  imagem_url: string | null;
  gramatura: number | null;
  ingredientes: string | null;
  selos: SeloId[];
  notaOleos: string | null;
  sobre: BlocoSobre[];
};

export type PratoView = {
  id: string;
  slug: string;
  nome: string;
  categoria: string;
  resumo: string | null;
  imagem_url: string | null;
  sobre: BlocoSobre[];
  /** "molho" -> "Escolha o molho"; null -> "opção". */
  rotuloVariacao: string | null;
  destaque: boolean;
  opcoes: OpcaoPrato[];
};

// ---------- validação (painel e servidor) ----------

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const blocoSobreSchema = z.object({
  rotulo: z.string().trim().min(1, "Informe o título do bloco.").max(40),
  destaque: z.string().trim().max(160).optional().nullable(),
  texto: z.string().trim().min(1, "Informe o texto do bloco.").max(1200),
});

export const sobreSchema = z.array(blocoSobreSchema).max(8);

export const seloSchema = z.enum(TODOS_OS_SELOS as [SeloId, ...SeloId[]]);

export const pratoSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do prato.").max(120),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(SLUG_RE, "Endereço inválido: use letras minúsculas, números e hífens."),
  categoria: z.string().trim().min(1, "Informe a categoria.").max(60),
  resumo: z.string().trim().max(300).optional().nullable(),
  imagem_url: z.string().trim().max(500).optional().nullable(),
  sobre: sobreSchema,
  rotulo_variacao: z.string().trim().max(30).optional().nullable(),
  destaque: z.boolean(),
  ordem: z.number().int().min(0).max(9999),
  ativo: z.boolean(),
});
export type PratoInput = z.infer<typeof pratoSchema>;

/** Campos de opção que ficam nos produtos (além de nome, preço, estoque…). */
export const opcaoCamposSchema = z.object({
  prato_id: z.string().uuid().optional().nullable(),
  variacao: z.string().trim().max(120).optional().nullable(),
  ingredientes: z.string().trim().max(1500).optional().nullable(),
  selos: z.array(seloSchema).max(TODOS_OS_SELOS.length).optional(),
  nota_oleos: z.string().trim().max(200).optional().nullable(),
  sobre: sobreSchema.optional(),
  ordem: z.number().int().min(0).max(9999).optional(),
});

// ---------- montagem a partir do banco ----------

export type PratoRow = {
  id: string;
  slug: string;
  nome: string;
  categoria: string;
  resumo: string | null;
  imagem_url: string | null;
  sobre: unknown;
  rotulo_variacao: string | null;
  destaque: boolean;
  ordem: number;
  ativo: boolean;
};

export type ProdutoOpcaoRow = {
  id: string;
  nome: string;
  preco: number | string;
  estoque: number;
  imagem_url: string | null;
  gramatura_g: number | null;
  ativo: boolean;
  prato_id: string | null;
  variacao: string | null;
  ingredientes: string | null;
  selos: string[] | null;
  nota_oleos: string | null;
  sobre: unknown;
  ordem: number | null;
};

/** Lê os blocos gravados como JSON, descartando o que não tiver o formato certo. */
export function lerSobre(valor: unknown): BlocoSobre[] {
  if (!Array.isArray(valor)) return [];
  const out: BlocoSobre[] = [];
  for (const b of valor) {
    const r = blocoSobreSchema.safeParse(b);
    if (r.success) out.push({ ...r.data, destaque: r.data.destaque || null });
  }
  return out;
}

const ehSelo = (s: string): s is SeloId => (TODOS_OS_SELOS as string[]).includes(s);

/** Selos válidos, sem repetição, na ordem oficial da marca. */
export function lerSelos(valor: string[] | null | undefined): SeloId[] {
  const set = new Set((valor ?? []).filter(ehSelo));
  return TODOS_OS_SELOS.filter((s) => set.has(s));
}

export function opcaoDoProduto(p: ProdutoOpcaoRow): OpcaoPrato {
  return {
    produtoId: p.id,
    variacao: p.variacao?.trim() || null,
    nomeProduto: p.nome,
    preco: Number(p.preco),
    estoque: p.estoque,
    imagem_url: p.imagem_url,
    gramatura: p.gramatura_g,
    ingredientes: p.ingredientes?.trim() || null,
    selos: lerSelos(p.selos),
    notaOleos: p.nota_oleos?.trim() || null,
    sobre: lerSobre(p.sobre),
  };
}

/**
 * Junta pratos e produtos no formato das telas: só pratos ativos com ao menos
 * uma opção ativa e com preço, opções e pratos na ordem definida no painel (empate: nome).
 */
export function montarCardapio(pratos: PratoRow[], produtos: ProdutoOpcaoRow[]): PratoView[] {
  const porPrato = new Map<string, ProdutoOpcaoRow[]>();
  for (const p of produtos) {
    // Sem preço = rascunho no painel: não aparece no site.
    if (!p.ativo || !p.prato_id || !(Number(p.preco) > 0)) continue;
    const lista = porPrato.get(p.prato_id) ?? [];
    lista.push(p);
    porPrato.set(p.prato_id, lista);
  }
  const porOrdem = <T extends { ordem: number | null; nome: string }>(a: T, b: T) =>
    (a.ordem ?? 0) - (b.ordem ?? 0) || a.nome.localeCompare(b.nome, "pt-BR");

  return pratos
    .filter((pr) => pr.ativo && (porPrato.get(pr.id)?.length ?? 0) > 0)
    .sort(porOrdem)
    .map((pr) => ({
      id: pr.id,
      slug: pr.slug,
      nome: pr.nome,
      categoria: pr.categoria,
      resumo: pr.resumo?.trim() || null,
      imagem_url: pr.imagem_url,
      sobre: lerSobre(pr.sobre),
      rotuloVariacao: pr.rotulo_variacao?.trim() || null,
      destaque: pr.destaque,
      opcoes: porPrato.get(pr.id)!.sort(porOrdem).map(opcaoDoProduto),
    }));
}

// ---------- apresentação ----------

/** "Gnocchi artesanal com ragu italiano…" (ou só o nome, em prato fixo). */
export function tituloOpcao(prato: Pick<PratoView, "nome">, opcao: Pick<OpcaoPrato, "variacao">) {
  if (!opcao.variacao) return prato.nome;
  const v = opcao.variacao;
  return `${prato.nome} com ${v.charAt(0).toLowerCase()}${v.slice(1)}`;
}

export const temVariacoes = (prato: Pick<PratoView, "opcoes">) =>
  prato.opcoes.length > 1 || !!prato.opcoes[0]?.variacao;

export const rotuloEscolha = (prato: Pick<PratoView, "rotuloVariacao">) =>
  prato.rotuloVariacao || "opção";

/** "R$ 45,00" ou "a partir de R$ 39,90". */
export function faixaPreco(prato: Pick<PratoView, "opcoes">): { min: number; varia: boolean } {
  const precos = prato.opcoes.map((o) => o.preco);
  const min = Math.min(...precos);
  return { min, varia: precos.some((p) => p !== min) };
}

/** "340 g" ou "330–340 g"; null se nenhuma opção informar o peso. */
export function faixaGramaturaPrato(prato: Pick<PratoView, "opcoes">): string | null {
  const pesos = prato.opcoes.map((o) => o.gramatura).filter((g): g is number => !!g);
  if (pesos.length === 0) return null;
  const min = Math.min(...pesos);
  const max = Math.max(...pesos);
  return min === max ? `${min} g` : `${min}–${max} g`;
}

/** Selos que valem para todas as opções do prato (para o card do cardápio). */
export function selosComuns(prato: Pick<PratoView, "opcoes">): SeloId[] {
  if (prato.opcoes.length === 0) return [];
  return TODOS_OS_SELOS.filter((s) => prato.opcoes.every((o) => o.selos.includes(s)));
}

/** Foto principal: a do prato; sem ela, a da primeira opção que tiver. */
export const fotoPrato = (prato: Pick<PratoView, "imagem_url" | "opcoes">) =>
  prato.imagem_url || prato.opcoes.find((o) => o.imagem_url)?.imagem_url || null;

/** Nome do produto (carrinho, pedido, e-mail) a partir do prato e da opção. */
export const nomeDoProduto = (prato: string, variacao: string | null | undefined) =>
  variacao?.trim() ? `${prato.trim()} — ${variacao.trim()}` : prato.trim();

export const disponivel = (o: Pick<OpcaoPrato, "estoque">) => o.estoque > 0;

/** Endereço da página a partir do nome: "Gnocchi Artesanal!" -> "gnocchi-artesanal". */
export function gerarSlug(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** Categorias na ordem em que aparecem no cardápio. */
export const categoriasDe = (pratos: Pick<PratoView, "categoria">[]) =>
  Array.from(new Set(pratos.map((p) => p.categoria)));
