/**
 * Modo pré-lançamento da página inicial.
 *
 * Com PRE_LANCAMENTO = true a home mostra só o prato em destaque (com escolha
 * de molho e encomenda direta) e o vídeo de primeira vez. Para voltar ao
 * catálogo completo, troque para false.
 *
 * Cada molho é um produto próprio no banco (ver a migração
 * supabase/migrations/20261201120000_produtos_pre_lancamento.sql): assim o
 * pedido, o e-mail e o painel admin mostram qual molho foi escolhido, e o
 * preço cobrado continua vindo do banco.
 */
import { selosExceto, TODOS_OS_SELOS, type SeloId } from "@/lib/selos";
import type { PratoView } from "@/lib/cardapio";

export const PRE_LANCAMENTO = true;

export const PRATO_DESTAQUE = {
  nome: "Gnocchi artesanal",
  /** Preço exibido enquanto os produtos não carregam do banco. */
  precoExibido: 45,
  /** Foto do nhoque sem molho (antes de escolher). Arquivos em public/pratos/. */
  imagem: "/pratos/gnocchi.webp",
};

export type SobreBloco = { rotulo: string; destaque?: string; texto: string };

const PRINCIPAL: SobreBloco = {
  rotulo: "Principal",
  destaque: "Gnocchi artesanal de batata de verdade",
  texto: "Massa leve e delicada que desmancha na boca. Sem farinha de trigo.",
};

export type Molho = {
  produtoId: string;
  nome: string;
  /** Foto do prato pronto com este molho (card de compra e card de amostra). */
  imagem: string;
  /**
   * Texto "Sobre o prato" do card de amostra (botão com seta em V), em blocos:
   * `rotulo` (ex.: "Principal", "Molho"), `destaque` opcional em negrito e `texto`.
   * Lista vazia = aparece "Descrição do prato em breve.".
   */
  sobre: SobreBloco[];
  /** Peso do prato com este molho (gramas). */
  gramatura: number;
  /** Lista de ingredientes (aparece em "Ingredientes", dentro de "Sobre o prato"). */
  ingredientes: string;
  /** Selos que valem para esta receita (ver src/lib/selos.ts). */
  selos: SeloId[];
  /**
   * Nota do asterisco em "Sem adição de óleos vegetais*". Sem nota, o selo
   * aparece sem asterisco.
   */
  notaOleos?: string;
};

export const MOLHOS: Molho[] = [
  {
    produtoId: "bd98eddb-5bc4-4c09-b463-1a6e105e6ab6",
    nome: "Ragu italiano de carne moída",
    imagem: "/pratos/gnocchi-ragu.webp",
    gramatura: 330,
    ingredientes:
      "Carne moída, tomate italiano, cebola, cenoura, beterraba, alho, banha de porco, azeite de oliva extravirgem, manjericão e sal.",
    selos: TODOS_OS_SELOS,
    notaOleos: "*Apenas azeite de oliva extravirgem.",
    sobre: [
      PRINCIPAL,
      {
        rotulo: "Molho",
        destaque: "Ragu italiano de carne moída",
        texto:
          "Ragu encorpado feito com carne moída cozida lentamente em fogo baixo. Servido junto ao nosso molho rústico de tomates assados, preparado na casa.",
      },
    ],
  },
  {
    produtoId: "9cba67e7-ff11-4845-993a-ec9ddb45649d",
    nome: "Funghi e shitake ao vinho branco",
    imagem: "/pratos/gnocchi-funghi.webp",
    gramatura: 340,
    ingredientes: "Funghi, shitake, molho bechamel caseiro, vinho branco, manteiga e sal.",
    // Tem lactose (bechamel e manteiga): sem o selo "Sem lactose"; também sem "Sem conservantes".
    selos: selosExceto("sem-lactose", "sem-conservantes"),
    sobre: [
      PRINCIPAL,
      {
        rotulo: "Molho",
        destaque: "Funghi e shiitake ao vinho branco",
        texto:
          "O sabor intenso dos cogumelos dá profundidade ao molho de textura aveludada e ao aroma suave de vinho branco.",
      },
    ],
  },
];

/** Gramatura para exibir antes de escolher o molho: "340 g" ou a faixa "330–340 g". */
export function faixaGramatura(molhos: Molho[] = MOLHOS): string {
  const pesos = molhos.map((m) => m.gramatura);
  const min = Math.min(...pesos);
  const max = Math.max(...pesos);
  return min === max ? `${min} g` : `${min}–${max} g`;
}

export const VIDEO_PRIMEIRA_VEZ = {
  src: "/videos/tutorial-primeira-vez.mp4",
  poster: "/videos/tutorial-primeira-vez.jpg",
};

type ProdutoDoBanco = {
  id: string;
  nome: string;
  preco: number | string;
  estoque: number;
  imagem_url: string | null;
};

/**
 * O Gnocchi do pré-lançamento no mesmo formato do cardápio (PratoView), para
 * usar os mesmos componentes. Textos e fotos vêm daqui; preço e estoque, do
 * banco (sem o produto no banco, a opção aparece indisponível).
 */
export function pratoPreLancamento(produtos: ProdutoDoBanco[]): PratoView {
  return {
    id: "pre-lancamento",
    slug: "gnocchi-artesanal",
    nome: PRATO_DESTAQUE.nome,
    categoria: "Massas",
    resumo: null,
    imagem_url: PRATO_DESTAQUE.imagem,
    sobre: [PRINCIPAL],
    rotuloVariacao: "molho",
    destaque: true,
    opcoes: MOLHOS.map((m) => {
      const p = produtos.find((x) => x.id === m.produtoId);
      return {
        produtoId: m.produtoId,
        variacao: m.nome,
        nomeProduto: p?.nome ?? `${PRATO_DESTAQUE.nome} — ${m.nome}`,
        preco: Number(p?.preco ?? PRATO_DESTAQUE.precoExibido),
        estoque: p?.estoque ?? 0,
        imagem_url: m.imagem,
        gramatura: m.gramatura,
        ingredientes: m.ingredientes,
        selos: m.selos,
        notaOleos: m.notaOleos ?? null,
        // O bloco "Principal" é do prato; aqui fica só o do molho.
        sobre: m.sobre.filter((b) => b !== PRINCIPAL),
      };
    }),
  };
}
