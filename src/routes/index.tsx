import type React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Snowflake, Clock, MapPin, Truck, WheatOff, ThermometerSnowflake } from "lucide-react";
import { IconeMarca } from "@/components/IconeMarca";
import { ComoChegar, ConsultaCep } from "@/components/CepEComoChegar";
import { Header } from "@/components/Header";
import { CarrinhoDrawer } from "@/components/CarrinhoDrawer";
import { ProdutoCard } from "@/components/ProdutoCard";
import { listarProdutos } from "@/lib/produtos.functions";
import { MOLHOS, PRE_LANCAMENTO } from "@/lib/pre-lancamento";
import { CardAmostra, PratoDestaque, VideoPrimeiraVez } from "@/components/PreLancamento";
import { Palavras, Revelar } from "@/components/Animacoes";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const fetchProdutos = useServerFn(listarProdutos);
  const { data, isLoading } = useQuery({
    queryKey: ["produtos"],
    queryFn: () => fetchProdutos(),
  });

  const produtos = data?.produtos ?? [];
  const categorias = useMemo(
    () => Array.from(new Set(produtos.map((p) => p.categoria))),
    [produtos],
  );
  const [cat, setCat] = useState<string | null>(null);
  const filtrados = cat ? produtos.filter((p) => p.categoria === cat) : produtos;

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
            {PRE_LANCAMENTO && (
              <div
                style={{ "--d": "1000ms" } as React.CSSProperties}
                className="anim-entrada mt-10"
              >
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
            )}
          </div>
          {PRE_LANCAMENTO && <VideoPrimeiraVez />}
        </div>
      </section>

      {PRE_LANCAMENTO ? (
        <div className="bg-muted/60">
          <section className="mx-auto max-w-6xl px-4 py-14 pb-20 md:py-20 md:pb-28">
            {/* Benefícios por quantidade (a regra é aplicada em src/lib/beneficios.ts) */}
            <Revelar className="mb-12 md:mb-16">
              <div className="flex flex-col items-center gap-6 text-center md:flex-row md:justify-center md:gap-x-20 lg:gap-x-28">
                <div className="flex max-w-xs items-center gap-3 text-left">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <IconeMarca nome="sacola-termica" className="h-8 w-8" />
                  </span>
                  <p className="text-base text-foreground">
                    A partir de <strong className="text-primary">5 pratos</strong>, você recebe uma{" "}
                    <strong className="text-primary">sacola térmica</strong>.
                  </p>
                </div>
                <div className="flex max-w-sm items-center gap-3 text-left">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Truck className="h-6 w-6" />
                  </span>
                  <p className="text-base text-foreground">
                    A partir de <strong className="text-primary">10 pratos</strong>, você recebe uma{" "}
                    <strong className="text-primary">sacola térmica</strong> +{" "}
                    <strong className="text-primary">frete grátis</strong>.
                  </p>
                </div>
              </div>
            </Revelar>

            {/* Celular: compra primeiro, amostras embaixo. Computador: amostras
                dos dois lados do card de compra. */}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)_minmax(0,1fr)] lg:items-start">
              <Revelar className="sm:col-span-2 lg:order-2 lg:col-span-1">
                <PratoDestaque
                  carregando={isLoading}
                  produtos={produtos.map((p) => ({ ...p, preco: Number(p.preco) }))}
                />
              </Revelar>
              <Revelar atraso={150} className="lg:order-1 lg:mt-20">
                <CardAmostra molho={MOLHOS[0]} />
              </Revelar>
              <Revelar atraso={300} className="lg:order-3 lg:mt-20">
                <CardAmostra molho={MOLHOS[1]} />
              </Revelar>
            </div>

            {/* Consultar CEP e "Como chegar" (retirada na loja) */}
            <div className="mt-16 grid gap-6 md:mt-20 lg:grid-cols-2">
              <Revelar className="h-full">
                <ConsultaCep />
              </Revelar>
              <Revelar atraso={150} className="h-full">
                <ComoChegar />
              </Revelar>
            </div>

            {/* Modo de preparo (só texto, conforme a embalagem) e diferenciais, lado a lado */}
            <div className="mt-16 grid gap-6 md:mt-20 lg:grid-cols-2">
              <Revelar className="h-full">
                <div className="h-full rounded-3xl bg-primary px-6 py-7 text-primary-foreground shadow-[0_24px_48px_-24px_rgba(11,74,61,0.45)] md:px-10 md:py-9">
                  <section aria-labelledby="preparo-conservar">
                    <h3
                      id="preparo-conservar"
                      className="font-display text-2xl font-bold md:text-3xl"
                    >
                      Conservar no freezer
                    </h3>
                    <p className="mt-2 text-base leading-relaxed text-primary-foreground/90 md:text-lg">
                      Mantenha congelado a -18 °C ou menos até o momento do consumo.{" "}
                      <strong className="font-bold text-white">
                        Não deixe descongelando na geladeira ou em temperatura ambiente.
                      </strong>{" "}
                      Esta embalagem vai congelada do freezer direto para a panela.
                    </p>
                  </section>
                  <hr className="my-6 border-0 border-t border-[var(--salvia)]/70 md:my-7" />
                  <section aria-labelledby="preparo-aquecer">
                    <h3
                      id="preparo-aquecer"
                      className="font-display text-2xl font-bold md:text-3xl"
                    >
                      Aquecer na panela
                    </h3>
                    <p className="mt-2 text-base leading-relaxed text-primary-foreground/90 md:text-lg">
                      Mergulhe esta embalagem ainda congelada e{" "}
                      <strong className="font-bold text-white">ainda fechada</strong> em uma panela
                      com água fervente e conte 10 minutos. Após esse tempo, retire da água. Abra a
                      embalagem e sirva.
                    </p>
                  </section>
                </div>
              </Revelar>

              <Revelar atraso={150} className="h-full">
                <div className="h-full rounded-3xl bg-[var(--salvia)] px-6 py-7 text-primary shadow-[0_24px_48px_-24px_rgba(11,74,61,0.35)] md:px-10 md:py-9">
                  <section aria-labelledby="dif-congelado">
                    <h3 id="dif-congelado" className="font-display text-2xl font-bold md:text-3xl">
                      Sem gosto de congelado
                    </h3>
                    <p className="mt-2 text-base leading-relaxed text-foreground md:text-lg">
                      Tecnologia que evita a formação de{" "}
                      <strong className="font-bold text-primary">cristais de gelo</strong>.
                    </p>
                  </section>
                  <hr className="my-6 border-0 border-t border-primary/30 md:my-7" />
                  <section aria-labelledby="dif-artesanal">
                    <h3 id="dif-artesanal" className="font-display text-2xl font-bold md:text-3xl">
                      Comida de verdade
                    </h3>
                    <p className="mt-2 text-base leading-relaxed text-foreground md:text-lg">
                      <strong className="font-bold text-primary">Preparo artesanal</strong>. Tudo{" "}
                      <strong className="font-bold text-primary">
                        sem trigo e sem óleo vegetal*
                      </strong>
                      .
                    </p>
                    <p className="mt-3 text-sm text-foreground/80 md:text-base">
                      *Apenas azeite de oliva extravirgem.
                    </p>
                  </section>
                </div>
              </Revelar>
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* Filtros */}
          <section className="mx-auto max-w-6xl px-4 pt-10">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setCat(null)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  cat === null
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-accent"
                }`}
              >
                Todos
              </button>
              {categorias.map((c) => (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    cat === c
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-secondary-foreground hover:bg-accent"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </section>

          {/* Grid */}
          <section className="mx-auto max-w-6xl px-4 py-8 pb-24">
            {isLoading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="aspect-[4/3] animate-pulse rounded-2xl bg-muted" />
                ))}
              </div>
            ) : filtrados.length === 0 ? (
              <p className="py-16 text-center text-muted-foreground">
                Nenhum produto por aqui ainda.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filtrados.map((p) => (
                  <ProdutoCard
                    key={p.id}
                    p={{
                      id: p.id,
                      nome: p.nome,
                      descricao: p.descricao,
                      preco: Number(p.preco),
                      gramatura_g: p.gramatura_g,
                      categoria: p.categoria,
                      imagem_url: p.imagem_url,
                      estoque: p.estoque,
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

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
