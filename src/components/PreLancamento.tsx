import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, ImageIcon, Minus, PlayCircle, Plus, VolumeX } from "lucide-react";
import { useCart } from "@/lib/cart-store";
import { SELOS } from "@/lib/selos";
import { IconeMarca } from "@/components/IconeMarca";
import { formatBRL } from "@/lib/format";
import { MOLHOS, PRATO_DESTAQUE, VIDEO_PRIMEIRA_VEZ, type Molho } from "@/lib/pre-lancamento";

type ProdutoDb = {
  id: string;
  nome: string;
  preco: number | string;
  estoque: number;
  imagem_url: string | null;
  gramatura_g: number | null;
};

/**
 * Vídeo "1ª vez" no canto superior direito da home. Começa sozinho e sem som
 * quando aparece na tela (navegadores só permitem autoplay mudo), pausa se o
 * cliente rolar para longe, e tem um botão para ativar o som. Quem pede
 * "menos movimento" no sistema não recebe o autoplay.
 */
export function VideoPrimeiraVez() {
  const ref = useRef<HTMLVideoElement>(null);
  const [mudo, setMudo] = useState(true);
  const [tocando, setTocando] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    v.muted = true; // precisa ser a propriedade para o autoplay ser aceito
    if (typeof IntersectionObserver === "undefined") {
      void v.play().catch(() => {});
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) void v.play().catch(() => {});
        else if (!v.paused) v.pause();
      },
      { threshold: 0.4 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);

  function ativarSom() {
    const v = ref.current;
    if (!v) return;
    v.muted = false;
    setMudo(false);
    if (v.ended) v.currentTime = 0;
    if (v.paused) void v.play().catch(() => {});
  }

  return (
    <div
      style={{ "--d": "350ms" } as CSSProperties}
      className="anim-entrada mx-auto w-full max-w-[280px] md:mx-0 md:max-w-[300px]"
    >
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-primary">
        <PlayCircle className="h-4 w-4" />
        Primeira vez? Assista ao tutorial
      </p>
      <div className="relative">
        <video
          ref={ref}
          src={VIDEO_PRIMEIRA_VEZ.src}
          poster={VIDEO_PRIMEIRA_VEZ.poster}
          controls
          playsInline
          muted
          preload="metadata"
          onPlay={() => setTocando(true)}
          onPause={() => setTocando(false)}
          onVolumeChange={(e) => setMudo(e.currentTarget.muted)}
          className="aspect-[9/16] w-full rounded-2xl border border-border bg-muted object-cover shadow-[0_20px_40px_-20px_rgba(11,74,61,0.35)] transition duration-300 hover:-translate-y-1"
        >
          Seu navegador não reproduz vídeos.
        </video>
        {mudo && tocando && (
          <button
            type="button"
            onClick={ativarSom}
            className="anim-etapa absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/75"
          >
            <VolumeX className="h-4 w-4" />
            Ativar som
          </button>
        )}
      </div>
    </div>
  );
}

type Etapa =
  | { tipo: "inicio" }
  | { tipo: "molho" }
  | { tipo: "quantidade"; produtoId: string }
  | { tipo: "outro" };

const estiloJanela =
  "w-full rounded-2xl border-2 border-primary bg-muted px-4 py-3 text-left font-display text-lg leading-snug text-primary transition hover:-translate-y-0.5 hover:bg-secondary hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50";
const estiloBotaoPrincipal =
  "w-full rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground shadow transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
const estiloLink = "w-full text-center text-xs text-muted-foreground underline";

/**
 * Janela flutuante com o prato único do pré-lançamento. Etapas:
 * Encomendar -> escolher o molho -> quantidade -> oferecer o outro molho
 * (repete molho/quantidade) -> finalizar. Só ao finalizar os itens vão para
 * o carrinho e o cliente segue para a finalização do pedido.
 */
export function PratoDestaque({
  produtos,
  carregando,
}: {
  produtos: ProdutoDb[];
  carregando: boolean;
}) {
  const navigate = useNavigate();
  const [etapa, setEtapa] = useState<Etapa>({ tipo: "inicio" });
  // Quantidade escolhida por produto (um produto por molho).
  const [escolhas, setEscolhas] = useState<Record<string, number>>({});
  const [qtd, setQtd] = useState(1);
  // Último molho escolhido (a foto continua nele depois de confirmar) e
  // molho sob o mouse/foco (prévia da foto antes de clicar).
  const [ultimoMolho, setUltimoMolho] = useState<string | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);

  // Fotos: nhoque puro + uma por molho, empilhadas para trocar com fade.
  const fotos = [
    { chave: "base", src: PRATO_DESTAQUE.imagem, alt: PRATO_DESTAQUE.nome },
    ...MOLHOS.map((m) => ({
      chave: m.produtoId,
      src: m.imagem,
      alt: `${PRATO_DESTAQUE.nome} com ${m.nome.charAt(0).toLowerCase()}${m.nome.slice(1)}`,
    })),
  ];
  const fotoAtiva =
    (etapa.tipo === "molho" || etapa.tipo === "outro" ? previa : null) ??
    (etapa.tipo === "quantidade" ? etapa.produtoId : etapa.tipo === "outro" ? ultimoMolho : null) ??
    "base";
  const molhoAtivo = MOLHOS.find((m) => m.produtoId === fotoAtiva);
  // Fotos já carregadas (até carregar, ou se o arquivo faltar, fica o espaço reservado).
  const [carregadas, setCarregadas] = useState<Set<string>>(new Set());
  const marcarCarregada = (chave: string) =>
    setCarregadas((s) => (s.has(chave) ? s : new Set(s).add(chave)));
  const fotosRef = useRef<Record<string, HTMLImageElement | null>>({});
  useEffect(() => {
    // Imagens que terminaram de carregar antes da página ficar interativa.
    for (const [chave, img] of Object.entries(fotosRef.current)) {
      if (img?.complete && img.naturalWidth > 0) marcarCarregada(chave);
    }
  }, []);

  const opcoes = MOLHOS.map((m, i) => ({
    ...m,
    numero: i + 1,
    produto: produtos.find((p) => p.id === m.produtoId),
  }));
  const disponivel = (o: (typeof opcoes)[number]) => !!o.produto && o.produto.estoque > 0;
  const preco = Number(
    opcoes.find((o) => o.produto)?.produto?.preco ?? PRATO_DESTAQUE.precoExibido,
  );
  const podeEncomendar = !carregando && opcoes.some(disponivel);
  // Preço ao lado do nome: o do molho em destaque; antes de escolher, o menor
  // ("a partir de" se os molhos tiverem preços diferentes).
  const precos = opcoes.filter((o) => o.produto).map((o) => Number(o.produto!.preco));
  const precoAtivo = opcoes.find((o) => o.produtoId === molhoAtivo?.produtoId)?.produto;
  const precoMin = precos.length ? Math.min(...precos) : preco;
  const precoExibido = precoAtivo
    ? formatBRL(Number(precoAtivo.preco))
    : `${precos.some((p) => p !== precoMin) ? "a partir de " : ""}${formatBRL(precoMin)}`;
  const escolhidos = opcoes.filter((o) => escolhas[o.produtoId]);
  const restantes = opcoes.filter((o) => !escolhas[o.produtoId] && disponivel(o));
  const totalEscolhido = escolhidos.reduce(
    (acc, o) => acc + escolhas[o.produtoId] * Number(o.produto?.preco ?? preco),
    0,
  );

  function escolherMolho(produtoId: string) {
    setUltimoMolho(produtoId);
    setPrevia(null);
    setQtd(1);
    setEtapa({ tipo: "quantidade", produtoId });
  }

  function confirmarQuantidade(produtoId: string) {
    setEscolhas((e) => ({ ...e, [produtoId]: qtd }));
    setEtapa({ tipo: "outro" });
  }

  function recomecar() {
    setUltimoMolho(null);
    setPrevia(null);
    setEscolhas({});
    setEtapa({ tipo: "inicio" });
  }

  function finalizar() {
    const cart = useCart.getState();
    for (const o of escolhidos) {
      if (!o.produto) continue;
      const q = escolhas[o.produtoId];
      if (cart.itens.some((i) => i.id === o.produtoId)) {
        cart.setQuantidade(o.produtoId, q);
      } else {
        cart.adicionar(
          {
            id: o.produto.id,
            nome: o.produto.nome,
            preco: Number(o.produto.preco),
            imagem_url: o.produto.imagem_url,
            gramatura_g: o.produto.gramatura_g,
          },
          q,
        );
      }
    }
    useCart.setState({ aberto: false });
    navigate({ to: "/checkout" });
  }

  const resumo = escolhidos.length > 0 && (
    <ul className="space-y-1 rounded-xl bg-muted/60 px-3 py-2 text-sm">
      {escolhidos.map((o) => (
        <li key={o.produtoId} className="flex justify-between gap-2">
          <span className="text-muted-foreground">
            {escolhas[o.produtoId]}× {o.nome}
          </span>
          <span className="shrink-0 font-medium">
            {formatBRL(escolhas[o.produtoId] * Number(o.produto?.preco ?? preco))}
          </span>
        </li>
      ))}
    </ul>
  );

  function conteudoEtapa() {
    if (etapa.tipo === "inicio") {
      return (
        <>
          <button
            type="button"
            disabled={!podeEncomendar}
            onClick={() => setEtapa({ tipo: "molho" })}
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

    if (etapa.tipo === "molho") {
      return (
        <div className="space-y-3">
          <p className="text-center font-display font-bold text-primary">Escolha o molho</p>
          {opcoes.map((o, i) => (
            <button
              key={o.produtoId}
              type="button"
              disabled={!disponivel(o)}
              onClick={() => escolherMolho(o.produtoId)}
              onMouseEnter={() => setPrevia(o.produtoId)}
              onMouseLeave={() => setPrevia(null)}
              onFocus={() => setPrevia(o.produtoId)}
              onBlur={() => setPrevia(null)}
              style={{ "--d": `${80 + i * 90}ms` } as CSSProperties}
              className={`anim-etapa ${estiloJanela}`}
            >
              {o.numero}. {o.nome}
              {!disponivel(o) && (
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  Indisponível no momento
                </span>
              )}
            </button>
          ))}
          <button type="button" onClick={recomecar} className={estiloLink}>
            Voltar
          </button>
        </div>
      );
    }

    if (etapa.tipo === "quantidade") {
      const o = opcoes.find((x) => x.produtoId === etapa.produtoId);
      const max = Math.max(1, o?.produto?.estoque ?? 1);
      const precoUn = Number(o?.produto?.preco ?? preco);
      return (
        <div className="space-y-4">
          <div className={`${estiloJanela} pointer-events-none text-center`}>
            {o?.numero}. {o?.nome}
          </div>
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
          <button type="button" onClick={() => setEtapa({ tipo: "molho" })} className={estiloLink}>
            Voltar
          </button>
        </div>
      );
    }

    // etapa "outro": oferece o molho que falta e permite finalizar.
    return (
      <div className="space-y-3">
        {resumo}
        {restantes.length > 0 && (
          <>
            <div className="text-center">
              <p className="font-display font-bold text-primary">Quer pedir também outra opção?</p>
              <p className="text-xs text-muted-foreground">
                Mais um gnocchi artesanal, com o outro molho.
              </p>
            </div>
            {restantes.map((o) => (
              <button
                key={o.produtoId}
                type="button"
                onClick={() => escolherMolho(o.produtoId)}
                onMouseEnter={() => setPrevia(o.produtoId)}
                onMouseLeave={() => setPrevia(null)}
                onFocus={() => setPrevia(o.produtoId)}
                onBlur={() => setPrevia(null)}
                className={estiloJanela}
              >
                {o.numero}. Gnocchi com {o.nome.charAt(0).toLowerCase()}
                {o.nome.slice(1)}
              </button>
            ))}
          </>
        )}
        <button type="button" onClick={finalizar} className={estiloBotaoPrincipal}>
          Finalizar pedido · {formatBRL(totalEscolhido)}
        </button>
        <button type="button" onClick={recomecar} className={estiloLink}>
          Recomeçar
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg">
      <article
        // Flutua só enquanto ninguém está encomendando: durante as escolhas o
        // card fica parado para facilitar o toque no celular.
        className={`${etapa.tipo === "inicio" ? "anim-flutuar" : ""} overflow-hidden rounded-3xl border border-border bg-card shadow-[0_24px_48px_-24px_rgba(11,74,61,0.3)] transition-shadow duration-300 hover:shadow-[0_28px_56px_-24px_rgba(11,74,61,0.4)]`}
      >
        <div className="relative aspect-[16/10] bg-muted">
          {!carregadas.has(fotoAtiva) && (
            <div className="anim-brilho absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageIcon className="h-8 w-8" />
              <span className="text-sm">Foto em breve</span>
            </div>
          )}
          {fotos.map((f) => {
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
            <h2 className="font-display text-xl font-bold">{PRATO_DESTAQUE.nome}</h2>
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

/**
 * Card de amostra (sem compra) com a foto do prato pronto e um botão que abre
 * o texto "Sobre o prato". Fica ao lado do card de compra.
 */
export function CardAmostra({ molho }: { molho: Molho }) {
  const [aberto, setAberto] = useState(false);
  const idPainel = `sobre-${molho.produtoId}`;
  const titulo = `${PRATO_DESTAQUE.nome} com ${molho.nome.charAt(0).toLowerCase()}${molho.nome.slice(1)}`;

  return (
    <article className="mx-auto w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-card shadow-[0_16px_36px_-22px_rgba(11,74,61,0.3)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(11,74,61,0.38)]">
      <div className="aspect-[4/3] bg-muted">
        <img
          src={molho.imagem}
          alt={titulo}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </div>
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
              {molho.sobre.length > 0 ? (
                <div className="space-y-3">
                  {molho.sobre.map((b) => (
                    <div key={b.rotulo}>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        {b.rotulo}
                      </p>
                      {b.destaque && <p className="font-semibold text-foreground">{b.destaque}</p>}
                      <p>{b.texto}</p>
                    </div>
                  ))}
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                      Ingredientes
                    </p>
                    <p>{molho.ingredientes}</p>
                    <SelosPrato molho={molho} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                      Gramatura
                    </p>
                    <p className="font-semibold text-foreground">{molho.gramatura} g por prato</p>
                  </div>
                </div>
              ) : (
                <p>Descrição do prato em breve.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Selos da receita (ícone + texto), em duas colunas, logo abaixo dos ingredientes. */
function SelosPrato({ molho }: { molho: Molho }) {
  if (molho.selos.length === 0) return null;
  return (
    <>
      <ul className="mt-3 grid grid-cols-2 gap-x-2 gap-y-4">
        {molho.selos.map((id) => {
          const asterisco = id === "sem-oleos-vegetais" && molho.notaOleos ? "*" : "";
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
      {molho.notaOleos && molho.selos.includes("sem-oleos-vegetais") && (
        <p className="mt-2 text-[11px] text-muted-foreground">{molho.notaOleos}</p>
      )}
    </>
  );
}
