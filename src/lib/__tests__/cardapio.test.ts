/** Regras do cardápio: montagem a partir do banco, faixas, selos e validação. */
import { describe, it, expect } from "vitest";
import {
  faixaGramaturaPrato,
  faixaPreco,
  fotoPrato,
  gerarSlug,
  lerSelos,
  lerSobre,
  montarCardapio,
  nomeDoProduto,
  pratoSchema,
  selosComuns,
  temVariacoes,
  tituloOpcao,
  type PratoRow,
  type ProdutoOpcaoRow,
} from "@/lib/cardapio";
import { MOLHOS, pratoPreLancamento } from "@/lib/pre-lancamento";
import { TODOS_OS_SELOS } from "@/lib/selos";

const prato = (p: Partial<PratoRow> & { id: string }): PratoRow => ({
  slug: p.id,
  nome: `Prato ${p.id}`,
  categoria: "Massas",
  resumo: null,
  imagem_url: null,
  sobre: [],
  rotulo_variacao: null,
  destaque: false,
  ordem: 0,
  ativo: true,
  ...p,
});

const opcao = (p: Partial<ProdutoOpcaoRow> & { id: string }): ProdutoOpcaoRow => ({
  nome: `Produto ${p.id}`,
  preco: 45,
  estoque: 10,
  imagem_url: null,
  gramatura_g: 340,
  ativo: true,
  prato_id: null,
  variacao: null,
  ingredientes: null,
  selos: [],
  nota_oleos: null,
  sobre: [],
  ordem: 0,
  ...p,
});

describe("montarCardapio", () => {
  it("junta opções ao prato, na ordem do painel, e ignora inativos e pratos sem opção", () => {
    const r = montarCardapio(
      [
        prato({ id: "b", ordem: 2 }),
        prato({ id: "a", ordem: 1 }),
        prato({ id: "inativo", ativo: false }),
        prato({ id: "vazio" }),
      ],
      [
        opcao({ id: "a2", prato_id: "a", ordem: 2, variacao: "Funghi" }),
        opcao({ id: "a1", prato_id: "a", ordem: 1, variacao: "Ragu", preco: "39.9" }),
        opcao({ id: "a3", prato_id: "a", ativo: false }),
        opcao({ id: "rascunho", prato_id: "vazio", preco: 0 }),
        opcao({ id: "b1", prato_id: "b" }),
        opcao({ id: "x", prato_id: "inativo" }),
        opcao({ id: "solto" }),
      ],
    );
    expect(r.map((p) => p.id)).toEqual(["a", "b"]);
    expect(r[0]!.opcoes.map((o) => o.produtoId)).toEqual(["a1", "a2"]);
    expect(r[0]!.opcoes[0]!.preco).toBe(39.9);
  });

  it("lê selos e blocos com segurança (descarta valores inválidos)", () => {
    expect(lerSelos(["sem-lactose", "inventado", "sem-trigo", "sem-trigo"])).toEqual([
      "sem-trigo",
      "sem-lactose",
    ]);
    expect(
      lerSobre([{ rotulo: "Molho", texto: "Ok" }, { rotulo: "" }, "lixo", { texto: "sem rótulo" }]),
    ).toEqual([{ rotulo: "Molho", texto: "Ok", destaque: null }]);
    expect(lerSobre(null)).toEqual([]);
  });
});

describe("apresentação", () => {
  const [gnocchi] = montarCardapio(
    [prato({ id: "g", nome: "Gnocchi artesanal", rotulo_variacao: "molho" })],
    [
      opcao({
        id: "r",
        prato_id: "g",
        variacao: "Ragu italiano",
        ordem: 1,
        gramatura_g: 330,
        selos: TODOS_OS_SELOS,
        imagem_url: "/r.webp",
      }),
      opcao({
        id: "f",
        prato_id: "g",
        variacao: "Funghi",
        ordem: 2,
        preco: 49,
        selos: TODOS_OS_SELOS.filter((s) => s !== "sem-lactose"),
      }),
    ],
  );

  it("faixas de preço e gramatura", () => {
    expect(faixaPreco(gnocchi!)).toEqual({ min: 45, varia: true });
    expect(faixaGramaturaPrato(gnocchi!)).toBe("330–340 g");
  });

  it("selos comuns a todas as opções (sem 'Sem lactose')", () => {
    expect(selosComuns(gnocchi!)).not.toContain("sem-lactose");
    expect(selosComuns(gnocchi!)).toHaveLength(7);
  });

  it("título da opção e prato fixo", () => {
    expect(tituloOpcao(gnocchi!, gnocchi!.opcoes[0]!)).toBe("Gnocchi artesanal com ragu italiano");
    expect(temVariacoes(gnocchi!)).toBe(true);
    const [fixo] = montarCardapio([prato({ id: "p" })], [opcao({ id: "o", prato_id: "p" })]);
    expect(temVariacoes(fixo!)).toBe(false);
    expect(tituloOpcao(fixo!, fixo!.opcoes[0]!)).toBe("Prato p");
  });

  it("foto: a do prato; sem ela, a da primeira opção com foto; sem nenhuma, null", () => {
    expect(fotoPrato(gnocchi!)).toBe("/r.webp");
    expect(fotoPrato({ ...gnocchi!, imagem_url: "/base.webp" })).toBe("/base.webp");
    expect(fotoPrato({ imagem_url: null, opcoes: [] })).toBeNull();
  });

  it("nome do produto no carrinho", () => {
    expect(nomeDoProduto("Gnocchi artesanal", "Ragu")).toBe("Gnocchi artesanal — Ragu");
    expect(nomeDoProduto("Escondidinho", "  ")).toBe("Escondidinho");
  });
});

describe("gerarSlug e validação do prato", () => {
  it("gera endereço sem acentos e sem símbolos", () => {
    expect(gerarSlug("Gnocchi Artesanal!")).toBe("gnocchi-artesanal");
    expect(gerarSlug("  Frango à Parmegiana (zero trigo) ")).toBe("frango-a-parmegiana-zero-trigo");
    expect(gerarSlug("Pão de Queijo")).toBe("pao-de-queijo");
  });

  it("recusa endereço inválido e aceita o gerado", () => {
    const base = {
      nome: "Pão de Queijo",
      categoria: "Lanches",
      sobre: [],
      destaque: false,
      ordem: 0,
      ativo: true,
    };
    expect(pratoSchema.safeParse({ ...base, slug: "Pão de Queijo" }).success).toBe(false);
    expect(pratoSchema.safeParse({ ...base, slug: gerarSlug(base.nome) }).success).toBe(true);
  });
});

describe("pratoPreLancamento", () => {
  it("monta o Gnocchi com os textos daqui e preço/estoque do banco", () => {
    const p = pratoPreLancamento([
      { id: MOLHOS[0]!.produtoId, nome: "Gnocchi — Ragu", preco: "45", estoque: 3, imagem_url: null },
    ]);
    expect(p.opcoes).toHaveLength(2);
    expect(p.opcoes[0]).toMatchObject({ preco: 45, estoque: 3, gramatura: 330 });
    // Sem produto no banco: indisponível.
    expect(p.opcoes[1]!.estoque).toBe(0);
    // "Principal" fica no prato, não repete na opção.
    expect(p.sobre.map((b) => b.rotulo)).toEqual(["Principal"]);
    expect(p.opcoes[0]!.sobre.map((b) => b.rotulo)).toEqual(["Molho"]);
    expect(p.opcoes[1]!.selos).not.toContain("sem-lactose");
  });
});
