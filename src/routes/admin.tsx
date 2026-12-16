import { HORAS_CANCELADO_VISIVEL, horasAteSumir, type AbaPedidos } from "@/lib/pedidos-admin";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  atualizarAreaAdmin,
  atualizarProduto,
  atualizarStatusPedido,
  criarAreaAdmin,
  criarProduto,
  listarAreasAdmin,
  listarPedidosAdmin,
  reenviarWhatsappPedido,
  verificarPagamentosPendentes,
  listarProdutosAdmin,
  reembolsarPedido,
  sincronizarPedidoMP,
  verificarAdmin,
} from "@/lib/admin.functions";
import { formatBRL, formatCEP } from "@/lib/format";
import { mensagemErro } from "@/lib/erros";
import { ehRetirada } from "@/lib/retirada";
import { ganhaFreteGratis, ganhaSacolaTermica, totalDePratos } from "@/lib/beneficios";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Admin — Painel" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminPage,
});

const STATUS_OPTIONS = [
  "pendente",
  "pagamento_confirmado",
  "em_preparo",
  "saiu_para_entrega",
  "entregue",
  "cancelado",
] as const;
type StatusPedido = (typeof STATUS_OPTIONS)[number];

const STATUS_LABEL: Record<StatusPedido, string> = {
  pendente: "Aguardando pagamento",
  pagamento_confirmado: "Pagamento confirmado",
  em_preparo: "Em preparo",
  saiu_para_entrega: "Saiu para entrega",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

type Tab = "pedidos" | "entregues" | "produtos" | "frete";

const TAB_LABEL: Record<Tab, string> = {
  pedidos: "Pedidos a entregar",
  entregues: "Entregues",
  produtos: "Produtos",
  frete: "Frete",
};

function AdminPage() {
  const navigate = useNavigate();
  const [checked, setChecked] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [tab, setTab] = useState<Tab>("pedidos");
  const verifyFn = useServerFn(verificarAdmin);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate({ to: "/auth", search: { redirect: "/admin" } });
        return;
      }
      try {
        const res = await verifyFn();
        if (cancelled) return;
        if (!res.isAdmin) {
          navigate({ to: "/" });
          return;
        }
        setAuthorized(true);
      } catch {
        navigate({ to: "/auth", search: { redirect: "/admin" } });
      } finally {
        if (!cancelled) setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate, verifyFn]);

  if (!checked) {
    return <div className="p-8 text-sm text-muted-foreground">Verificando acesso...</div>;
  }
  if (!authorized) return null;

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Painel administrativo</h1>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              navigate({ to: "/auth", search: { redirect: "/admin" } });
            }}
            className="rounded-md border border-input px-3 py-1.5 text-sm"
          >
            Sair
          </button>
        </div>

        <div className="mb-6 flex gap-2 border-b border-border">
          {(["pedidos", "entregues", "produtos", "frete"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                tab === t
                  ? "border-b-2 border-primary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>

        {tab === "pedidos" || tab === "entregues" ? (
          <PedidosTab key={tab} aba={tab === "entregues" ? "entregues" : "a_entregar"} />
        ) : tab === "produtos" ? (
          <ProdutosTab />
        ) : (
          <FreteTab />
        )}
      </div>
    </div>
  );
}

function PedidosTab({ aba }: { aba: AbaPedidos }) {
  const listFn = useServerFn(listarPedidosAdmin);
  const updateFn = useServerFn(atualizarStatusPedido);
  const refundFn = useServerFn(reembolsarPedido);
  const syncFn = useServerFn(sincronizarPedidoMP);
  const whatsFn = useServerFn(reenviarWhatsappPedido);
  const qc = useQueryClient();

  const pedidosQ = useQuery({
    queryKey: ["admin-pedidos", aba],
    queryFn: () => listFn({ data: { aba } }),
  });

  // Confere no Mercado Pago os pedidos ainda "aguardando pagamento": se o aviso
  // automático falhou, o pedido pago aparece aqui. Roda ao abrir a aba e no botão.
  const verificarFn = useServerFn(verificarPagamentosPendentes);
  const verificarMut = useMutation({
    mutationFn: () => verificarFn(),
    onSuccess: (res) => {
      if (res.atualizados > 0) qc.invalidateQueries({ queryKey: ["admin-pedidos"] });
    },
  });
  const verificarUmaVez = useRef(false);
  useEffect(() => {
    if (aba !== "a_entregar" || verificarUmaVez.current) return;
    verificarUmaVez.current = true;
    verificarMut.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba]);

  const mut = useMutation({
    mutationFn: (v: { pedido_id: string; status: StatusPedido }) => updateFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-pedidos"] }),
  });

  const refundMut = useMutation({
    mutationFn: (pedido_id: string) => refundFn({ data: { pedido_id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-pedidos"] });
      alert("Reembolso solicitado com sucesso no Mercado Pago.");
    },
    onError: (e: Error) => alert(mensagemErro(e)),
  });

  const whatsMut = useMutation({
    mutationFn: (pedido_id: string) => whatsFn({ data: { pedido_id } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["admin-pedidos"] });
      alert(res.enviado ? "WhatsApp reenviado." : `Não enviado: ${res.motivo}`);
    },
    onError: (e: Error) => alert(mensagemErro(e)),
  });

  const syncMut = useMutation({
    mutationFn: (pedido_id: string) => syncFn({ data: { pedido_id } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["admin-pedidos"] });
      alert(`Status sincronizado com o Mercado Pago: ${res.status}`);
    },
    onError: (e: Error) => alert(mensagemErro(e)),
  });

  if (pedidosQ.isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (pedidosQ.error)
    return <p className="text-sm text-destructive">{(pedidosQ.error as Error).message}</p>;

  return (
    <div className="space-y-4">
      {aba === "a_entregar" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            Pedidos cancelados saem desta lista {HORAS_CANCELADO_VISIVEL} h depois do cancelamento
            (continuam salvos no banco). Pedidos marcados como entregues vão para a aba Entregues.
          </p>
          <button
            type="button"
            disabled={verificarMut.isPending}
            onClick={() => verificarMut.mutate()}
            className="rounded-md border border-input px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
            title="Confere no Mercado Pago os pedidos aguardando pagamento"
          >
            {verificarMut.isPending ? "Verificando..." : "Verificar pagamentos"}
          </button>
          {verificarMut.data && !verificarMut.isPending && (
            <span className="text-xs text-muted-foreground">
              {verificarMut.data.atualizados > 0
                ? `${verificarMut.data.atualizados} pedido(s) confirmado(s).`
                : "Nenhum pagamento novo."}
            </span>
          )}
          {verificarMut.isError && (
            <span className="text-xs text-destructive">{mensagemErro(verificarMut.error)}</span>
          )}
        </div>
      )}
      {(pedidosQ.data ?? []).map((p: any) => (
        <article key={p.id} className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground">
                #{p.id.slice(0, 8)} • {new Date(p.created_at).toLocaleString("pt-BR")}
              </p>
              <p className="font-medium">
                {p.clientes?.nome} — {p.clientes?.telefone}
              </p>
              <p className="text-sm text-muted-foreground">{p.clientes?.email}</p>
              {p.status === "cancelado" && (
                <p className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                  Cancelado · sai da lista em {Math.max(1, horasAteSumir(p.updated_at))} h
                </p>
              )}
              {p.status === "entregue" && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Última atualização: {new Date(p.updated_at).toLocaleString("pt-BR")}
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold">{formatBRL(Number(p.valor_total))}</p>
              {p.cupom_codigo && (
                <p className="text-xs font-medium text-primary">
                  Cupom {p.cupom_codigo}: −{formatBRL(Number(p.desconto ?? 0))}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                {ehRetirada(p.observacoes) ? "Retirada" : "Entrega"}:{" "}
                {new Date(p.horario_entrega).toLocaleString("pt-BR")}
              </p>
            </div>
          </header>

          <div className="mb-3 text-sm">
            <p>
              {p.enderecos?.rua}, {p.enderecos?.numero}
              {p.enderecos?.complemento ? ` — ${p.enderecos.complemento}` : ""} •{" "}
              {p.enderecos?.bairro} • CEP {p.enderecos?.cep}
            </p>
          </div>

          <ul className="mb-3 space-y-1 text-sm">
            {(p.itens_pedido ?? []).map((it: any, i: number) => (
              <li key={i}>
                {it.quantidade}× {it.produtos?.nome} — {formatBRL(Number(it.preco_unitario))}
              </li>
            ))}
          </ul>
          {ehRetirada(p.observacoes) && (
            <p className="mb-3 mr-2 inline-block rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
              Retirada na loja (não enviar)
            </p>
          )}
          {ganhaSacolaTermica(totalDePratos(p.itens_pedido ?? [])) && (
            <p className="mb-3 inline-block rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">
              Enviar com sacola térmica
              {ganhaFreteGratis(totalDePratos(p.itens_pedido ?? [])) ? " · frete grátis" : ""}
            </p>
          )}

          {p.observacoes && (
            <p className="mb-3 rounded-md bg-muted/50 p-2 text-sm">
              <span className="font-medium">Obs:</span> {p.observacoes}
            </p>
          )}

          <StatusWhatsapp
            pedido={p}
            reenviando={whatsMut.isPending && whatsMut.variables === p.id}
            onReenviar={() => whatsMut.mutate(p.id)}
          />

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Status:</span>
            <select
              value={p.status}
              disabled={mut.isPending}
              onChange={(e) =>
                mut.mutate({
                  pedido_id: p.id,
                  status: e.target.value as StatusPedido,
                })
              }
              className="rounded-md border border-input bg-background px-2 py-1 text-sm"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            {p.mercadopago_payment_id && (
              <>
                <span className="text-xs text-muted-foreground">
                  MP: {p.mercadopago_payment_id}
                </span>
                <button
                  type="button"
                  disabled={syncMut.isPending}
                  onClick={() => syncMut.mutate(p.id)}
                  className="rounded-md border border-input px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                  title="Consultar status atual no Mercado Pago"
                >
                  {syncMut.isPending && syncMut.variables === p.id
                    ? "Sincronizando..."
                    : "Sincronizar MP"}
                </button>
                {p.status !== "cancelado" && (
                  <button
                    type="button"
                    disabled={refundMut.isPending}
                    onClick={() => {
                      if (
                        confirm(
                          `Reembolsar integralmente o pedido #${p.id.slice(0, 8)} no Mercado Pago? Esta ação não pode ser desfeita.`,
                        )
                      ) {
                        refundMut.mutate(p.id);
                      }
                    }}
                    className="rounded-md border border-destructive/50 bg-destructive/10 px-2 py-1 text-xs text-destructive hover:bg-destructive/20 disabled:opacity-50"
                  >
                    {refundMut.isPending && refundMut.variables === p.id
                      ? "Reembolsando..."
                      : "Reembolsar"}
                  </button>
                )}
              </>
            )}
          </div>
        </article>
      ))}
      {pedidosQ.data && pedidosQ.data.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {aba === "entregues" ? "Nenhum pedido entregue ainda." : "Nenhum pedido a entregar."}
        </p>
      )}
    </div>
  );
}

const WHATS_LABEL: Record<string, { texto: string; tom: string }> = {
  enviando: { texto: "enviando…", tom: "text-muted-foreground" },
  enviado: { texto: "✓ enviado", tom: "text-muted-foreground" },
  entregue: { texto: "✓✓ entregue", tom: "text-primary" },
  lido: { texto: "✓✓ lido", tom: "text-primary" },
  falhou: { texto: "⚠ falhou", tom: "text-destructive" },
};

/** Confirmação pelo WhatsApp: se o cliente aceitou e como está o envio. */
function StatusWhatsapp({
  pedido,
  reenviando,
  onReenviar,
}: {
  pedido: any;
  reenviando: boolean;
  onReenviar: () => void;
}) {
  if (!pedido.whatsapp_optin) {
    return (
      <p className="mb-3 text-xs text-muted-foreground">WhatsApp: cliente não quis receber.</p>
    );
  }
  const envio = (pedido.whatsapp_envios ?? []).find((e: any) => e.evento === "confirmacao");
  const info = envio ? WHATS_LABEL[envio.status] : null;
  const podeReenviar = !envio || envio.status === "falhou" || envio.status === "enviando";
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground">WhatsApp (confirmação):</span>
      <span className={`font-semibold ${info?.tom ?? "text-muted-foreground"}`}>
        {info?.texto ?? "não enviado"}
      </span>
      {envio?.erro && <span className="text-destructive">({envio.erro})</span>}
      {podeReenviar && pedido.status !== "cancelado" && (
        <button
          type="button"
          disabled={reenviando}
          onClick={onReenviar}
          className="rounded-md border border-input px-2 py-0.5 hover:bg-muted disabled:opacity-50"
        >
          {reenviando ? "Enviando..." : envio ? "Reenviar" : "Enviar"}
        </button>
      )}
    </div>
  );
}

type ProdutoForm = {
  id?: string;
  nome: string;
  categoria: string;
  descricao: string;
  preco: string;
  estoque: string;
  gramatura_g: string;
  imagem_url: string;
  ativo: boolean;
};

const emptyForm: ProdutoForm = {
  nome: "",
  categoria: "",
  descricao: "",
  preco: "",
  estoque: "0",
  gramatura_g: "",
  imagem_url: "",
  ativo: true,
};

function ProdutosTab() {
  const listFn = useServerFn(listarProdutosAdmin);
  const createFn = useServerFn(criarProduto);
  const updateFn = useServerFn(atualizarProduto);
  const qc = useQueryClient();

  const [form, setForm] = useState<ProdutoForm>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const produtosQ = useQuery({
    queryKey: ["admin-produtos"],
    queryFn: () => listFn(),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin-produtos"] });
    qc.invalidateQueries({ queryKey: ["produtos"] });
  };

  const createMut = useMutation({
    mutationFn: (payload: any) => createFn({ data: payload }),
    onSuccess: () => {
      invalidate();
      setForm(emptyForm);
      setEditing(null);
      setErr(null);
    },
    onError: (e: Error) => setErr(mensagemErro(e)),
  });

  const updateMut = useMutation({
    mutationFn: (payload: any) => updateFn({ data: payload }),
    onSuccess: () => {
      invalidate();
      setForm(emptyForm);
      setEditing(null);
      setErr(null);
    },
    onError: (e: Error) => setErr(mensagemErro(e)),
  });

  const toggleAtivoMut = useMutation({
    mutationFn: (p: { id: string; ativo: boolean }) => updateFn({ data: p }),
    onSuccess: invalidate,
  });

  const startEdit = (p: any) => {
    setEditing(p.id);
    setForm({
      id: p.id,
      nome: p.nome,
      categoria: p.categoria,
      descricao: p.descricao ?? "",
      preco: String(p.preco),
      estoque: String(p.estoque),
      gramatura_g: p.gramatura_g != null ? String(p.gramatura_g) : "",
      imagem_url: p.imagem_url ?? "",
      ativo: p.ativo,
    });
    setErr(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditing(null);
    setForm(emptyForm);
    setErr(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const preco = Number(form.preco);
    const estoque = Number(form.estoque);
    const gramatura = form.gramatura_g ? Number(form.gramatura_g) : null;
    if (!form.nome.trim() || !form.categoria.trim()) {
      setErr("Nome e categoria são obrigatórios.");
      return;
    }
    if (Number.isNaN(preco) || preco < 0) {
      setErr("Preço inválido.");
      return;
    }
    if (Number.isNaN(estoque) || estoque < 0) {
      setErr("Estoque inválido.");
      return;
    }
    const payload: any = {
      nome: form.nome.trim(),
      categoria: form.categoria.trim(),
      descricao: form.descricao.trim() || null,
      preco,
      estoque,
      gramatura_g: gramatura,
      imagem_url: form.imagem_url.trim() || null,
      ativo: form.ativo,
    };
    if (editing) {
      updateMut.mutate({ id: editing, ...payload });
    } else {
      createMut.mutate(payload);
    }
  };

  if (produtosQ.isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (produtosQ.error)
    return <p className="text-sm text-destructive">{(produtosQ.error as Error).message}</p>;

  const submitting = createMut.isPending || updateMut.isPending;

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold">
          {editing ? "Editar produto" : "Novo produto"}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome *">
            <input
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              className={inputCls}
              required
            />
          </Field>
          <Field label="Categoria *">
            <input
              value={form.categoria}
              onChange={(e) => setForm({ ...form, categoria: e.target.value })}
              className={inputCls}
              required
            />
          </Field>
          <Field label="Preço (R$) *">
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.preco}
              onChange={(e) => setForm({ ...form, preco: e.target.value })}
              className={inputCls}
              required
            />
          </Field>
          <Field label="Estoque *">
            <input
              type="number"
              step="1"
              min="0"
              value={form.estoque}
              onChange={(e) => setForm({ ...form, estoque: e.target.value })}
              className={inputCls}
              required
            />
          </Field>
          <Field label="Gramatura (g)">
            <input
              type="number"
              step="1"
              min="0"
              value={form.gramatura_g}
              onChange={(e) => setForm({ ...form, gramatura_g: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Imagem do produto" className="sm:col-span-2">
            <div className="space-y-2">
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > 5 * 1024 * 1024) {
                    alert("Imagem muito grande. Limite: 5 MB.");
                    return;
                  }
                  setUploading(true);
                  try {
                    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
                    const path = `${crypto.randomUUID()}.${ext}`;
                    const { error: upErr } = await supabase.storage
                      .from("produtos")
                      .upload(path, file, {
                        cacheControl: "31536000",
                        upsert: false,
                        contentType: file.type || undefined,
                      });
                    if (upErr) throw upErr;
                    const publicPath = `/api/public/produtos-imagem?path=${encodeURIComponent(path)}`;
                    setForm((f) => ({ ...f, imagem_url: publicPath }));
                  } catch (err) {
                    alert(
                      "Falha ao enviar imagem: " +
                        (err instanceof Error ? err.message : String(err)),
                    );
                  } finally {
                    setUploading(false);
                  }
                }}
                disabled={uploading}
                className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-foreground disabled:opacity-50"
              />
              {uploading && <p className="text-xs text-muted-foreground">Enviando...</p>}
              <input
                type="text"
                value={form.imagem_url}
                onChange={(e) => setForm({ ...form, imagem_url: e.target.value })}
                placeholder="ou cole uma URL https://..."
                className={inputCls}
              />
              {form.imagem_url && (
                <img
                  src={form.imagem_url}
                  alt="Prévia"
                  className="h-24 w-24 rounded object-cover"
                />
              )}
            </div>
          </Field>
          <Field label="Descrição" className="sm:col-span-2">
            <textarea
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              rows={3}
              className={inputCls}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={form.ativo}
              onChange={(e) => setForm({ ...form, ativo: e.target.checked })}
            />
            Ativo (visível na loja)
          </label>
        </div>

        {err && <p className="mt-3 text-sm text-destructive">{err}</p>}

        <div className="mt-4 flex gap-2">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {submitting ? "Salvando..." : editing ? "Salvar alterações" : "Criar produto"}
          </button>
          {editing && (
            <button
              type="button"
              onClick={cancelEdit}
              className="rounded-md border border-input px-4 py-2 text-sm"
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      <div className="space-y-2">
        <h2 className="text-lg font-semibold">Produtos ({produtosQ.data?.length ?? 0})</h2>
        <div className="space-y-2">
          {(produtosQ.data ?? []).map((p: any) => (
            <div
              key={p.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 shadow-sm ${
                !p.ativo ? "opacity-60" : ""
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                {p.imagem_url ? (
                  <img src={p.imagem_url} alt={p.nome} className="h-12 w-12 rounded object-cover" />
                ) : (
                  <div className="h-12 w-12 rounded bg-muted" />
                )}
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.categoria} • {formatBRL(Number(p.preco))} • estoque {p.estoque}
                    {p.gramatura_g ? ` • ${p.gramatura_g}g` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => startEdit(p)}
                  className="rounded-md border border-input px-3 py-1 text-xs"
                >
                  Editar
                </button>
                <button
                  onClick={() => toggleAtivoMut.mutate({ id: p.id, ativo: !p.ativo })}
                  disabled={toggleAtivoMut.isPending}
                  className="rounded-md border border-input px-3 py-1 text-xs"
                >
                  {p.ativo ? "Desativar" : "Ativar"}
                </button>
              </div>
            </div>
          ))}
          {produtosQ.data && produtosQ.data.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum produto cadastrado.</p>
          )}
        </div>
      </div>
    </div>
  );
}

const inputCls = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

// ============ ABA FRETE ============

type AreaRow = {
  id: string;
  regiao: string | null;
  descricao: string | null;
  cep_inicio: string;
  cep_fim: string;
  taxa_entrega: number | string;
  ativo: boolean;
};

function FreteTab() {
  const listFn = useServerFn(listarAreasAdmin);
  const updateFn = useServerFn(atualizarAreaAdmin);
  const createFn = useServerFn(criarAreaAdmin);
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  // Valores digitados e ainda não salvos, por faixa.
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const [nova, setNova] = useState({ regiao: "", cep_inicio: "", cep_fim: "", taxa: "" });

  const areasQ = useQuery({ queryKey: ["admin-areas"], queryFn: () => listFn() });
  const areas = (areasQ.data ?? []) as AreaRow[];
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-areas"] });

  const updateMut = useMutation({
    mutationFn: (p: { id: string; taxa_entrega?: number; ativo?: boolean }) =>
      updateFn({ data: p }),
    onSuccess: (_r, vars) => {
      setErr(null);
      setRascunho((r) => {
        const { [vars.id]: _descartado, ...resto } = r;
        return resto;
      });
      refresh();
    },
    onError: (e: Error) => setErr(mensagemErro(e)),
  });

  const createMut = useMutation({
    mutationFn: (p: any) => createFn({ data: p }),
    onSuccess: () => {
      setErr(null);
      setNova({ regiao: "", cep_inicio: "", cep_fim: "", taxa: "" });
      refresh();
    },
    onError: (e: Error) => setErr(mensagemErro(e)),
  });

  const salvarTaxa = (a: AreaRow) => {
    const valor = Number((rascunho[a.id] ?? "").replace(",", "."));
    if (!Number.isFinite(valor) || valor < 0) {
      setErr("Informe um valor de frete válido (ex.: 20 ou 20,50).");
      return;
    }
    updateMut.mutate({ id: a.id, taxa_entrega: valor });
  };

  const adicionar = (e: React.FormEvent) => {
    e.preventDefault();
    const taxa = Number(nova.taxa.replace(",", "."));
    if (!Number.isFinite(taxa) || nova.taxa.trim() === "") {
      setErr("Informe o valor do frete (ex.: 20 ou 20,50).");
      return;
    }
    createMut.mutate({
      regiao: nova.regiao,
      cep_inicio: nova.cep_inicio,
      cep_fim: nova.cep_fim,
      taxa_entrega: taxa,
      ativo: true,
    });
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        O frete é cobrado pela região do CEP de entrega. Se um CEP couber em mais de uma faixa, vale
        a faixa mais estreita. CEPs fora de qualquer faixa ativa não são atendidos.
      </p>

      {err && (
        <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Região</th>
              <th className="px-3 py-2">Faixa de CEP</th>
              <th className="px-3 py-2">Frete (R$)</th>
              <th className="px-3 py-2">Ativa</th>
            </tr>
          </thead>
          <tbody>
            {areasQ.isLoading && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                  Carregando...
                </td>
              </tr>
            )}
            {areas.map((a) => {
              const editado = rascunho[a.id] !== undefined;
              return (
                <tr key={a.id} className={`border-t border-border ${a.ativo ? "" : "opacity-50"}`}>
                  <td className="px-3 py-2 font-medium">
                    {a.regiao || a.descricao}
                    {a.descricao && a.regiao && a.descricao !== a.regiao && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {a.descricao}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    {formatCEP(a.cep_inicio)} a {formatCEP(a.cep_fim)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <input
                        inputMode="decimal"
                        aria-label={`Frete de ${a.regiao || a.descricao}`}
                        className="w-24 rounded-md border border-input bg-background px-2 py-1"
                        value={
                          rascunho[a.id] ??
                          String(Number(a.taxa_entrega).toFixed(2)).replace(".", ",")
                        }
                        onChange={(e) => setRascunho((r) => ({ ...r, [a.id]: e.target.value }))}
                      />
                      {editado && (
                        <button
                          type="button"
                          onClick={() => salvarTaxa(a)}
                          disabled={updateMut.isPending}
                          className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                        >
                          Salvar
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Faixa ${a.regiao || a.descricao} ativa`}
                      checked={a.ativo}
                      disabled={updateMut.isPending}
                      onChange={(e) => updateMut.mutate({ id: a.id, ativo: e.target.checked })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <form onSubmit={adicionar} className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="font-semibold">Nova faixa</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            placeholder="Região (ex.: Taguatinga)"
            className="rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            value={nova.regiao}
            onChange={(e) => setNova({ ...nova, regiao: e.target.value })}
          />
          <input
            placeholder="CEP inicial"
            inputMode="numeric"
            className="rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            value={nova.cep_inicio}
            onChange={(e) => setNova({ ...nova, cep_inicio: formatCEP(e.target.value) })}
          />
          <input
            placeholder="CEP final"
            inputMode="numeric"
            className="rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            value={nova.cep_fim}
            onChange={(e) => setNova({ ...nova, cep_fim: formatCEP(e.target.value) })}
          />
          <input
            placeholder="Frete (R$)"
            inputMode="decimal"
            className="rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            value={nova.taxa}
            onChange={(e) => setNova({ ...nova, taxa: e.target.value })}
          />
        </div>
        <button
          type="submit"
          disabled={createMut.isPending}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {createMut.isPending ? "Adicionando..." : "Adicionar faixa"}
        </button>
      </form>
    </div>
  );
}
