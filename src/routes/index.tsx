import type React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Snowflake, Clock, MapPin, WheatOff, ThermometerSnowflake, ArrowDown } from "lucide-react";
import { ComoChegar, ConsultaCep } from "@/components/CepEComoChegar";
import { Header } from "@/components/Header";
import { CarrinhoDrawer } from "@/components/CarrinhoDrawer";
import { listarProdutos } from "@/lib/produtos.functions";
import { listarCardapio } from "@/lib/cardapio.functions";
import { PRE_LANCAMENTO, pratoPreLancamento } from "@/lib/pre-lancamento";
import type { PratoView } from "@/lib/cardapio";
import { VideoPrimeiraVez } from "@/components/PreLancamento";
import { CardOpcaoAmostra, CompraPrato, GradeCardapio } from "@/components/Cardapio";
import { FaixaBeneficios, PreparoEDiferenciais } from "@/components/SecoesHome";
import { Palavras, Revelar } from "@/components/Animacoes";

export const Route = createFileRoute("/")({
  // ?modo=lancamento mostra a home do lançamento (cardápio completo) antes de
  // desligar o pré-lançamento — para conferir sem afetar os clientes.
  validateSearch: (s: Record<string, unknown>): { modo?: "lancamento" } =>
    s.modo === "lancamento" ? { modo: "lancamento" } : {},
  component: Home,
});

function Home() {
  const { modo } = Route.useSearch();
  const lancamento = !PRE_LANCAMENTO || modo === "lancamento";

  const fetchProdutos = useServerFn(listarProdutos);
  const produtosQ = useQuery({
    queryKey: ["produtos"],
    queryFn: () => fetchProdutos(),
    enabled: !lancamento,
  });
  const fetchCardapio = useServerFn(listarCardapio);
  const cardapioQ = useQuery({
    queryKey: ["cardapio"],
    queryFn: () => fetchCardapio(),
    enabled: lancamento,
  });

  return (
    <div className="min-h-screen bg-background">
      <Header whatsapp />
      <CarrinhoDrawer />

      {/* Hero */}
      <section
        style={
          {
            "--marca-opacidade": 0.6,
            "--marca-mascara": "linear-gradient(to bottom, #000 60%, transparent)",
          } as React.CSSProperties
        }
        className="marca-fundo relative overflow-hidden border-b border-border bg-background"
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-14 md:flex-row md:items-start md:justify-between md:py-20">
          <div className="max-w-2xl">
            <div className="anim-entrada flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <WheatOff className="h-4 w-4" aria-hidden="true" />
                Tudo zero trigo e zero adição de óleos vegetais
              </span>
            </div>
            <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-foreground md:text-5xl">
              <Palavras texto="Ultracongelados saudáveis," atraso={100} />{" "}
              <span
                style={{ "--d": "950ms" } as React.CSSProperties}
                className="sublinhado-animado text-primary"
              >
                <Palavras texto="sem gosto de congelado" inicio={2} atraso={100} />
              </span>
            </h1>
            <p
              style={{ "--d": "550ms" } as React.CSSProperties}
              className="anim-entrada mt-4 text-lg text-muted-foreground whitespace-pre-line"
            >
              Sua rotina pede praticidade.{"\n"}
              Seu prato quer sabor. E você merece qualidade!
            </p>
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 text-sm text-muted-foreground sm:flex sm:flex-wrap sm:gap-4">
              <div
                style={{ "--d": "700ms" } as React.CSSProperties}
                className="anim-entrada flex items-center gap-1.5"
              >
                <MapPin className="h-4 w-4 text-primary" /> Entregas em Brasília
              </div>
              <div
                style={{ "--d": "800ms" } as React.CSSProperties}
                className="anim-entrada flex items-center gap-1.5"
              >
                <Clock className="h-4 w-4 text-primary" /> Agendamento por horário
              </div>
              <div
                style={{ "--d": "900ms" } as React.CSSProperties}
                className="anim-entrada flex items-center gap-1.5"
              >
                <Snowflake className="h-4 w-4 text-cold" /> Sabor preservado
              </div>
              <div
                style={{ "--d": "1000ms" } as React.CSSProperties}
                className="anim-entrada flex items-center gap-1.5"
              >
                <ThermometerSnowflake className="h-4 w-4 text-cold" /> Sem cristais de gelo
              </div>
            </div>
            <div style={{ "--d": "1000ms" } as React.CSSProperties} className="anim-entrada mt-10">
              {lancamento ? (
                <a
                  href="#cardapio"
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-display text-lg font-bold text-primary-foreground shadow-lg transition hover:opacity-90 md:text-xl"
                >
                  Ver o cardápio
                  <ArrowDown className="h-5 w-5" aria-hidden="true" />
                </a>
              ) : (
                <>
                  <span className="inline-flex items-center gap-3 rounded-full bg-primary px-6 py-3 font-display text-2xl font-bold tracking-tight text-primary-foreground shadow-lg md:px-8 md:py-4 md:text-4xl">
                    <span className="relative flex h-3 w-3 md:h-4 md:w-4" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-foreground/70 motion-reduce:animate-none" />
                      <span className="relative inline-flex h-full w-full rounded-full bg-primary-foreground" />
                    </span>
                    Pré-lançamento
                  </span>
                  <p
                    style={{ "--d": "1250ms" } as React.CSSProperties}
                    className="anim-foco mt-4 font-display text-xl font-semibold text-primary md:text-2xl"
                  >
                    Encomendas abertas para os primeiros clientes
                  </p>
                </>
              )}
              <div
                style={{ "--d": "1500ms" } as React.CSSProperties}
                className="anim-entrada mt-5 max-w-lg space-y-1.5"
              >
                <p className="text-base text-foreground md:text-lg">
                  Use o cupom{" "}
                  <span className="anim-reflexo mx-0.5 inline-block rounded-lg border-2 border-dashed border-primary/60 bg-secondary px-2.5 py-0.5 font-display font-bold tracking-wider text-primary">
                    CARBO10
                  </span>{" "}
                  e ganhe <strong className="text-primary">10% de desconto</strong>.
                </p>
                <p className="text-sm text-muted-foreground">
                  Válido somente na primeira compra. Aplique na etapa de pagamento.
                </p>
              </div>
            </div>
          </div>
          <VideoPrimeiraVez />
        </div>
      </section>

      <div className="bg-muted/60">
        <section className="mx-auto max-w-6xl px-4 py-14 pb-20 md:py-20 md:pb-28">
          <FaixaBeneficios />

          {lancamento ? (
            <>
              <DestaqueComAmostras
                prato={cardapioQ.data?.pratos.find((p) => p.destaque) ?? null}
                carregando={cardapioQ.isLoading}
                modo="loja"
              />
              <section
                id="cardapio"
                aria-labelledby="titulo-cardapio"
                className="scroll-mt-24 pt-16 md:pt-20"
              >
                <Revelar>
                  <h2
                    id="titulo-cardapio"
                    className="font-display text-3xl font-extrabold tracking-tight text-primary md:text-4xl"
                  >
                    Cardápio
                  </h2>
                  <p className="mb-8 mt-2 text-muted-foreground">
                    Escolha seus pratos. Toque em um prato para ver ingredientes, selos e opções.
                  </p>
                </Revelar>
                <GradeCardapio
                  pratos={cardapioQ.data?.pratos ?? []}
                  carregando={cardapioQ.isLoading}
                />
              </section>
            </>
          ) : (
            <DestaqueComAmostras
              prato={pratoPreLancamento(produtosQ.data?.produtos ?? [])}
              carregando={produtosQ.isLoading}
              modo="direto"
            />
          )}

          {/* Consultar CEP e "Como chegar" (retirada na loja) */}
          <div className="mt-16 grid gap-6 md:mt-20 lg:grid-cols-2">
            <Revelar className="h-full">
              <ConsultaCep />
            </Revelar>
            <Revelar atraso={150} className="h-full">
              <ComoChegar />
            </Revelar>
          </div>

          <PreparoEDiferenciais />
        </section>
      </div>

      <footer className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-primary-foreground/80">
          <span>© {new Date().getFullYear()} Carbo do Bem — comida congelada com carinho.</span>
          <nav className="flex gap-4 text-xs">
            <a href="/privacidade" className="hover:text-white">
              Privacidade
            </a>
            <a href="/termos" className="hover:text-white">
              Termos
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/**
 * Prato em destaque: card de compra no centro e, no computador, uma amostra
 * de cada uma das duas primeiras opções dos lados (no celular, embaixo).
 */
function DestaqueComAmostras({
  prato,
  carregando,
  modo,
}: {
  prato: PratoView | null;
  carregando: boolean;
  modo: "direto" | "loja";
}) {
  if (!prato) return null;
  const amostras = prato.opcoes.length >= 2 ? prato.opcoes.slice(0, 2) : [];
  if (amostras.length === 0) {
    return (
      <Revelar>
        <CompraPrato prato={prato} carregando={carregando} modo={modo} flutuar />
      </Revelar>
    );
  }
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)_minmax(0,1fr)] lg:items-start">
      <Revelar className="sm:col-span-2 lg:order-2 lg:col-span-1">
        <CompraPrato prato={prato} carregando={carregando} modo={modo} flutuar />
      </Revelar>
      <Revelar atraso={150} className="lg:order-1 lg:mt-20">
        <CardOpcaoAmostra prato={prato} opcao={amostras[0]!} />
      </Revelar>
      <Revelar atraso={300} className="lg:order-3 lg:mt-20">
        <CardOpcaoAmostra prato={prato} opcao={amostras[1]!} />
      </Revelar>
    </div>
  );
}
