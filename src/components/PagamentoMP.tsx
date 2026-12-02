import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Loader2, Copy, Check, ExternalLink, QrCode, CreditCard, Zap } from "lucide-react";
import {
  criarPagamentoPix,
  criarPagamentoCartao,
  iniciarCheckoutMercadoPago,
  confirmarPagamentoMercadoPago,
  obterMercadoPagoPublicKey,
  regerarPagamentoPix,
} from "@/lib/mercadopago.functions";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatBRL } from "@/lib/format";
import { mensagemErro } from "@/lib/erros";
import { calcularDesconto } from "@/lib/desconto";
import { CampoCupom, type CupomUI } from "@/components/checkout/CampoCupom";
import { calcularOpcoesParcelas, MIN_PARCELAMENTO_BRL, totalComJuros } from "@/lib/parcelamento";

type DadosPedido = {
  cliente: { nome: string; telefone: string; email: string; cpf: string };
  endereco: {
    cep: string;
    rua: string;
    numero: string;
    complemento: string | null;
    bairro: string;
    cidade: string;
    uf: string;
  };
  horario_entrega: string;
  itens: Array<{ produto_id: string; quantidade: number }>;
  observacoes: string | null;
  retirada?: boolean;
  cupom?: string | null;
};

type Props = {
  dados: DadosPedido;
  /** Subtotal dos produtos + frete, antes do cupom. */
  valorTotal: number;
  /** Subtotal só dos produtos (base do desconto). */
  subtotal: number;
  cupom: CupomUI | null;
  onCupomChange: (c: CupomUI | null) => void;
  onCriado?: () => void;
};

type Metodo = "pix" | "cartao" | "redirect";

// SDK v2 do Mercado Pago injetado via <script>
type MpPaymentMethod = {
  id: string;
  name?: string;
  payment_type_id: string;
  thumbnail?: string;
  secure_thumbnail?: string;
  issuer?: { id: string | number };
};
type MpInstance = {
  createCardToken: (data: Record<string, string>) => Promise<{ id: string }>;
  getPaymentMethods: (data: { bin: string }) => Promise<{ results: MpPaymentMethod[] }>;
};
type MpConstructor = new (publicKey: string, opts?: { locale?: string }) => MpInstance;
declare global {
  interface Window {
    MercadoPago?: MpConstructor;
  }
}

function loadMercadoPagoSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("SSR"));
    if (window.MercadoPago) return resolve();
    const existing = document.querySelector('script[data-mp="v2"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("MP SDK load error")));
      return;
    }
    const s = document.createElement("script");
    s.src = "https://sdk.mercadopago.com/js/v2";
    s.async = true;
    s.dataset.mp = "v2";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("MP SDK load error"));
    document.head.appendChild(s);
  });
}

/** Valida um número de cartão pelo algoritmo de Luhn (mod 10). */
function luhnValido(numero: string): boolean {
  const d = numero.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19) return false;
  let soma = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d.charAt(i));
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    soma += n;
    alt = !alt;
  }
  return soma % 10 === 0;
}

export function PagamentoMP({
  dados: dadosBase,
  valorTotal: valorSemDesconto,
  subtotal,
  cupom,
  onCupomChange,
  onCriado,
}: Props) {
  // Prévia do desconto; o servidor recalcula ao criar o pedido.
  const desconto = cupom ? calcularDesconto(subtotal, cupom.percentual) : 0;
  const valorTotal = Number((valorSemDesconto - desconto).toFixed(2));
  const dados: DadosPedido = { ...dadosBase, cupom: cupom?.codigo ?? null };
  const navigate = useNavigate();
  const [metodo, setMetodo] = useState<Metodo | null>(null);
  // Trava anti-duplicação: uma vez que um pedido foi criado no MP,
  // não permitimos que o usuário volte e recrie outro sem confirmar.
  const [pedidoAtivo, setPedidoAtivo] = useState<{ id: string; metodo: Metodo } | null>(null);

  const [confirmandoTroca, setConfirmandoTroca] = useState(false);

  function handlePedidoCriado(id: string, m: Metodo) {
    setPedidoAtivo({ id, metodo: m });
  }

  function tentarVoltar() {
    if (!pedidoAtivo) {
      setMetodo(null);
      return;
    }
    setConfirmandoTroca(true);
  }

  function confirmarTroca() {
    setConfirmandoTroca(false);
    setPedidoAtivo(null);
    setMetodo(null);
  }

  return (
    <div className="space-y-4">
      <h2 className="font-display text-lg font-bold">Pagamento</h2>

      <CampoCupom
        cupom={cupom}
        desconto={desconto}
        bloqueado={!!pedidoAtivo}
        dados={dados}
        onChange={onCupomChange}
      />

      {pedidoAtivo && !metodo && (
        <div className="rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-xs text-foreground">
          Pagamento em andamento para o pedido{" "}
          <span className="font-mono">#{pedidoAtivo.id.slice(0, 8)}</span>. Termine este pagamento
          antes de iniciar outro.
        </div>
      )}

      {!metodo && (
        <>
          <p className="text-sm text-muted-foreground">Como você quer pagar?</p>
          <div className="grid gap-2">
            <MetodoBtn
              icon={<Zap className="h-5 w-5" />}
              titulo="Pix"
              descricao="QR code ou copia-e-cola. Aprovação na hora."
              onClick={() => setMetodo("pix")}
              disabled={!!pedidoAtivo}
            />
            <MetodoBtn
              icon={<CreditCard className="h-5 w-5" />}
              titulo="Cartão de crédito"
              descricao="Preencha os dados aqui, sem redirecionamento."
              onClick={() => setMetodo("cartao")}
              disabled={!!pedidoAtivo}
            />
            <MetodoBtn
              icon={<ExternalLink className="h-5 w-5" />}
              titulo="Outras opções (Mercado Pago)"
              descricao="Boleto, débito, saldo MP — abre no site do Mercado Pago."
              onClick={() => setMetodo("redirect")}
              disabled={!!pedidoAtivo}
            />
          </div>
        </>
      )}

      {metodo === "pix" && (
        <FluxoPix
          dados={dados}
          valorTotal={valorTotal}
          onCriado={onCriado}
          onPedidoCriado={(id) => handlePedidoCriado(id, "pix")}
          onSucesso={(pedidoId) =>
            navigate({ to: "/checkout/sucesso", search: { pedido: pedidoId } as never })
          }
          onVoltar={tentarVoltar}
        />
      )}

      {metodo === "cartao" && (
        <FluxoCartao
          dados={dados}
          valorTotal={valorTotal}
          onCriado={onCriado}
          onPedidoCriado={(id) => handlePedidoCriado(id, "cartao")}
          onSucesso={(pedidoId) =>
            navigate({ to: "/checkout/sucesso", search: { pedido: pedidoId } as never })
          }
          onVoltar={tentarVoltar}
        />
      )}

      {metodo === "redirect" && (
        <FluxoRedirect
          dados={dados}
          onCriado={onCriado}
          onPedidoCriado={(id) => handlePedidoCriado(id, "redirect")}
          onVoltar={tentarVoltar}
        />
      )}

      <AlertDialog open={confirmandoTroca} onOpenChange={setConfirmandoTroca}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Trocar de método de pagamento?</AlertDialogTitle>
            <AlertDialogDescription>
              Você já iniciou um pagamento
              {pedidoAtivo ? ` (pedido #${pedidoAtivo.id.slice(0, 8)})` : ""}. Se trocar de método,
              este pedido permanece pendente até você concluir o pagamento ou ele expirar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar neste pagamento</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarTroca}>Trocar de método</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MetodoBtn({
  icon,
  titulo,
  descricao,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  titulo: string;
  descricao: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-3 rounded-xl border border-border/70 bg-card p-4 text-left transition hover:border-primary hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
    >
      <div className="text-primary">{icon}</div>
      <div className="flex-1">
        <div className="font-semibold">{titulo}</div>
        <div className="text-xs text-muted-foreground">{descricao}</div>
      </div>
    </button>
  );
}

/* ---------------- Pix ---------------- */

function FluxoPix({
  dados,
  valorTotal,
  onCriado,
  onPedidoCriado,
  onSucesso,
  onVoltar,
}: {
  dados: DadosPedido;
  valorTotal: number;
  onCriado?: () => void;
  onPedidoCriado?: (pedidoId: string) => void;
  onSucesso: (pedidoId: string) => void;
  onVoltar: () => void;
}) {
  const fnCriar = useServerFn(criarPagamentoPix);
  const fnRegerar = useServerFn(regerarPagamentoPix);
  const fnConsultar = useServerFn(confirmarPagamentoMercadoPago);

  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pix, setPix] = useState<{
    pedido_id: string;
    payment_id: string;
    qr_code: string;
    qr_code_base64: string | null;
    expires_at: string | null;
  } | null>(null);
  const [status, setStatus] = useState<string>("aguardando");
  const [copiado, setCopiado] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  const [verificando, setVerificando] = useState(false);
  const submissaoRef = useRef(false);

  useEffect(() => {
    if (submissaoRef.current || pix) return;
    submissaoRef.current = true;
    (async () => {
      setCarregando(true);
      setErro(null);
      try {
        const r = await fnCriar({ data: dados });
        setPix({
          pedido_id: r.pedido_id,
          payment_id: r.payment_id,
          qr_code: r.qr_code,
          qr_code_base64: r.qr_code_base64,
          expires_at: r.expires_at,
        });
        setStatus(r.status);
        onPedidoCriado?.(r.pedido_id);
      } catch (e) {
        setErro(mensagemErro(e, "Erro ao gerar Pix."));
        submissaoRef.current = false;
      } finally {
        setCarregando(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tick a cada 1s para o countdown
  useEffect(() => {
    if (!pix?.expires_at || status === "aprovado" || status === "recusado") return;
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [pix?.expires_at, status]);

  // Polling do status enquanto não aprovado / recusado
  useEffect(() => {
    if (!pix) return;
    if (status === "aprovado") {
      onCriado?.();
      const t = setTimeout(() => onSucesso(pix.pedido_id), 800);
      return () => clearTimeout(t);
    }
    if (status === "recusado") return;
    const id = setInterval(async () => {
      try {
        const r = await fnConsultar({
          data: { pedido_id: pix.pedido_id, payment_id: pix.payment_id },
        });
        setStatus(r.status);
      } catch {
        /* silencioso — tenta de novo */
      }
    }, 4000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pix, status]);

  async function copiar() {
    if (!pix || copiado) return;
    try {
      await navigator.clipboard.writeText(pix.qr_code);
      setCopiado(true);
      toast.success("Código Pix copiado!", {
        description: "Cole no app do seu banco para pagar.",
      });
      setTimeout(() => setCopiado(false), 4000);
    } catch {
      toast.error("Não foi possível copiar. Selecione o código manualmente.");
    }
  }

  async function verificarAgora() {
    if (!pix || verificando) return;
    setVerificando(true);
    try {
      const r = await fnConsultar({
        data: { pedido_id: pix.pedido_id, payment_id: pix.payment_id },
      });
      setStatus(r.status);
    } catch {
      /* silencioso */
    } finally {
      setVerificando(false);
    }
  }

  const [regerando, setRegerando] = useState(false);
  async function regerarPix() {
    if (!pix || regerando) return;
    setRegerando(true);
    setErro(null);
    try {
      const r = await fnRegerar({
        data: { pedido_id: pix.pedido_id, cliente: dados.cliente },
      });
      setPix({
        pedido_id: r.pedido_id,
        payment_id: r.payment_id,
        qr_code: r.qr_code,
        qr_code_base64: r.qr_code_base64,
        expires_at: r.expires_at,
      });
      setStatus(r.status);
      setAgora(Date.now());
    } catch (e) {
      setErro(mensagemErro(e, "Não foi possível gerar um novo Pix."));
    } finally {
      setRegerando(false);
    }
  }

  // Countdown
  const expiraEm = pix?.expires_at ? new Date(pix.expires_at).getTime() : null;
  const restanteMs = expiraEm ? expiraEm - agora : null;
  const expirado = restanteMs !== null && restanteMs <= 0;
  const restanteLabel = (() => {
    if (restanteMs === null || restanteMs <= 0) return null;
    const totalSeg = Math.floor(restanteMs / 1000);
    const h = Math.floor(totalSeg / 3600);
    const m = Math.floor((totalSeg % 3600) / 60);
    const s = totalSeg % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}h ${pad(m)}min` : `${pad(m)}:${pad(s)}`;
  })();

  if (carregando && !pix) {
    return (
      <div className="rounded-xl border border-border/70 bg-muted/20 p-6 text-center text-sm">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
        <p className="mt-2 text-muted-foreground">Gerando seu Pix…</p>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {erro}
        </div>
        <button onClick={onVoltar} className="text-sm text-primary underline">
          Escolher outro método
        </button>
      </div>
    );
  }

  if (!pix) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <QrCode className="h-4 w-4" />
        Pague <strong className="text-foreground">{formatBRL(valorTotal)}</strong> por Pix
      </div>

      {pix.qr_code_base64 && (
        <div className="flex justify-center">
          <img
            src={`data:image/png;base64,${pix.qr_code_base64}`}
            alt="QR Code Pix"
            className="h-56 w-56 rounded-lg border border-border/70 bg-white p-2"
          />
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Ou use o código copia-e-cola
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <textarea
            readOnly
            value={pix.qr_code}
            className="input min-w-0 flex-1 min-h-[72px] text-xs font-mono break-all"
          />
          <button
            type="button"
            onClick={copiar}
            disabled={copiado}
            aria-live="polite"
            className="inline-flex items-center justify-center gap-1.5 self-stretch shrink-0 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition disabled:opacity-60 sm:self-start"
          >
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiado ? "Copiado" : "Copiar"}
          </button>
        </div>
      </div>

      <div
        className={`rounded-lg px-3 py-2 text-sm ${
          status === "aprovado"
            ? "bg-primary/10 text-primary"
            : status === "recusado" || expirado
              ? "bg-destructive/10 text-destructive"
              : "bg-muted/60 text-muted-foreground"
        }`}
      >
        {status === "aprovado" && "✔ Pagamento confirmado! Redirecionando…"}
        {status === "recusado" && "Pagamento recusado. Escolha outro método."}
        {status !== "aprovado" && status !== "recusado" && expirado && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Este Pix expirou.</span>
            <button
              type="button"
              onClick={regerarPix}
              disabled={regerando}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-60"
            >
              {regerando && <Loader2 className="h-3 w-3 animate-spin" />}
              {regerando ? "Gerando…" : "Gerar novo Pix"}
            </button>
          </div>
        )}
        {status !== "aprovado" && status !== "recusado" && !expirado && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Aguardando pagamento…
              {restanteLabel && (
                <span className="text-xs opacity-80">expira em {restanteLabel}</span>
              )}
            </span>
            <button
              type="button"
              onClick={verificarAgora}
              disabled={verificando}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-60"
            >
              {verificando && <Loader2 className="h-3 w-3 animate-spin" />}
              {verificando ? "Verificando…" : "Já paguei"}
            </button>
          </div>
        )}
      </div>

      <button onClick={onVoltar} className="text-xs text-muted-foreground underline">
        Escolher outro método
      </button>
    </div>
  );
}

/* ---------------- Cartão ---------------- */

function FluxoCartao({
  dados,
  valorTotal,
  onCriado,
  onPedidoCriado,
  onSucesso,
  onVoltar,
}: {
  dados: DadosPedido;
  valorTotal: number;
  onCriado?: () => void;
  onPedidoCriado?: (pedidoId: string) => void;
  onSucesso: (pedidoId: string) => void;
  onVoltar: () => void;
}) {
  const fnPublicKey = useServerFn(obterMercadoPagoPublicKey);
  const fnCriar = useServerFn(criarPagamentoCartao);

  const [mp, setMp] = useState<MpInstance | null>(null);
  const [carregandoSdk, setCarregandoSdk] = useState(true);
  const [erroSdk, setErroSdk] = useState<string | null>(null);

  const [numero, setNumero] = useState("");
  const [nome, setNome] = useState("");
  const [validade, setValidade] = useState(""); // MM/AA
  const [cvv, setCvv] = useState("");
  const [parcelas, setParcelas] = useState(1);

  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [bandeira, setBandeira] = useState<MpPaymentMethod | null>(null);

  const opcoesParcelas = calcularOpcoesParcelas(valorTotal);
  // Se o valor mudar e a parcela escolhida não estiver mais disponível, volta pra 1x.
  useEffect(() => {
    if (!opcoesParcelas.some((op) => op.n === parcelas)) setParcelas(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valorTotal]);
  const valorCobrado = totalComJuros(valorTotal, parcelas);

  // Detecta bandeira em tempo real via BIN (a partir de 6 dígitos)
  useEffect(() => {
    if (!mp) return;
    const digits = numero.replace(/\D/g, "");
    if (digits.length < 6) {
      setBandeira(null);
      return;
    }
    const bin = digits.slice(0, 8);
    let cancelado = false;
    const t = setTimeout(async () => {
      try {
        const pm = await mp.getPaymentMethods({ bin });
        if (!cancelado) setBandeira(pm.results[0] ?? null);
      } catch {
        if (!cancelado) setBandeira(null);
      }
    }, 250);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [numero, mp]);

  useEffect(() => {
    (async () => {
      try {
        await loadMercadoPagoSdk();
        const { publicKey } = await fnPublicKey();
        if (!window.MercadoPago) throw new Error("SDK do Mercado Pago não carregou.");
        setMp(new window.MercadoPago(publicKey, { locale: "pt-BR" }));
      } catch (e) {
        setErroSdk(mensagemErro(e, "Erro carregando pagamento."));
      } finally {
        setCarregandoSdk(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function formatarNumero(v: string) {
    const d = v.replace(/\D/g, "").slice(0, 19);
    return d.replace(/(.{4})/g, "$1 ").trim();
  }
  function formatarValidade(v: string) {
    const d = v.replace(/\D/g, "").slice(0, 4);
    if (d.length <= 2) return d;
    return `${d.slice(0, 2)}/${d.slice(2)}`;
  }

  async function pagar() {
    if (!mp) return;
    setErro(null);
    const numeroLimpo = numero.replace(/\s/g, "");
    const [mm, aa] = validade.split("/");

    // Validações client-side para reduzir erros antes de enviar
    if (numeroLimpo.length < 13 || numeroLimpo.length > 19) {
      setErro("Número do cartão inválido.");
      return;
    }
    if (!luhnValido(numeroLimpo)) {
      setErro("Número do cartão inválido — confira os dígitos.");
      return;
    }
    if (!nome.trim() || nome.trim().length < 2) {
      setErro("Informe o nome como está impresso no cartão.");
      return;
    }
    if (!mm || !aa || mm.length !== 2 || (aa.length !== 2 && aa.length !== 4)) {
      setErro("Validade inválida. Use o formato MM/AA.");
      return;
    }
    const mesNum = Number(mm);
    const anoNum = aa.length === 2 ? 2000 + Number(aa) : Number(aa);
    if (!Number.isFinite(mesNum) || mesNum < 1 || mesNum > 12) {
      setErro("Mês da validade inválido.");
      return;
    }
    const hoje = new Date();
    const fimDoMes = new Date(anoNum, mesNum, 0, 23, 59, 59);
    if (fimDoMes.getTime() < hoje.getTime()) {
      setErro("Cartão vencido. Use outro cartão.");
      return;
    }
    if (cvv.length < 3 || cvv.length > 4) {
      setErro("CVV deve ter 3 ou 4 dígitos.");
      return;
    }

    setProcessando(true);
    try {
      // 1) Usa a bandeira já detectada, ou consulta na hora se ainda não veio
      let pm = bandeira;
      if (!pm) {
        const r = await mp.getPaymentMethods({ bin: numeroLimpo.slice(0, 8) });
        pm = r.results[0] ?? null;
      }
      if (!pm) throw new Error("Bandeira do cartão não reconhecida.");

      // 2) Tokeniza o cartão localmente
      const { id: token } = await mp.createCardToken({
        cardNumber: numeroLimpo,
        cardholderName: nome,
        cardExpirationMonth: mm,
        cardExpirationYear: aa.length === 2 ? `20${aa}` : aa,
        securityCode: cvv,
        identificationType: "CPF",
        identificationNumber: dados.cliente.cpf,
      });

      // 3) Envia ao servidor para criar pagamento
      const r = await fnCriar({
        data: {
          ...dados,
          cartao: {
            token,
            payment_method_id: pm.id,
            installments: parcelas,
            issuer_id: pm.issuer?.id != null ? String(pm.issuer.id) : null,
          },
        },
      });
      onPedidoCriado?.(r.pedido_id);
      if (r.status === "aprovado") {
        onCriado?.();
        onSucesso(r.pedido_id);
      } else if (r.status === "pendente") {
        onSucesso(r.pedido_id);
      } else {
        setErro("Pagamento recusado pela operadora. Tente outro cartão.");
      }
    } catch (e) {
      setErro(mensagemErro(e, "Erro ao processar cartão."));
    } finally {
      setProcessando(false);
    }
  }

  if (carregandoSdk) {
    return (
      <div className="rounded-xl border border-border/70 bg-muted/20 p-6 text-center text-sm">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
        <p className="mt-2 text-muted-foreground">Carregando módulo seguro…</p>
      </div>
    );
  }

  if (erroSdk) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {erroSdk}
        </div>
        <button onClick={onVoltar} className="text-sm text-primary underline">
          Escolher outro método
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        🔒 Seus dados são enviados criptografados diretamente ao Mercado Pago. O servidor da loja
        não armazena o número do cartão.
      </p>

      <label className="block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Número do cartão
        </span>
        <div className="relative">
          <input
            className="input pr-14"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="0000 0000 0000 0000"
            value={numero}
            disabled={processando}
            onChange={(e) => setNumero(formatarNumero(e.target.value))}
          />
          {bandeira?.secure_thumbnail || bandeira?.thumbnail ? (
            <img
              src={bandeira.secure_thumbnail || bandeira.thumbnail}
              alt={bandeira.name || bandeira.id}
              title={bandeira.name || bandeira.id}
              className="absolute right-3 top-1/2 h-6 w-9 -translate-y-1/2 object-contain"
            />
          ) : null}
        </div>
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Nome impresso no cartão
        </span>
        <input
          className="input uppercase"
          autoComplete="cc-name"
          placeholder="COMO ESTÁ NO CARTÃO"
          value={nome}
          disabled={processando}
          onChange={(e) => setNome(e.target.value.toUpperCase())}
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Validade
          </span>
          <input
            className="input"
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder="MM/AA"
            value={validade}
            disabled={processando}
            onChange={(e) => setValidade(formatarValidade(e.target.value))}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            CVV
          </span>
          <input
            className="input"
            inputMode="numeric"
            autoComplete="cc-csc"
            placeholder="123"
            maxLength={4}
            value={cvv}
            disabled={processando}
            onChange={(e) => setCvv(e.target.value.replace(/\D/g, ""))}
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Parcelas
        </span>
        <select
          className="input"
          value={parcelas}
          disabled={processando}
          onChange={(e) => setParcelas(Number(e.target.value))}
        >
          {opcoesParcelas.map((op) => (
            <option key={op.n} value={op.n}>
              {op.n}x de {formatBRL(op.valorParcela)}
              {op.temJuros ? ` (total ${formatBRL(op.total)} c/ juros)` : " sem juros"}
            </option>
          ))}
        </select>
        {opcoesParcelas.length === 1 && (
          <p className="mt-1 text-xs text-muted-foreground">
            Parcelamento disponível apenas para pedidos acima de {formatBRL(MIN_PARCELAMENTO_BRL)}.
          </p>
        )}
      </label>

      {erro && (
        <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {erro}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onVoltar}
          className="text-xs text-muted-foreground underline"
          disabled={processando}
        >
          ← Outro método
        </button>
        <button
          type="button"
          onClick={pagar}
          disabled={processando}
          className="hidden sm:inline-flex items-center justify-center gap-2 rounded-full bg-warm px-5 py-2.5 text-base font-bold text-white shadow-lg disabled:opacity-60"
        >
          {processando && <Loader2 className="h-4 w-4 animate-spin" />}
          {processando ? "Processando…" : `Pagar ${formatBRL(valorCobrado)}`}
        </button>
      </div>

      {/* Espaço para a barra fixa do mobile não cobrir o conteúdo */}
      <div className="h-20 sm:hidden" aria-hidden />

      {/* Barra de pagamento fixa no mobile */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 backdrop-blur sm:hidden">
        <button
          type="button"
          onClick={pagar}
          disabled={processando}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-warm px-5 py-3 text-sm font-bold text-white shadow-lg disabled:opacity-60"
        >
          {processando && <Loader2 className="h-4 w-4 animate-spin" />}
          {processando ? "Processando…" : `Pagar ${formatBRL(valorCobrado)}`}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Redirect (Checkout Pro) ---------------- */

function FluxoRedirect({
  dados,
  onCriado,
  onPedidoCriado,
  onVoltar,
}: {
  dados: DadosPedido;
  onCriado?: () => void;
  onPedidoCriado?: (pedidoId: string) => void;
  onVoltar: () => void;
}) {
  const fnIniciar = useServerFn(iniciarCheckoutMercadoPago);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const submissaoRef = useRef(false);

  async function abrir() {
    if (submissaoRef.current) return;
    submissaoRef.current = true;
    setCarregando(true);
    setErro(null);
    try {
      const r = await fnIniciar({ data: { ...dados, origin: window.location.origin } });
      onPedidoCriado?.(r.pedido_id);
      setUrl(r.checkout_url);
      try {
        if (window.top && window.top !== window.self) {
          window.top.location.href = r.checkout_url;
        } else {
          window.location.assign(r.checkout_url);
        }
      } catch {
        /* usuário clica no link */
      }
    } catch (e) {
      setErro(mensagemErro(e, "Erro ao iniciar pagamento."));
      submissaoRef.current = false;
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Você será levado ao site do Mercado Pago para escolher entre boleto, débito ou saldo MP.
      </p>
      {erro && (
        <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {erro}
        </div>
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-warm px-5 py-2.5 text-sm font-bold text-white shadow-lg"
        >
          <ExternalLink className="h-4 w-4" />
          Abrir Mercado Pago
        </a>
      )}
      <div className="flex items-center justify-between pt-2">
        <button
          onClick={onVoltar}
          disabled={carregando}
          className="text-xs text-muted-foreground underline disabled:opacity-50"
        >
          ← Outro método
        </button>
        <button
          type="button"
          onClick={abrir}
          disabled={carregando || !!url}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 font-semibold text-primary-foreground disabled:opacity-60"
        >
          {carregando && <Loader2 className="h-4 w-4 animate-spin" />}
          {url ? "Redirecionando…" : carregando ? "Iniciando…" : "Continuar"}
        </button>
      </div>
    </div>
  );
}
