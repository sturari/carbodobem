import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, ImageIcon, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/lib/cart-store";
import { formatBRL } from "@/lib/format";
import { SELOS } from "@/lib/selos";
import { IconeMarca } from "@/components/IconeMarca";
import {
  categoriasDe,
  disponivel,
  faixaGramaturaPrato,
  faixaPreco,
  fotoPrato,
  rotuloEscolha,
  selosComuns,
  temVariacoes,
  tituloOpcao,
  type BlocoSobre,
  type OpcaoPrato,
  type PratoView,
} from "@/lib/cardapio";

// ---------------------------------------------------------------------------
// Foto com espaço reservado
// ---------------------------------------------------------------------------

/**
 * Foto do prato. Sem foto cadastrada (ou enquanto não carrega / se falhar),
 * mostra o espaço reservado "Foto em breve" no mesmo tamanho: o layout fica
 * pronto antes de a foto existir.
 */
export function FotoPrato({
  src,
  alt,
  className = "aspect-[4/3]",
  carregarJa = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  carregarJa?: boolean;
}) {
  const [estado, setEstado] = useState<"carregando" | "ok" | "erro">("carregando");
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setEstado("carregando");
    const img = ref.current;
    if (img?.complete) setEstado(img.naturalWidth > 0 ? "ok" : "erro");
  }, [src]);

  return (
    <div className={`relative overflow-hidden bg-muted ${className}`}>
      {(estado !== "ok" || !src) && <EspacoFoto animado={!!src && estado === "carregando"} />}
      {src && (
        <img
          ref={ref}
          src={src}
          alt={alt}
          loading={carregarJa ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setEstado("ok")}
          onError={() => setEstado("erro")}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${estado === "ok" ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}

function EspacoFoto({ animado }: { animado: boolean }) {
  return (
    <div
      className={`${animado ? "anim-brilho" : ""} absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground`}
    >
      <ImageIcon className="h-8 w-8" aria-hidden="true" />
      <span className="text-sm">Foto em breve</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Selos, blocos "Sobre" e detalhes de uma opção
// ---------------------------------------------------------------------------

const rotuloCls = "text-[11px] font-bold uppercase tracking-wider text-primary";

export function SelosOpcao({ opcao }: { opcao: Pick<OpcaoPrato, "selos" | "notaOleos"> }) {
  if (opcao.selos.length === 0) return null;
  return (
    <>
      <ul className="mt-3 grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-3">
        {opcao.selos.map((id) => {
          const asterisco = id === "sem-oleos-vegetais" && opcao.notaOleos ? "*" : "";
          return (
            <li key={id} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <IconeMarca nome={`selo-${id}`} className="h-10 w-10 shrink-0 text-primary" />
              <span className="text-[11px] leading-snug text-foreground [overflow-wrap:anywhere] sm:text-xs">
                {SELOS[id].texto}
                {asterisco}
              </span>
            </li>
          );
        })}
      </ul>
      {opcao.notaOleos && opcao.selos.includes("sem-oleos-vegetais") && (
        <p className="mt-2 text-[11px] text-muted-foreground">{opcao.notaOleos}</p>
      )}
    </>
  );
}

/** Selos em miniatura (só ícones) para o card do cardápio. */
function SelosMini({ selos, max = 5 }: { selos: OpcaoPrato["selos"]; max?: number }) {
  if (selos.length === 0) return null;
  const extras = selos.length - max;
  return (
    <ul className="flex flex-wrap items-center gap-1.5" aria-label="Selos do prato">
      {selos.slice(0, max).map((id) => (
        <li key={id} title={SELOS[id].texto}>
          <IconeMarca nome={`selo-${id}`} className="h-7 w-7 text-primary" />
          <span className="sr-only">{SELOS[id].texto}</span>
        </li>
      ))}
      {extras > 0 && <li className="text-xs font-semibold text-primary">+{extras}</li>}
    </ul>
  );
}

export function BlocosSobre({ blocos }: { blocos: BlocoSobre[] }) {
  return (
    <>
      {blocos.map((b, i) => (
        <div key={`${b.rotulo}-${i}`}>
          <p className={rotuloCls}>{b.rotulo}</p>
          {b.destaque && <p className="font-semibold text-foreground">{b.destaque}</p>}
          <p className="whitespace-pre-line">{b.texto}</p>
        </div>
      ))}
    </>
  );
}

/**
 * Conteúdo de "Sobre o prato" para uma opção: blocos do prato (ex.:
 * Principal), blocos da opção (ex.: Molho), ingredientes + selos e gramatura.
 */
export function DetalhesOpcao({ prato, opcao }: { prato: PratoView; opcao: OpcaoPrato }) {
  const vazio =
    prato.sobre.length === 0 &&
    opcao.sobre.length === 0 &&
    !opcao.ingredientes &&
    opcao.selos.length === 0 &&
    !opcao.gramatura;
  if (vazio) return <p>Descrição do prato em breve.</p>;
  return (
    <div className="space-y-3">
      <BlocosSobre blocos={prato.sobre} />
      <BlocosSobre blocos={opcao.sobre} />
      {(opcao.ingredientes || opcao.selos.length > 0) && (
        <div>
          <p className={rotuloCls}>Ingredientes</p>
          {opcao.ingredientes && <p>{opcao.ingredientes}</p>}
          <SelosOpcao opcao={opcao} />
        </div>
      )}
      {opcao.gramatura ? (
        <div>
          <p className={rotuloCls}>Gramatura</p>
          <p className="font-semibold text-foreground">{opcao.gramatura} g por prato</p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Card de amostra (sem compra) de uma opção: foto e "Sobre o prato" que abre
 * e fecha. Fica ao lado do card de compra.
 */
export function CardOpcaoAmostra({ prato, opcao }: { prato: PratoView; opcao: OpcaoPrato }) {
  const [aberto, setAberto] = useState(false);
  const idPainel = `sobre-${opcao.produtoId}`;
  const titulo = tituloOpcao(prato, opcao);
  return (
    <article className="mx-auto w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-card shadow-[0_16px_36px_-22px_rgba(11,74,61,0.3)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(11,74,61,0.38)]">
      <FotoPrato src={opcao.imagem_url} alt={titulo} />
      <div className="p-4">
        <h3 className="font-display text-base font-bold leading-snug text-foreground">{titulo}</h3>
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          aria-controls={idPainel}
          className="mt-3 flex w-full items-center justify-between rounded-xl bg-muted px-3 py-2 text-sm font-semibold text-primary transition hover:bg-secondary"
        >
          Sobre o prato
          <ChevronDown
            className={`h-5 w-5 transition-transform duration-300 ${aberto ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
        {/* Altura animada: grid 0fr -> 1fr abre e fecha sem medir o conteúdo. */}
        <div
          id={idPainel}
          className={`grid transition-[grid-template-rows] duration-300 ease-out ${aberto ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        >
          <div className="overflow-hidden">
            <div className="px-1 pt-3 text-sm text-muted-foreground">
              <DetalhesOpcao prato={prato} opcao={opcao} />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Card de compra (escolha de opção, quantidade e "outra opção")
// ---------------------------------------------------------------------------

type Etapa =
  | { tipo: "inicio" }
  | { tipo: "opcao" }
  | { tipo: "quantidade"; produtoId: string }
  | { tipo: "outro" };

const estiloJanela =
  "w-full rounded-2xl border-2 border-primary bg-muted px-4 py-3 text-left font-display text-lg leading-snug text-primary transition hover:-translate-y-0.5 hover:bg-secondary hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50";
const estiloBotaoPrincipal =
  "w-full rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground shadow transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
const estiloBotaoSecundario =
  "w-full rounded-full border-2 border-primary px-5 py-2.5 font-semibold text-primary transition hover:bg-primary/10 active:scale-[0.98]";
const estiloLink = "w-full text-center text-xs text-muted-foreground underline";

const minusculaInicial = (s: string) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`;

/**
 * Card de compra de um prato. Etapas: Encomendar -> escolher a opção (pulada
 * em prato fixo) -> quantidade -> oferecer as outras opções -> finalizar.
 *
 * - `modo="direto"` (pré-lançamento): "Finalizar" leva ao checkout com
 *   exatamente o que foi escolhido.
 * - `modo="loja"` (cardápio): também dá para "Adicionar e continuar", que
 *   soma ao carrinho e deixa escolher outros pratos.
 */
export function CompraPrato({
  prato,
  carregando = false,
  modo = "loja",
  flutuar = false,
  tituloComoH1 = false,
}: {
  prato: PratoView;
  carregando?: boolean;
  modo?: "direto" | "loja";
  flutuar?: boolean;
  tituloComoH1?: boolean;
}) {
  const navigate = useNavigate();
  const variacoes = temVariacoes(prato);
  const rotulo = rotuloEscolha(prato);
  const [etapa, setEtapa] = useState<Etapa>({ tipo: "inicio" });
  // Quantidade escolhida por opção (produto).
  const [escolhas, setEscolhas] = useState<Record<string, number>>({});
  const [qtd, setQtd] = useState(1);
  // Última opção escolhida (a foto continua nela) e opção sob o mouse/foco.
  const [ultima, setUltima] = useState<string | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);

  const opcoes = prato.opcoes.map((o, i) => ({ ...o, numero: i + 1 }));
  const fotoBase = fotoPrato(prato);
  const fotos = [
    { chave: "base", src: fotoBase, alt: prato.nome },
    ...opcoes
      .filter((o) => o.imagem_url && o.imagem_url !== fotoBase)
      .map((o) => ({ chave: o.produtoId, src: o.imagem_url, alt: tituloOpcao(prato, o) })),
  ];
  const escolhaAtiva =
    (etapa.tipo === "opcao" || etapa.tipo === "outro" ? previa : null) ??
    (etapa.tipo === "quantidade" ? etapa.produtoId : etapa.tipo === "outro" ? ultima : null);
  const fotoAtiva = fotos.some((f) => f.chave === escolhaAtiva) ? escolhaAtiva! : "base";
  const opcaoAtiva = opcoes.find((o) => o.produtoId === escolhaAtiva);
  // Preço ao lado do nome: o da opção em destaque; antes de escolher, o menor
  // ("a partir de" se as opções tiverem preços diferentes).
  const faixa = faixaPreco(prato);
  const precoExibido = opcaoAtiva
    ? formatBRL(opcaoAtiva.preco)
    : `${faixa.varia ? "a partir de " : ""}${formatBRL(faixa.min)}`;

  // Fotos já carregadas (até carregar, ou se faltar, fica o espaço reservado).
  const [carregadas, setCarregadas] = useState<Set<string>>(new Set());
  const marcarCarregada = (chave: string) =>
    setCarregadas((s) => (s.has(chave) ? s : new Set(s).add(chave)));
  const fotosRef = useRef<Record<string, HTMLImageElement | null>>({});
  useEffect(() => {
    for (const [chave, img] of Object.entries(fotosRef.current)) {
      if (img?.complete && img.naturalWidth > 0) marcarCarregada(chave);
    }
  }, []);

  const podeEncomendar = !carregando && opcoes.some(disponivel);
  const escolhidos = opcoes.filter((o) => escolhas[o.produtoId]);
  const restantes = opcoes.filter((o) => !escolhas[o.produtoId] && disponivel(o));
  const totalEscolhido = escolhidos.reduce((acc, o) => acc + escolhas[o.produtoId] * o.preco, 0);

  function escolherOpcao(produtoId: string) {
    setUltima(produtoId);
    setPrevia(null);
    setQtd(1);
    setEtapa({ tipo: "quantidade", produtoId });
  }

  function comecar() {
    if (variacoes) setEtapa({ tipo: "opcao" });
    else escolherOpcao(opcoes[0]!.produtoId);
  }

  function confirmarQuantidade(produtoId: string) {
    setEscolhas((e) => ({ ...e, [produtoId]: qtd }));
    setEtapa({ tipo: "outro" });
  }

  function recomecar() {
    setUltima(null);
    setPrevia(null);
    setEscolhas({});
    setEtapa({ tipo: "inicio" });
  }

  function colocarNoCarrinho(substituir: boolean) {
    const cart = useCart.getState();
    for (const o of escolhidos) {
      const q = escolhas[o.produtoId];
      const item = {
        id: o.produtoId,
        nome: o.nomeProduto,
        preco: o.preco,
        imagem_url: o.imagem_url,
        gramatura_g: o.gramatura,
      };
      if (substituir && cart.itens.some((i) => i.id === o.produtoId)) {
        cart.setQuantidade(o.produtoId, q);
      } else {
        cart.adicionar(item, q);
      }
    }
  }

  function finalizar() {
    colocarNoCarrinho(modo === "direto");
    useCart.setState({ aberto: false });
    navigate({ to: "/checkout" });
  }

  function adicionarEContinuar() {
    colocarNoCarrinho(false);
    useCart.setState({ aberto: false });
    const n = escolhidos.reduce((a, o) => a + escolhas[o.produtoId], 0);
    toast.success(`${n} ${n === 1 ? "prato adicionado" : "pratos adicionados"} ao carrinho.`);
    recomecar();
  }

  const resumo = escolhidos.length > 0 && (
    <ul className="space-y-1 rounded-xl bg-muted/60 px-3 py-2 text-sm">
      {escolhidos.map((o) => (
        <li key={o.produtoId} className="flex justify-between gap-2">
          <span className="text-muted-foreground">
            {escolhas[o.produtoId]}× {o.variacao ?? prato.nome}
          </span>
          <span className="shrink-0 font-medium">{formatBRL(escolhas[o.produtoId] * o.preco)}</span>
        </li>
      ))}
    </ul>
  );

  const botaoOpcao = (o: (typeof opcoes)[number], rotuloBotao: ReactNode, i = 0) => (
    <button
      key={o.produtoId}
      type="button"
      disabled={!disponivel(o)}
      onClick={() => escolherOpcao(o.produtoId)}
      onMouseEnter={() => setPrevia(o.produtoId)}
      onMouseLeave={() => setPrevia(null)}
      onFocus={() => setPrevia(o.produtoId)}
      onBlur={() => setPrevia(null)}
      style={{ "--d": `${80 + i * 90}ms` } as CSSProperties}
      className={`anim-etapa ${estiloJanela}`}
    >
      {rotuloBotao}
      {!disponivel(o) && (
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          Indisponível no momento
        </span>
      )}
    </button>
  );

  function conteudoEtapa() {
    if (etapa.tipo === "inicio") {
      return (
        <>
          <button
            type="button"
            disabled={!podeEncomendar}
            onClick={comecar}
            className={estiloBotaoPrincipal}
          >
            {carregando ? "Carregando..." : "Encomendar"}
          </button>
          {!carregando && !podeEncomendar && (
            <p className="text-center text-xs text-muted-foreground">Encomendas abrem em breve.</p>
          )}
        </>
      );
    }

    if (etapa.tipo === "opcao") {
      return (
        <div className="space-y-3">
          <p className="text-center font-display font-bold text-primary">Escolha o {rotulo}</p>
          {opcoes.map((o, i) => botaoOpcao(o, `${o.numero}. ${o.variacao ?? prato.nome}`, i))}
          <button type="button" onClick={recomecar} className={estiloLink}>
            Voltar
          </button>
        </div>
      );
    }

    if (etapa.tipo === "quantidade") {
      const o = opcoes.find((x) => x.produtoId === etapa.produtoId);
      const max = Math.max(1, o?.estoque ?? 1);
      const precoUn = o?.preco ?? 0;
      return (
        <div className="space-y-4">
          {variacoes && (
            <div className={`${estiloJanela} pointer-events-none text-center`}>
              {o?.numero}. {o?.variacao}
            </div>
          )}
          <p className="text-center font-display font-bold text-primary">Quantas unidades?</p>
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              aria-label="Diminuir quantidade"
              disabled={qtd <= 1}
              onClick={() => setQtd((q) => Math.max(1, q - 1))}
              className="rounded-full border-2 border-primary p-2 text-primary transition hover:bg-primary/10 disabled:opacity-40"
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="w-10 text-center font-display text-3xl font-bold" aria-live="polite">
              <span key={qtd} className="anim-pop">
                {qtd}
              </span>
            </span>
            <button
              type="button"
              aria-label="Aumentar quantidade"
              disabled={qtd >= max}
              onClick={() => setQtd((q) => Math.min(max, q + 1))}
              className="rounded-full border-2 border-primary p-2 text-primary transition hover:bg-primary/10 disabled:opacity-40"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <p className="text-center text-sm text-muted-foreground">
            {qtd} × {formatBRL(precoUn)} ={" "}
            <span className="font-semibold text-foreground">{formatBRL(qtd * precoUn)}</span>
          </p>
          <button
            type="button"
            onClick={() => confirmarQuantidade(etapa.produtoId)}
            className={estiloBotaoPrincipal}
          >
            Confirmar quantidade
          </button>
          <button
            type="button"
            onClick={() => (variacoes ? setEtapa({ tipo: "opcao" }) : recomecar())}
            className={estiloLink}
          >
            Voltar
          </button>
        </div>
      );
    }

    // etapa "outro": oferece as opções que faltam e permite finalizar.
    return (
      <div className="space-y-3">
        {resumo}
        {variacoes && restantes.length > 0 && (
          <>
            <div className="text-center">
              <p className="font-display font-bold text-primary">Quer pedir também outra opção?</p>
              <p className="text-xs text-muted-foreground">
                Mais {minusculaInicial(prato.nome)}, com outro {rotulo}.
              </p>
            </div>
            {restantes.map((o, i) => botaoOpcao(o, `${o.numero}. ${tituloOpcao(prato, o)}`, i))}
          </>
        )}
        <button type="button" onClick={finalizar} className={estiloBotaoPrincipal}>
          Finalizar pedido · {formatBRL(totalEscolhido)}
        </button>
        {modo === "loja" && (
          <button type="button" onClick={adicionarEContinuar} className={estiloBotaoSecundario}>
            Adicionar e continuar escolhendo
          </button>
        )}
        <button type="button" onClick={recomecar} className={estiloLink}>
          Recomeçar
        </button>
      </div>
    );
  }

  const Titulo = tituloComoH1 ? "h1" : "h2";
  return (
    <div className="mx-auto w-full max-w-lg">
      <article
        // Flutua só enquanto ninguém está encomendando: durante as escolhas o
        // card fica parado para facilitar o toque no celular.
        className={`${flutuar && etapa.tipo === "inicio" ? "anim-flutuar" : ""} overflow-hidden rounded-3xl border border-border bg-card shadow-[0_24px_48px_-24px_rgba(11,74,61,0.3)] transition-shadow duration-300 hover:shadow-[0_28px_56px_-24px_rgba(11,74,61,0.4)]`}
      >
        <div className="relative aspect-[16/10] bg-muted">
          {(!fotos.find((f) => f.chave === fotoAtiva)?.src || !carregadas.has(fotoAtiva)) && (
            <EspacoFoto animado={!!fotos.find((f) => f.chave === fotoAtiva)?.src} />
          )}
          {fotos.map((f) => {
            if (!f.src) return null;
            const ativa = f.chave === fotoAtiva && carregadas.has(f.chave);
            return (
              <img
                key={f.chave}
                ref={(el) => {
                  fotosRef.current[f.chave] = el;
                }}
                src={f.src}
                alt={ativa ? f.alt : ""}
                aria-hidden={!ativa}
                decoding="async"
                onLoad={() => marcarCarregada(f.chave)}
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${ativa ? "opacity-100" : "opacity-0"}`}
              />
            );
          })}
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <Titulo className="font-display text-xl font-bold">{prato.nome}</Titulo>
            <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-sm font-semibold text-primary">
              {precoExibido}
            </span>
          </div>
          <div
            key={etapa.tipo === "quantidade" ? `q-${etapa.produtoId}` : etapa.tipo}
            className="anim-etapa"
          >
            {conteudoEtapa()}
          </div>
        </div>
      </article>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cardápio (cards + filtros)
// ---------------------------------------------------------------------------

export function PrecoPrato({ prato, className = "" }: { prato: PratoView; className?: string }) {
  const { min, varia } = faixaPreco(prato);
  return (
    <span className={`font-display font-bold text-primary ${className}`}>
      {varia && <span className="mr-1 text-xs font-medium text-muted-foreground">a partir de</span>}
      {formatBRL(min)}
    </span>
  );
}

/** Card de um prato no cardápio: leva à página do prato. */
export function CardPrato({ prato }: { prato: PratoView }) {
  const esgotado = !prato.opcoes.some(disponivel);
  const gramatura = faixaGramaturaPrato(prato);
  const variacoes = temVariacoes(prato);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-[0_16px_36px_-22px_rgba(11,74,61,0.3)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(11,74,61,0.38)]">
      <Link to="/prato/$slug" params={{ slug: prato.slug }} className="block" tabIndex={-1}>
        <div className="relative">
          <FotoPrato src={fotoPrato(prato)} alt={prato.nome} />
          {esgotado && (
            <span className="absolute right-3 top-3 rounded-full bg-foreground/85 px-2.5 py-1 text-[11px] font-semibold text-white shadow">
              Esgotado
            </span>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold leading-snug text-foreground">
            <Link
              to="/prato/$slug"
              params={{ slug: prato.slug }}
              className="hover:underline focus-visible:underline"
            >
              {prato.nome}
            </Link>
          </h3>
          {gramatura && (
            <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-primary">
              {gramatura}
            </span>
          )}
        </div>
        {prato.resumo && <p className="text-sm text-muted-foreground">{prato.resumo}</p>}
        {variacoes && (
          <p className="text-xs font-semibold text-primary">
            {prato.opcoes.length} {prato.opcoes.length === 1 ? "opção" : "opções"} de{" "}
            {rotuloEscolha(prato)}
          </p>
        )}
        <SelosMini selos={selosComuns(prato)} />
        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <PrecoPrato prato={prato} className="text-lg" />
          <Link
            to="/prato/$slug"
            params={{ slug: prato.slug }}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {esgotado ? "Ver prato" : variacoes ? `Escolher ${rotuloEscolha(prato)}` : "Encomendar"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

/** Cardápio completo com filtro por categoria. */
export function GradeCardapio({
  pratos,
  carregando = false,
}: {
  pratos: PratoView[];
  carregando?: boolean;
}) {
  const categorias = categoriasDe(pratos);
  const [cat, setCat] = useState<string | null>(null);
  const filtrados = cat ? pratos.filter((p) => p.categoria === cat) : pratos;
  const chip = (ativo: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-medium transition ${
      ativo
        ? "bg-primary text-primary-foreground"
        : "bg-card text-primary ring-1 ring-border hover:bg-secondary"
    }`;

  if (carregando) {
    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="aspect-[4/5] animate-pulse rounded-3xl bg-card" />
        ))}
      </div>
    );
  }
  if (pratos.length === 0) {
    return (
      <p className="rounded-3xl bg-card px-6 py-12 text-center text-muted-foreground">
        Cardápio em breve.
      </p>
    );
  }
  return (
    <>
      {categorias.length > 1 && (
        <div
          className="mb-6 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Categorias"
        >
          <button type="button" onClick={() => setCat(null)} className={chip(cat === null)}>
            Todos
          </button>
          {categorias.map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} className={chip(cat === c)}>
              {c}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtrados.map((p) => (
          <CardPrato key={p.id} prato={p} />
        ))}
      </div>
    </>
  );
}
