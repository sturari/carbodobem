import { createFileRoute, Link } from "@tanstack/react-router";
import React, { useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, MapPin, Minus, Plus, Trash2 } from "lucide-react";
import { listaEmTexto } from "@/lib/frete";
import { IconeMarca } from "@/components/IconeMarca";
import { ENDERECO_LOJA_TEXTO, LOJA_RETIRADA, MAPA_LOJA_URL } from "@/lib/retirada";
import { type ItemCarrinho, useCart } from "@/lib/cart-store";
import { formatBRL, formatCEP, formatCPF, formatTelefone } from "@/lib/format";
import { PagamentoMP } from "@/components/PagamentoMP";
import { supabase } from "@/integrations/supabase/client";
import { Campo } from "@/components/checkout/Campo";
import { Stepper, type EtapaCheckout } from "@/components/checkout/Stepper";
import { SeletorHorario } from "@/components/checkout/SeletorHorario";
import { useCheckoutForm } from "@/hooks/use-checkout-form";
import { calcularDesconto } from "@/lib/desconto";
import {
  cpfParaCampo,
  lerPerfil,
  normalizarPerfil,
  perfilMudou,
  type PerfilCliente,
} from "@/lib/perfil";
import {
  freteCobrado,
  ganhaFreteGratis,
  ganhaSacolaTermica,
  totalDePratos,
} from "@/lib/beneficios";
import type { CupomUI } from "@/components/checkout/CampoCupom";

export const Route = createFileRoute("/checkout/")({
  head: () => ({
    meta: [
      { title: "Finalizar pedido — Carbo do Bem" },
      {
        name: "description",
        content:
          "Informe seus dados, escolha o horário de entrega em Brasília e pague com Pix ou cartão.",
      },
      { property: "og:title", content: "Finalizar pedido — Carbo do Bem" },
      {
        property: "og:description",
        content: "Checkout rápido: entrega agendada em Brasília, pagamento por Pix ou cartão.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CheckoutPage,
});

// Atalho de dev — somente em builds de desenvolvimento.
const SALMAO_DEV: ItemCarrinho | null = import.meta.env.DEV
  ? {
      id: "496ca897-c59a-4f2e-898f-a8c1779bf1da",
      nome: "Salmão ao Molho de Maracujá",
      preco: 49.9,
      imagem_url:
        "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=800&auto=format&fit=crop",
      gramatura_g: 350,
      quantidade: 1,
    }
  : null;

function CheckoutPage() {
  const { itens, limpar, adicionar, setQuantidade, remover } = useCart();

  const [hydrated, setHydrated] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  // Perfil guardado na conta (para saber se precisa atualizar) e aviso na tela.
  const perfilContaRef = React.useRef<PerfilCliente | null>(null);
  const [preenchidoDaConta, setPreenchidoDaConta] = useState(false);
  const [isDev, setIsDev] = useState(false);
  const [etapa, setEtapa] = useState<EtapaCheckout>(1);
  // Edição dos itens no resumo ("Alterar pedido") e trava após gerar o pagamento.
  const [editandoItens, setEditandoItens] = useState(false);
  const [pedidoCriado, setPedidoCriado] = useState(false);
  const [cupom, setCupom] = useState<CupomUI | null>(null);
  // Retirada na loja: sem frete e sem etapa de endereço.
  const [retirada, setRetirada] = useState(false);
  // Confirmação do pedido pelo WhatsApp (o cliente pode desmarcar).
  const [whatsappOptin, setWhatsappOptin] = useState(true);

  const form = useCheckoutForm();
  const {
    cliente,
    setCliente,
    cpfInput,
    setCpfInput,
    emailConfirm,
    setEmailConfirm,
    cepInput,
    setCepInput,
    taxaEntrega,
    setTaxaEntrega,
    areaEntrega,
    verificacao,
    setVerificacao,
    verificando,
    verificarCEP,
    setErro,
    endereco,
    setEndereco,
    horario,
    setHorario,
    obs,
    setObs,
    erro,
    carregando,
    validarEtapa1,
    executarEtapa2,
    validarEtapa3,
    validarEtapa4,
  } = form;

  const itensCheckout = isDev && itens.length === 0 && SALMAO_DEV ? [SALMAO_DEV] : itens;
  const total = itensCheckout.reduce((acc, item) => acc + item.preco * item.quantidade, 0);

  React.useEffect(() => {
    const dev =
      import.meta.env.DEV && new URLSearchParams(window.location.search).get("dev") === "1";
    setIsDev(dev);
    setHydrated(true);
  }, []);

  // Pré-preenche e-mail se houver sessão. Guest checkout: nunca bloqueia.
  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (!session) return;
      const email = session.user.email ?? "";
      const perfil = lerPerfil(session.user);
      setSignedIn(true);
      perfilContaRef.current = perfil;
      // Preenche com os dados da conta sem apagar o que a pessoa já digitou.
      setCliente((p) => ({
        ...p,
        email: p.email || email,
        nome: p.nome || perfil.nome,
        telefone: p.telefone || perfil.telefone,
        cpf: p.cpf || perfil.cpf,
      }));
      setEmailConfirm((prev) => prev || email);
      if (perfil.cpf) setCpfInput((prev) => prev || cpfParaCampo(perfil.cpf));
      if (perfil.nome && perfil.telefone && perfil.cpf) setPreenchidoDaConta(true);
    });
  }, [setCliente, setEmailConfirm]);

  // Atalho de dev: adiciona Salmão ao carrinho e pula para o horário.
  // Valores sensíveis vêm de VITE_DEV_* — nunca hard-coded.
  React.useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (!isDev || !SALMAO_DEV) return;
    if (!useCart.getState().itens.find((i) => i.id === SALMAO_DEV.id)) {
      adicionar(
        {
          id: SALMAO_DEV.id,
          nome: SALMAO_DEV.nome,
          preco: SALMAO_DEV.preco,
          imagem_url: SALMAO_DEV.imagem_url,
          gramatura_g: SALMAO_DEV.gramatura_g,
        },
        SALMAO_DEV.quantidade,
      );
    }
    useCart.setState({ aberto: false });
    const devEmail = (import.meta.env.VITE_DEV_EMAIL as string | undefined) ?? "";
    const devCpfRaw = (import.meta.env.VITE_DEV_CPF as string | undefined) ?? "";
    setCliente({
      nome: (import.meta.env.VITE_DEV_NOME as string | undefined) ?? "Cliente Teste",
      telefone: (import.meta.env.VITE_DEV_TELEFONE as string | undefined) ?? "(61) 99999-9999",
      email: devEmail,
      cpf: devCpfRaw.replace(/\D/g, ""),
    });
    setCpfInput(devCpfRaw ? formatCPF(devCpfRaw) : "");
    setEmailConfirm(devEmail);
    setCepInput("71503-505");
    setTaxaEntrega(15);
    setEndereco({
      cep: "71503505",
      rua: "Quadra CA 5",
      numero: "101",
      complemento: "Ed. Teste",
      bairro: "Setor de Habitações Individuais Norte",
      cidade: "Brasília",
      uf: "DF",
    });
    setEtapa(4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDev]);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  if (itensCheckout.length === 0 && !pedidoCriado && !isDev) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Carrinho vazio</h1>
        <p className="mt-2 text-muted-foreground">Adicione produtos antes de finalizar.</p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-full bg-primary px-5 py-2.5 text-primary-foreground"
        >
          Voltar à loja
        </Link>
      </div>
    );
  }

  const proximo = () => setEtapa((e) => Math.min(5, e + 1) as EtapaCheckout);
  const voltar = () =>
    setEtapa((e) => (e === 4 && retirada ? 2 : (Math.max(1, e - 1) as EtapaCheckout)));

  function escolherModo(r: boolean) {
    setRetirada(r);
    setVerificacao(null);
    setErro(null);
    // Sai da retirada: descarta o "frete zero" até o CEP ser validado de novo.
    if (!r) setTaxaEntrega(null);
  }

  async function handleContinuar() {
    if (etapa === 1) {
      // Exige "confirme o e-mail" quando o campo NÃO está pré-travado por sessão.
      if (validarEtapa1({ exigirConfirmacaoEmail: !signedIn })) {
        // Logado: guarda nome/telefone/CPF na conta para os próximos pedidos
        // (preenche contas antigas e atualiza se a pessoa mudou algo).
        const atual = perfilContaRef.current;
        const novo = { nome: cliente.nome, telefone: cliente.telefone, cpf: cpfInput };
        if (signedIn && atual && perfilMudou(atual, novo)) {
          const dados = normalizarPerfil(novo);
          perfilContaRef.current = dados;
          void supabase.auth.updateUser({ data: dados }).catch(() => {});
        }
        proximo();
      }
    } else if (etapa === 2) {
      if (retirada) {
        setErro(null);
        setTaxaEntrega(0);
        setEndereco({ ...LOJA_RETIRADA, complemento: LOJA_RETIRADA.complemento });
        setEtapa(4); // retirada não precisa de endereço
      } else if (await executarEtapa2()) proximo();
    } else if (etapa === 3) {
      if (validarEtapa3()) proximo();
    } else if (etapa === 4) {
      if (validarEtapa4()) proximo();
    }
  }

  const pratos = totalDePratos(itensCheckout);
  const freteGratis = ganhaFreteGratis(pratos);
  const sacolaTermica = ganhaSacolaTermica(pratos);
  const freteEfetivo = retirada
    ? 0
    : taxaEntrega === null
      ? null
      : freteCobrado(taxaEntrega, pratos);
  const totalComFrete = total + (freteEfetivo ?? 0);
  const desconto = cupom ? calcularDesconto(total, cupom.percentual) : 0;
  const totalFinal = Number((totalComFrete - desconto).toFixed(2));

  return (
    <div
      style={
        {
          "--marca-opacidade": 0.6,
          "--marca-mascara": "linear-gradient(to bottom, #000 40%, transparent 95%)",
        } as React.CSSProperties
      }
      className="marca-fundo marca-fundo-fixo min-h-screen overflow-x-hidden bg-background"
    >
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 flex items-center gap-3">
          <Link to="/" className="rounded-full p-2 hover:bg-muted">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-2xl font-bold text-primary">Finalizar pedido</h1>
        </div>

        <Stepper etapa={etapa} />

        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-[0_12px_32px_-18px_rgba(11,74,61,0.25)] sm:p-6">
            {etapa === 1 && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold">Seus dados</h2>
                {signedIn && preenchidoDaConta && (
                  <p className="rounded-xl bg-secondary px-3 py-2 text-sm text-primary">
                    ✔ Preenchemos com os dados da sua conta. Confira e clique em Continuar.
                  </p>
                )}
                {!signedIn && (
                  <p className="text-xs text-muted-foreground">
                    Não precisa criar conta para comprar. Se preferir acompanhar seus pedidos
                    depois,{" "}
                    <Link to="/auth" className="text-primary underline">
                      entrar / criar conta
                    </Link>
                    .
                  </p>
                )}
                <Campo label="NOME">
                  <input
                    className="input"
                    value={cliente.nome}
                    onChange={(e) => setCliente({ ...cliente, nome: e.target.value })}
                  />
                </Campo>
                <Campo label="Telefone (WhatsApp)">
                  <input
                    className="input"
                    inputMode="tel"
                    placeholder="(11) 99999-9999"
                    value={cliente.telefone}
                    onChange={(e) =>
                      setCliente({ ...cliente, telefone: formatTelefone(e.target.value) })
                    }
                  />
                </Campo>
                <label className="-mt-1 flex cursor-pointer items-start gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    checked={whatsappOptin}
                    onChange={(e) => setWhatsappOptin(e.target.checked)}
                  />
                  <span>
                    Quero receber a confirmação e o link para acompanhar o pedido pelo WhatsApp
                    neste número.
                  </span>
                </label>
                <Campo label={signedIn ? "E-mail (da sua conta)" : "E-mail"}>
                  <input
                    className={`input ${signedIn ? "opacity-70" : ""}`}
                    type="email"
                    autoComplete="email"
                    value={cliente.email}
                    readOnly={signedIn}
                    disabled={signedIn}
                    onChange={(e) => setCliente({ ...cliente, email: e.target.value })}
                  />
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {signedIn
                      ? "E-mail da sua conta. Usaremos para o recibo e para acompanhar o pedido."
                      : "Usaremos para enviar o recibo e o link de acompanhamento do pedido."}
                  </span>
                </Campo>
                {!signedIn && (
                  <Campo label="Confirme o e-mail">
                    <input
                      className="input"
                      type="email"
                      autoComplete="off"
                      value={emailConfirm}
                      onChange={(e) => setEmailConfirm(e.target.value)}
                      onPaste={(e) => e.preventDefault()}
                    />
                  </Campo>
                )}
                <Campo label="CPF">
                  <input
                    className="input"
                    inputMode="numeric"
                    placeholder="000.000.000-00"
                    value={cpfInput}
                    onChange={(e) => setCpfInput(formatCPF(e.target.value))}
                  />
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Necessário para gerar o Pix e emitir o recibo do Mercado Pago.
                  </span>
                </Campo>
              </div>
            )}

            {etapa === 2 && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold">Onde você quer receber?</h2>
                <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Como receber">
                  {[
                    { r: false, titulo: "Entrega", sub: "Levamos até você" },
                    { r: true, titulo: "Retirar na loja", sub: "Sem taxa de entrega" },
                  ].map((o) => (
                    <button
                      key={o.titulo}
                      type="button"
                      role="radio"
                      aria-checked={retirada === o.r}
                      onClick={() => escolherModo(o.r)}
                      className={`rounded-2xl border-2 px-3 py-3 text-left transition ${
                        retirada === o.r
                          ? "border-primary bg-secondary"
                          : "border-border bg-card hover:border-primary/50"
                      }`}
                    >
                      <span className="block font-display text-base font-bold text-primary">
                        {o.titulo}
                      </span>
                      <span className="block text-xs text-muted-foreground">{o.sub}</span>
                    </button>
                  ))}
                </div>

                {retirada ? (
                  <a
                    href={MAPA_LOJA_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir no mapa: ${ENDERECO_LOJA_TEXTO}`}
                    className="block space-y-2 rounded-2xl border-2 border-transparent bg-secondary px-4 py-4 text-primary transition hover:border-primary/50"
                  >
                    <p className="flex items-center gap-2 font-display font-semibold">
                      <MapPin className="h-5 w-5 shrink-0" /> Retire no Lago Norte
                      <ExternalLink className="ml-auto h-4 w-4 shrink-0" aria-hidden="true" />
                    </p>
                    <p className="text-sm text-foreground">{ENDERECO_LOJA_TEXTO}</p>
                    <p className="text-xs font-semibold underline underline-offset-2">
                      Ver no mapa
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Você escolhe o horário da retirada na próxima etapa.
                    </p>
                  </a>
                ) : (
                  <>
                    <div className="flex items-center gap-3 rounded-2xl bg-secondary px-3 py-3 text-primary">
                      <IconeMarca nome="busca-cep" className="h-12 w-12 shrink-0" />
                      <p className="font-display text-base font-semibold leading-snug">
                        Descubra se o Carbo do Bem já chega até o seu endereço
                      </p>
                    </div>
                    <Campo label="CEP">
                      <div className="flex gap-2">
                        <input
                          className="input flex-1"
                          inputMode="numeric"
                          placeholder="00000-000"
                          value={cepInput}
                          onChange={(e) => {
                            setCepInput(formatCEP(e.target.value));
                            setVerificacao(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void verificarCEP();
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => void verificarCEP()}
                          disabled={verificando}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-primary px-4 text-sm font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
                        >
                          {verificando ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <MapPin className="h-4 w-4" />
                          )}
                          Verificar
                        </button>
                      </div>
                    </Campo>
                    {verificacao && (
                      <div
                        role="status"
                        className={`rounded-xl px-3 py-2.5 text-sm ${
                          verificacao.tipo === "ok"
                            ? "bg-secondary text-primary"
                            : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {verificacao.tipo === "ok" &&
                          `✔ Entregamos no seu CEP${verificacao.area ? ` (${verificacao.area})` : ""}. ${
                            freteGratis
                              ? "Seu pedido tem frete grátis."
                              : `Taxa de entrega: ${formatBRL(verificacao.taxa)}.`
                          }`}
                        {verificacao.tipo === "fora" &&
                          `Puxa! Ainda não entregamos nesse CEP.${
                            verificacao.regioes.length > 0
                              ? ` Hoje atendemos ${listaEmTexto(verificacao.regioes)}.`
                              : ""
                          }`}
                        {verificacao.tipo === "erro" && verificacao.texto}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {etapa === 3 && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold">Endereço completo</h2>
                <div className="text-sm text-primary">
                  ✔ CEP {formatCEP(endereco.cep)} atendido{areaEntrega ? ` (${areaEntrega})` : ""} —
                  {freteGratis ? "frete grátis" : `taxa de entrega ${formatBRL(taxaEntrega ?? 0)}`}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
                  <Campo label="Rua">
                    <input
                      className="input"
                      value={endereco.rua}
                      onChange={(e) => setEndereco({ ...endereco, rua: e.target.value })}
                    />
                  </Campo>
                  <Campo label="Número">
                    <input
                      className="input"
                      value={endereco.numero}
                      onChange={(e) => setEndereco({ ...endereco, numero: e.target.value })}
                    />
                  </Campo>
                </div>
                <Campo label="Complemento (opcional)">
                  <input
                    className="input"
                    value={endereco.complemento}
                    onChange={(e) => setEndereco({ ...endereco, complemento: e.target.value })}
                  />
                </Campo>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Campo label="Bairro">
                    <input
                      className="input"
                      value={endereco.bairro}
                      onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })}
                    />
                  </Campo>
                  <Campo label="Cidade">
                    <input
                      className="input"
                      value={endereco.cidade}
                      onChange={(e) => setEndereco({ ...endereco, cidade: e.target.value })}
                    />
                  </Campo>
                </div>
                <Campo label="UF">
                  <input
                    className="input uppercase"
                    maxLength={2}
                    value={endereco.uf}
                    onChange={(e) => setEndereco({ ...endereco, uf: e.target.value.toUpperCase() })}
                  />
                </Campo>
              </div>
            )}

            {etapa === 4 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold">
                    {retirada ? "Quando retirar?" : "Quando entregar?"}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {retirada
                      ? "Escolha o dia e o horário para retirar na loja."
                      : "Escolha o dia e o horário que preferir."}
                  </p>
                </div>

                <SeletorHorario value={horario} onChange={setHorario} />

                <Campo label="Observações (opcional)">
                  <textarea
                    className="input min-h-24"
                    value={obs}
                    onChange={(e) => setObs(e.target.value)}
                    placeholder="Ex: interfone, deixar com porteiro..."
                  />
                </Campo>
              </div>
            )}

            {etapa === 5 && (
              <PagamentoMP
                dados={{
                  cliente,
                  endereco: {
                    ...(retirada ? LOJA_RETIRADA : endereco),
                    complemento:
                      (retirada ? LOJA_RETIRADA.complemento : endereco.complemento) || null,
                  },
                  retirada,
                  whatsapp_optin: whatsappOptin,
                  horario_entrega: new Date(horario).toISOString(),
                  itens: itensCheckout.map((i) => ({
                    produto_id: i.id,
                    quantidade: i.quantidade,
                  })),
                  observacoes: obs || null,
                }}
                valorTotal={totalComFrete}
                subtotal={total}
                cupom={cupom}
                onCupomChange={setCupom}
                onCriado={() => {
                  setPedidoCriado(true);
                  setEditandoItens(false);
                  limpar();
                }}
              />
            )}

            {erro && (
              <div className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {erro}
              </div>
            )}

            {etapa < 5 && (
              <div className="mt-6 flex items-center justify-between gap-2">
                <button
                  onClick={voltar}
                  disabled={etapa === 1 || carregando}
                  className="rounded-full border border-border px-4 py-2 text-sm font-medium disabled:opacity-40"
                >
                  Voltar
                </button>
                <button
                  onClick={handleContinuar}
                  disabled={carregando}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {carregando && <Loader2 className="h-4 w-4 animate-spin" />}
                  Continuar
                </button>
              </div>
            )}

            {etapa === 5 && (
              <div className="mt-6">
                <button
                  onClick={voltar}
                  className="rounded-full border border-border px-4 py-2 text-sm font-medium"
                >
                  ← Voltar ao horário
                </button>
              </div>
            )}
          </div>

          <aside className="rounded-2xl border border-border bg-card p-5 shadow-[0_12px_32px_-18px_rgba(11,74,61,0.25)] h-fit">
            <h3 className="font-display font-bold">Resumo</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {itensCheckout.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2">
                  {editandoItens ? (
                    <>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {i.nome}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Diminuir ${i.nome}`}
                          onClick={() => setQuantidade(i.id, i.quantidade - 1)}
                          className="rounded-full border border-border p-1 hover:bg-muted"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-medium">{i.quantidade}</span>
                        <button
                          type="button"
                          aria-label={`Aumentar ${i.nome}`}
                          onClick={() => setQuantidade(i.id, i.quantidade + 1)}
                          className="rounded-full border border-border p-1 hover:bg-muted"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remover ${i.nome}`}
                          onClick={() => remover(i.id)}
                          className="ml-1 rounded-full p-1 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-muted-foreground">
                        {i.quantidade}× {i.nome}
                      </span>
                      <span className="font-medium">{formatBRL(i.preco * i.quantidade)}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {itens.length > 0 && !pedidoCriado && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={() => setEditandoItens((v) => !v)}
                  className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                >
                  {editandoItens ? "Concluir alteração" : "Alterar pedido"}
                </button>
                {editandoItens && (
                  <Link to="/" className="text-xs font-medium text-primary underline">
                    + Adicionar produtos
                  </Link>
                )}
              </div>
            )}
            <div className="mt-4 space-y-1.5 border-t border-border/60 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatBRL(total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {retirada ? "Retirada na loja" : "Entrega"}
                </span>
                <span className={freteGratis ? "font-semibold text-primary" : ""}>
                  {freteEfetivo === null
                    ? "—"
                    : freteGratis || retirada
                      ? "Grátis"
                      : formatBRL(freteEfetivo)}
                </span>
              </div>
              {sacolaTermica && (
                <div className="flex justify-between text-primary">
                  <span>Sacola térmica</span>
                  <span className="font-semibold">Inclusa</span>
                </div>
              )}
              {desconto > 0 && cupom && (
                <div className="flex justify-between text-primary">
                  <span>Desconto ({cupom.codigo})</span>
                  <span>−{formatBRL(desconto)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 text-base font-bold">
                <span>Total</span>
                <span className="text-warm">{formatBRL(totalFinal)}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <style>{`
        .input {
          width: 100%;
          border-radius: 0.75rem;
          border: 1px solid var(--color-border);
          background: var(--color-background);
          padding: 0.65rem 0.85rem;
          font-size: 0.95rem;
          outline: none;
          transition: border-color .15s, box-shadow .15s;
        }
        .input:focus {
          border-color: var(--color-primary);
          box-shadow: 0 0 0 3px color-mix(in oklab, var(--color-primary) 20%, transparent);
        }
      `}</style>
    </div>
  );
}
