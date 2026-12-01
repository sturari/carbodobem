import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ImageIcon, PlayCircle } from "lucide-react";
import { useCart } from "@/lib/cart-store";
import { formatBRL } from "@/lib/format";
import { MOLHOS, PRATO_DESTAQUE, VIDEO_PRIMEIRA_VEZ } from "@/lib/pre-lancamento";

type ProdutoDb = {
  id: string;
  nome: string;
  preco: number | string;
  estoque: number;
  imagem_url: string | null;
  gramatura_g: number | null;
};

/** Vídeo "1ª vez" exibido no canto superior direito da home. */
export function VideoPrimeiraVez() {
  return (
    <div className="mx-auto w-full max-w-[240px] md:mx-0">
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-primary">
        <PlayCircle className="h-4 w-4" />
        Primeira vez? Assista ao tutorial
      </p>
      <video
        src={VIDEO_PRIMEIRA_VEZ.src}
        poster={VIDEO_PRIMEIRA_VEZ.poster}
        controls
        playsInline
        preload="none"
        className="aspect-[9/16] w-full rounded-2xl border border-border/70 bg-muted object-cover shadow-lg"
      >
        Seu navegador não reproduz vídeos.
      </video>
    </div>
  );
}

/**
 * Janela flutuante com o prato único do pré-lançamento. "Encomendar" abre as
 * opções de molho; escolher um molho coloca o item no carrinho e vai direto
 * para a finalização.
 */
export function PratoDestaque({
  produtos,
  carregando,
}: {
  produtos: ProdutoDb[];
  carregando: boolean;
}) {
  const navigate = useNavigate();
  const adicionar = useCart((s) => s.adicionar);
  const [escolhendo, setEscolhendo] = useState(false);
  // A foto só aparece depois de carregar; até lá (ou se o arquivo ainda não
  // existir) fica o espaço reservado "Foto em breve".
  const [fotoOk, setFotoOk] = useState(false);
  const fotoRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // Imagem que terminou de carregar antes da página ficar interativa.
    const img = fotoRef.current;
    if (img?.complete && img.naturalWidth > 0) setFotoOk(true);
  }, []);

  const opcoes = MOLHOS.map((m) => ({
    ...m,
    produto: produtos.find((p) => p.id === m.produtoId),
  }));
  const disponiveis = opcoes.filter((o) => o.produto && o.produto.estoque > 0);
  const preco = Number(
    opcoes.find((o) => o.produto)?.produto?.preco ?? PRATO_DESTAQUE.precoExibido,
  );
  const podeEncomendar = !carregando && disponiveis.length > 0;

  function encomendar(produto: ProdutoDb) {
    adicionar({
      id: produto.id,
      nome: produto.nome,
      preco: Number(produto.preco),
      imagem_url: produto.imagem_url,
      gramatura_g: produto.gramatura_g,
    });
    useCart.setState({ aberto: false });
    navigate({ to: "/checkout" });
  }

  return (
    <div className="mx-auto w-full max-w-sm">
      <article className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-xl">
        <div className="relative aspect-[4/3] bg-muted">
          {!fotoOk && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageIcon className="h-8 w-8" />
              <span className="text-sm">Foto em breve</span>
            </div>
          )}
          <img
            ref={fotoRef}
            src={PRATO_DESTAQUE.imagem}
            alt={fotoOk ? PRATO_DESTAQUE.nome : ""}
            onLoad={() => setFotoOk(true)}
            onError={() => setFotoOk(false)}
            className={`h-full w-full object-cover ${fotoOk ? "" : "invisible"}`}
          />
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-xl font-bold">{PRATO_DESTAQUE.nome}</h2>
            <span className="font-display text-2xl font-bold text-warm">{formatBRL(preco)}</span>
          </div>

          {!escolhendo ? (
            <>
              <button
                type="button"
                disabled={!podeEncomendar}
                onClick={() => setEscolhendo(true)}
                className="w-full rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground shadow transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {carregando ? "Carregando..." : "Encomendar"}
              </button>
              {!carregando && !podeEncomendar && (
                <p className="text-center text-xs text-muted-foreground">
                  Encomendas abrem em breve.
                </p>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-center font-display font-bold text-primary">Escolha o molho</p>
              {opcoes.map((o, i) => {
                const indisponivel = !o.produto || o.produto.estoque <= 0;
                return (
                  <button
                    key={o.produtoId}
                    type="button"
                    disabled={indisponivel}
                    onClick={() => o.produto && encomendar(o.produto)}
                    className="w-full rounded-2xl border-2 border-primary bg-[oklch(0.97_0.015_95)] px-4 py-3 text-left font-display text-lg leading-snug text-primary shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card"
                  >
                    {i + 1}. {o.nome}
                    {indisponivel && (
                      <span className="mt-1 block text-xs font-normal text-muted-foreground">
                        Indisponível no momento
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setEscolhendo(false)}
                className="w-full text-center text-xs text-muted-foreground underline"
              >
                Voltar
              </button>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
