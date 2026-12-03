import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { Header } from "@/components/Header";
import { CarrinhoDrawer } from "@/components/CarrinhoDrawer";
import { ComoChegar, ConsultaCep } from "@/components/CepEComoChegar";
import {
  BlocosSobre,
  CompraPrato,
  DetalhesOpcao,
  FotoPrato,
  PrecoPrato,
  SelosOpcao,
} from "@/components/Cardapio";
import { FaixaBeneficios, PreparoEDiferenciais } from "@/components/SecoesHome";
import { Revelar } from "@/components/Animacoes";
import { buscarPrato } from "@/lib/cardapio.functions";
import {
  faixaGramaturaPrato,
  fotoPrato,
  selosComuns,
  temVariacoes,
  tituloOpcao,
  type PratoView,
} from "@/lib/cardapio";

const SITE = "https://www.carbodobem.com.br";
const absoluta = (url: string | null) =>
  !url ? `${SITE}/og-carbo-do-bem.jpg` : url.startsWith("http") ? url : `${SITE}${url}`;

/**
 * Página de cada prato: /prato/<slug>. Carregada no servidor, para que o link
 * compartilhado (WhatsApp, Instagram) e o Google mostrem nome, foto e resumo.
 */
export const Route = createFileRoute("/prato/$slug")({
  loader: async ({ params }) => {
    const { prato } = await buscarPrato({ data: { slug: params.slug } });
    if (!prato) throw notFound();
    return { prato };
  },
  head: ({ loaderData }) => {
    const prato = loaderData?.prato;
    if (!prato) return { meta: [{ title: "Prato não encontrado — Carbo do Bem" }] };
    const titulo = `${prato.nome} — Carbo do Bem`;
    const descricao =
      prato.resumo ??
      `${prato.nome}: comida de verdade, ultracongelada, sem gosto de congelado. Entregas em Brasília.`;
    const imagem = absoluta(fotoPrato(prato));
    return {
      meta: [
        { title: titulo },
        { name: "description", content: descricao },
        { property: "og:title", content: titulo },
        { property: "og:description", content: descricao },
        { property: "og:type", content: "product" },
        { property: "og:url", content: `${SITE}/prato/${prato.slug}` },
        { property: "og:image", content: imagem },
        { property: "og:image:alt", content: prato.nome },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: titulo },
        { name: "twitter:description", content: descricao },
        { name: "twitter:image", content: imagem },
      ],
      links: [{ rel: "canonical", href: `${SITE}/prato/${prato.slug}` }],
    };
  },
  component: PaginaPrato,
  notFoundComponent: PratoNaoEncontrado,
});

function PaginaPrato() {
  const { prato } = Route.useLoaderData();
  const gramatura = faixaGramaturaPrato(prato);
  const variacoes = temVariacoes(prato);
  const unica = prato.opcoes.length === 1 ? prato.opcoes[0]! : null;

  return (
    <div className="min-h-screen bg-background">
      <Header whatsapp />
      <CarrinhoDrawer />

      <div className="bg-muted/60">
        <main className="mx-auto max-w-6xl px-4 py-8 pb-20 md:py-12 md:pb-28">
          <Link
            to="/"
            hash="cardapio"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Cardápio
          </Link>

          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:items-start">
            <Revelar className="lg:sticky lg:top-24">
              <CompraPrato prato={prato} modo="loja" />
            </Revelar>

            <Revelar atraso={120}>
              <section className="rounded-3xl bg-card p-6 shadow-[0_16px_36px_-22px_rgba(11,74,61,0.3)] md:p-8">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  {prato.categoria}
                </p>
                <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-foreground md:text-4xl">
                  {prato.nome}
                </h1>
                {prato.resumo && (
                  <p className="mt-3 text-base text-muted-foreground md:text-lg">{prato.resumo}</p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <PrecoPrato prato={prato} className="text-2xl" />
                  {gramatura && (
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-sm font-semibold text-primary">
                      {gramatura}
                    </span>
                  )}
                </div>

                <div className="mt-6 space-y-4 text-sm text-muted-foreground md:text-base">
                  {unica ? (
                    <DetalhesOpcao prato={prato} opcao={unica} />
                  ) : (
                    <>
                      <BlocosSobre blocos={prato.sobre} />
                      <SelosComuns prato={prato} />
                    </>
                  )}
                </div>
              </section>
            </Revelar>
          </div>

          {/* Uma seção por opção (molho), com foto, descrição, ingredientes e selos. */}
          {variacoes && prato.opcoes.length > 1 && (
            <section aria-labelledby="titulo-opcoes" className="mt-14 md:mt-20">
              <h2
                id="titulo-opcoes"
                className="font-display text-2xl font-extrabold tracking-tight text-primary md:text-3xl"
              >
                Opções de {prato.rotuloVariacao ?? "prato"}
              </h2>
              <div className="mt-6 grid gap-6 md:grid-cols-2">
                {prato.opcoes.map((o, i) => (
                  <Revelar key={o.produtoId} atraso={i * 120} className="h-full">
                    <article className="h-full overflow-hidden rounded-3xl border border-border bg-card shadow-[0_16px_36px_-22px_rgba(11,74,61,0.3)]">
                      <FotoPrato src={o.imagem_url} alt={tituloOpcao(prato, o)} />
                      <div className="space-y-3 p-5 text-sm text-muted-foreground">
                        <h3 className="font-display text-lg font-bold leading-snug text-foreground">
                          {o.variacao ?? prato.nome}
                        </h3>
                        <DetalhesOpcao prato={{ ...prato, sobre: [] }} opcao={o} />
                      </div>
                    </article>
                  </Revelar>
                ))}
              </div>
            </section>
          )}

          <FaixaBeneficios className="mt-16 md:mt-20" />

          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <Revelar className="h-full">
              <ConsultaCep />
            </Revelar>
            <Revelar atraso={150} className="h-full">
              <ComoChegar />
            </Revelar>
          </div>

          <PreparoEDiferenciais />
        </main>
      </div>
    </div>
  );
}

/** Selos que valem para todas as opções (o detalhe de cada uma fica abaixo). */
function SelosComuns({ prato }: { prato: PratoView }) {
  const selos = selosComuns(prato);
  if (selos.length === 0) return null;
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
        Em todas as opções
      </p>
      <SelosOpcao opcao={{ selos, notaOleos: null }} />
    </div>
  );
}

function PratoNaoEncontrado() {
  return (
    <div className="min-h-screen bg-background">
      <Header whatsapp />
      <main className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold text-primary">Prato não encontrado</h1>
        <p className="mt-3 text-muted-foreground">
          Este prato saiu do cardápio ou o endereço mudou.
        </p>
        <Link
          to="/"
          hash="cardapio"
          className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground"
        >
          Ver o cardápio
        </Link>
      </main>
    </div>
  );
}
