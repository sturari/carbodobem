import { HORAS_CANCELADO_VISIVEL, horasAteSumir, type AbaPedidos } from "@/lib/pedidos-admin";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  atualizarAreaAdmin,
  atualizarStatusPedido,
  criarAreaAdmin,
  listarAreasAdmin,
  listarPedidosAdmin,
  reembolsarPedido,
  sincronizarPedidoMP,
  verificarAdmin,
} from "@/lib/admin.functions";
import { formatBRL, formatCEP } from "@/lib/format";
import { mensagemErro } from "@/lib/erros";
import { ehRetirada } from "@/lib/retirada";
import { CardapioTab } from "@/components/admin/CardapioAdmin";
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

type Tab = "pedidos" | "entregues" | "cardapio" | "frete";

const TAB_LABEL: Record<Tab, string> = {
  pedidos: "Pedidos a entregar",
  entregues: "Entregues",
  cardapio: "Cardápio",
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
          {(["pedidos", "entregues", "cardapio", "frete"] as Tab[]).map((t) => (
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
        ) : tab === "cardapio" ? (
          <CardapioTab />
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
  const qc = useQueryClient();

  const pedidosQ = useQuery({
    queryKey: ["admin-pedidos", aba],
    queryFn: () => listFn({ data: { aba } }),
  });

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
        <p className="text-xs text-muted-foreground">
          Pedidos cancelados saem desta lista {HORAS_CANCELADO_VISIVEL} h depois do cancelamento
          (continuam salvos no banco). Pedidos marcados como entregues vão para a aba Entregues.
        </p>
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
