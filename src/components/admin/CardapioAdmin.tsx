import { useMemo, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Star, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  atualizarPrato,
  atualizarProduto,
  criarPrato,
  criarProduto,
  duplicarPrato,
  excluirPrato,
  listarCardapioAdmin,
} from "@/lib/admin.functions";
import {
  gerarSlug,
  lerSelos,
  lerSobre,
  nomeDoProduto,
  opcaoDoProduto,
  SLUG_RE,
  type BlocoSobre,
  type PratoView,
} from "@/lib/cardapio";
import { SELOS, TODOS_OS_SELOS, type SeloId } from "@/lib/selos";
import { formatBRL } from "@/lib/format";
import { mensagemErro } from "@/lib/erros";
import { IconeMarca } from "@/components/IconeMarca";
import { CardPrato, DetalhesOpcao } from "@/components/Cardapio";

/**
 * Aba "Cardápio" do painel: pratos (o que aparece no cardápio e tem página
 * própria) e as opções de cada prato (os produtos: preço, estoque, foto,
 * ingredientes e selos). Prato fixo = uma opção sem nome de variação.
 */

type PratoRow = {
  id: string;
  slug: string;
  nome: string;
  categoria: string;
  resumo: string | null;
  imagem_url: string | null;
  sobre: unknown;
  rotulo_variacao: string | null;
  destaque: boolean;
  ordem: number;
  ativo: boolean;
};

type ProdutoRow = {
  id: string;
  nome: string;
  categoria: string;
  descricao: string | null;
  preco: number | string;
  estoque: number;
  gramatura_g: number | null;
  imagem_url: string | null;
  ativo: boolean;
  prato_id: string | null;
  variacao: string | null;
  ingredientes: string | null;
  selos: string[] | null;
  nota_oleos: string | null;
  sobre: unknown;
  ordem: number | null;
};

const inputCls = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const botaoCls =
  "rounded-md border border-input px-3 py-1 text-xs hover:bg-muted disabled:opacity-50";
const botaoPrimario =
  "rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";

function Field({
  label,
  dica,
  children,
  className = "",
}: {
  label: string;
  dica?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {dica && <span className="mt-1 block text-xs text-muted-foreground">{dica}</span>}
    </label>
  );
}

// ---------------------------------------------------------------------------
// Peças do formulário
// ---------------------------------------------------------------------------

function UploadImagem({ valor, onChange }: { valor: string; onChange: (url: string) => void }) {
  const [enviando, setEnviando] = useState(false);
  return (
    <div className="space-y-2">
      <input
        type="file"
        accept="image/*"
        disabled={enviando}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 5 * 1024 * 1024) {
            alert("Imagem muito grande. Limite: 5 MB.");
            return;
          }
          setEnviando(true);
          try {
            const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
            const path = `${crypto.randomUUID()}.${ext}`;
            const { error } = await supabase.storage.from("produtos").upload(path, file, {
              cacheControl: "31536000",
              upsert: false,
              contentType: file.type || undefined,
            });
            if (error) throw error;
            onChange(`/api/public/produtos-imagem?path=${encodeURIComponent(path)}`);
          } catch (err) {
            alert("Falha ao enviar imagem: " + (err instanceof Error ? err.message : String(err)));
          } finally {
            setEnviando(false);
          }
        }}
        className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-foreground disabled:opacity-50"
      />
      {enviando && <p className="text-xs text-muted-foreground">Enviando...</p>}
      <input
        type="text"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder="ou cole o endereço da imagem (https://… ou /pratos/…)"
        className={inputCls}
      />
      {valor ? (
        <div className="flex items-center gap-3">
          <img src={valor} alt="Prévia" className="h-20 w-28 rounded object-cover" />
          <button type="button" onClick={() => onChange("")} className={botaoCls}>
            Remover foto
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Sem foto, o site mostra o espaço “Foto em breve”.
        </p>
      )}
    </div>
  );
}

function EditorBlocos({
  blocos,
  onChange,
  sugestao,
}: {
  blocos: BlocoSobre[];
  onChange: (b: BlocoSobre[]) => void;
  sugestao: string;
}) {
  const atualizar = (i: number, campo: keyof BlocoSobre, v: string) =>
    onChange(blocos.map((b, j) => (j === i ? { ...b, [campo]: v } : b)));
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocos.length) return;
    const nova = [...blocos];
    [nova[i], nova[j]] = [nova[j]!, nova[i]!];
    onChange(nova);
  };
  return (
    <div className="space-y-3">
      {blocos.map((b, i) => (
        <div key={i} className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <input
              value={b.rotulo}
              onChange={(e) => atualizar(i, "rotulo", e.target.value)}
              placeholder={`Título (ex.: ${sugestao})`}
              className={inputCls}
              aria-label="Título do bloco"
            />
            <input
              value={b.destaque ?? ""}
              onChange={(e) => atualizar(i, "destaque", e.target.value)}
              placeholder="Frase em negrito (opcional)"
              className={inputCls}
              aria-label="Frase em negrito"
            />
          </div>
          <textarea
            value={b.texto}
            onChange={(e) => atualizar(i, "texto", e.target.value)}
            placeholder="Texto"
            rows={2}
            className={inputCls}
            aria-label="Texto do bloco"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => mover(i, -1)}
              className={botaoCls}
              aria-label="Subir"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => mover(i, 1)}
              className={botaoCls}
              aria-label="Descer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChange(blocos.filter((_, j) => j !== i))}
              className={`${botaoCls} text-destructive`}
            >
              Remover bloco
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...blocos, { rotulo: "", destaque: "", texto: "" }])}
        className={botaoCls}
      >
        + Adicionar bloco
      </button>
    </div>
  );
}

function SeletorSelos({ selos, onChange }: { selos: SeloId[]; onChange: (s: SeloId[]) => void }) {
  const alternar = (id: SeloId) =>
    onChange(TODOS_OS_SELOS.filter((s) => (s === id ? !selos.includes(id) : selos.includes(s))));
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TODOS_OS_SELOS.map((id) => {
          const marcado = selos.includes(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => alternar(id)}
              aria-pressed={marcado}
              className={`flex items-center gap-2 rounded-md border px-2 py-2 text-left text-xs transition ${
                marcado
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-input text-muted-foreground opacity-60 hover:opacity-100"
              }`}
            >
              <IconeMarca nome={`selo-${id}`} className="h-8 w-8 shrink-0 text-primary" />
              <span>{SELOS[id].texto}</span>
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => onChange([...TODOS_OS_SELOS])} className={botaoCls}>
          Marcar todos
        </button>
        <button type="button" onClick={() => onChange([])} className={botaoCls}>
          Desmarcar todos
        </button>
      </div>
    </div>
  );
}

/** Blocos sem título nem texto são descartados ao salvar; incompletos geram erro. */
function limparBlocos(blocos: BlocoSobre[]): { ok: true; blocos: BlocoSobre[] } | { ok: false } {
  const out: BlocoSobre[] = [];
  for (const b of blocos) {
    const rotulo = b.rotulo.trim();
    const texto = b.texto.trim();
    const destaque = b.destaque?.trim() || null;
    if (!rotulo && !texto && !destaque) continue;
    if (!rotulo || !texto) return { ok: false };
    out.push({ rotulo, destaque, texto });
  }
  return { ok: true, blocos: out };
}

// ---------------------------------------------------------------------------
// Formulário do prato
// ---------------------------------------------------------------------------

type FormPratoState = {
  id?: string;
  nome: string;
  slug: string;
  slugManual: boolean;
  categoria: string;
  resumo: string;
  imagem_url: string;
  sobre: BlocoSobre[];
  rotulo_variacao: string;
  destaque: boolean;
  ordem: string;
  ativo: boolean;
};

const pratoVazio = (ordem: number): FormPratoState => ({
  nome: "",
  slug: "",
  slugManual: false,
  categoria: "",
  resumo: "",
  imagem_url: "",
  sobre: [],
  rotulo_variacao: "",
  destaque: false,
  ordem: String(ordem),
  ativo: false,
});

function FormPrato({
  inicial,
  opcoes,
  categorias,
  onSalvo,
  onCancelar,
}: {
  inicial: FormPratoState;
  opcoes: ProdutoRow[];
  categorias: string[];
  onSalvo: () => void;
  onCancelar: () => void;
}) {
  const criarFn = useServerFn(criarPrato);
  const atualizarFn = useServerFn(atualizarPrato);
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = useMutation({
    mutationFn: async () => {
      const blocos = limparBlocos(f.sobre);
      if (!blocos.ok) throw new Error("Preencha título e texto de cada bloco (ou remova o bloco).");
      if (!SLUG_RE.test(f.slug)) {
        throw new Error("Endereço inválido: use letras minúsculas, números e hífens.");
      }
      const payload = {
        nome: f.nome.trim(),
        slug: f.slug,
        categoria: f.categoria.trim(),
        resumo: f.resumo.trim() || null,
        imagem_url: f.imagem_url.trim() || null,
        sobre: blocos.blocos,
        rotulo_variacao: f.rotulo_variacao.trim() || null,
        destaque: f.destaque,
        ordem: Number(f.ordem) || 0,
        ativo: f.ativo,
      };
      return f.id ? atualizarFn({ data: { id: f.id, ...payload } }) : criarFn({ data: payload });
    },
    onSuccess: onSalvo,
    onError: (e: Error) => setErro(mensagemErro(e)),
  });

  // Prévia do card do cardápio com o que está no formulário.
  const previa: PratoView = {
    id: f.id ?? "novo",
    slug: f.slug || "previa",
    nome: f.nome || "Nome do prato",
    categoria: f.categoria || "Categoria",
    resumo: f.resumo || null,
    imagem_url: f.imagem_url || null,
    sobre: f.sobre,
    rotuloVariacao: f.rotulo_variacao || null,
    destaque: f.destaque,
    opcoes: opcoes.length
      ? opcoes.map(opcaoDoProduto)
      : [
          {
            produtoId: "previa",
            variacao: null,
            nomeProduto: f.nome,
            preco: 0,
            estoque: 0,
            imagem_url: null,
            gramatura: null,
            ingredientes: null,
            selos: [],
            notaOleos: null,
            sobre: [],
          },
        ],
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErro(null);
        salvar.mutate();
      }}
      className="rounded-lg border border-border bg-card p-4 shadow-sm"
    >
      <h2 className="mb-4 text-lg font-semibold">{f.id ? "Editar prato" : "Novo prato"}</h2>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome do prato *">
            <input
              value={f.nome}
              onChange={(e) =>
                setF({
                  ...f,
                  nome: e.target.value,
                  slug: f.slugManual ? f.slug : gerarSlug(e.target.value),
                })
              }
              className={inputCls}
              required
            />
          </Field>
          <Field label="Categoria *" dica="Ex.: Massas, Carnes, Sopas. Vira um filtro no cardápio.">
            <input
              value={f.categoria}
              onChange={(e) => setF({ ...f, categoria: e.target.value })}
              list="categorias-cardapio"
              className={inputCls}
              required
            />
            <datalist id="categorias-cardapio">
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field
            label="Endereço da página *"
            dica={`carbodobem.com.br/prato/${f.slug || "…"}`}
            className="sm:col-span-2"
          >
            <input
              value={f.slug}
              onChange={(e) =>
                setF({ ...f, slug: gerarSlug(e.target.value) || "", slugManual: true })
              }
              className={inputCls}
              required
            />
          </Field>
          <Field
            label="Resumo"
            dica="Uma ou duas frases. Aparece no card do cardápio e na prévia do link no WhatsApp/Google."
            className="sm:col-span-2"
          >
            <textarea
              value={f.resumo}
              onChange={(e) => setF({ ...f, resumo: e.target.value })}
              rows={2}
              maxLength={300}
              className={inputCls}
            />
          </Field>
          <Field
            label="Foto do prato"
            dica="Foto principal (no Gnocchi, o nhoque sem molho). Sem ela, usa a foto da primeira opção."
            className="sm:col-span-2"
          >
            <UploadImagem
              valor={f.imagem_url}
              onChange={(url) => setF({ ...f, imagem_url: url })}
            />
          </Field>
          <Field
            label="Como chamar a escolha"
            dica='Para pratos com opções: "molho" mostra "Escolha o molho". Vazio: "opção".'
          >
            <input
              value={f.rotulo_variacao}
              onChange={(e) => setF({ ...f, rotulo_variacao: e.target.value })}
              placeholder="molho"
              className={inputCls}
            />
          </Field>
          <Field label="Ordem no cardápio" dica="Menor aparece primeiro.">
            <input
              type="number"
              min="0"
              step="1"
              value={f.ordem}
              onChange={(e) => setF({ ...f, ordem: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-medium">“Sobre o prato” — comum a todas as opções</p>
            <p className="mb-2 text-xs text-muted-foreground">
              Ex.: bloco “Principal” do Gnocchi. O texto de cada opção (ex.: o molho) fica na opção.
            </p>
            <EditorBlocos
              blocos={f.sobre}
              onChange={(sobre) => setF({ ...f, sobre })}
              sugestao="Principal"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.destaque}
              onChange={(e) => setF({ ...f, destaque: e.target.checked })}
            />
            Prato em destaque na página inicial (só um)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.ativo}
              onChange={(e) => setF({ ...f, ativo: e.target.checked })}
            />
            Ativo (aparece no site)
          </label>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Prévia no cardápio</p>
          <div className="pointer-events-none">
            <CardPrato prato={previa} />
          </div>
          {opcoes.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              O prato só aparece no site depois de ter ao menos uma opção ativa.
            </p>
          )}
        </div>
      </div>

      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={salvar.isPending} className={botaoPrimario}>
          {salvar.isPending ? "Salvando..." : f.id ? "Salvar prato" : "Criar prato"}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-md border border-input px-4 py-2 text-sm"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Formulário da opção (produto)
// ---------------------------------------------------------------------------

type FormOpcaoState = {
  id?: string;
  prato_id: string;
  variacao: string;
  preco: string;
  estoque: string;
  gramatura_g: string;
  imagem_url: string;
  ingredientes: string;
  selos: SeloId[];
  nota_oleos: string;
  sobre: BlocoSobre[];
  ordem: string;
  ativo: boolean;
};

const opcaoDeRow = (p: ProdutoRow): FormOpcaoState => ({
  id: p.id,
  prato_id: p.prato_id ?? "",
  variacao: p.variacao ?? "",
  preco: String(p.preco),
  estoque: String(p.estoque),
  gramatura_g: p.gramatura_g != null ? String(p.gramatura_g) : "",
  imagem_url: p.imagem_url ?? "",
  ingredientes: p.ingredientes ?? "",
  selos: lerSelos(p.selos),
  nota_oleos: p.nota_oleos ?? "",
  sobre: lerSobre(p.sobre),
  ordem: String(p.ordem ?? 0),
  ativo: p.ativo,
});

function FormOpcao({
  inicial,
  pratos,
  onSalvo,
  onCancelar,
}: {
  inicial: FormOpcaoState;
  pratos: PratoRow[];
  onSalvo: () => void;
  onCancelar: () => void;
}) {
  const criarFn = useServerFn(criarProduto);
  const atualizarFn = useServerFn(atualizarProduto);
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const prato = pratos.find((p) => p.id === f.prato_id);

  const salvar = useMutation({
    mutationFn: async () => {
      if (!prato) throw new Error("Escolha o prato desta opção.");
      const preco = Number(f.preco);
      const estoque = Number(f.estoque);
      if (!f.preco || Number.isNaN(preco) || preco < 0) throw new Error("Preço inválido.");
      if (Number.isNaN(estoque) || estoque < 0 || !Number.isInteger(estoque)) {
        throw new Error("Estoque inválido.");
      }
      const blocos = limparBlocos(f.sobre);
      if (!blocos.ok) throw new Error("Preencha título e texto de cada bloco (ou remova o bloco).");
      const payload = {
        nome: nomeDoProduto(prato.nome, f.variacao),
        categoria: prato.categoria,
        preco,
        estoque,
        gramatura_g: f.gramatura_g ? Number(f.gramatura_g) : null,
        imagem_url: f.imagem_url.trim() || null,
        ativo: f.ativo,
        prato_id: prato.id,
        variacao: f.variacao.trim() || null,
        ingredientes: f.ingredientes.trim() || null,
        selos: f.selos,
        nota_oleos: f.nota_oleos.trim() || null,
        sobre: blocos.blocos,
        ordem: Number(f.ordem) || 0,
      };
      return f.id ? atualizarFn({ data: { id: f.id, ...payload } }) : criarFn({ data: payload });
    },
    onSuccess: onSalvo,
    onError: (e: Error) => setErro(mensagemErro(e)),
  });

  const previaPrato: PratoView | null = prato
    ? {
        id: prato.id,
        slug: prato.slug,
        nome: prato.nome,
        categoria: prato.categoria,
        resumo: prato.resumo,
        imagem_url: prato.imagem_url,
        sobre: lerSobre(prato.sobre),
        rotuloVariacao: prato.rotulo_variacao,
        destaque: prato.destaque,
        opcoes: [],
      }
    : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErro(null);
        salvar.mutate();
      }}
      className="rounded-lg border border-border bg-card p-4 shadow-sm"
    >
      <h2 className="mb-1 text-lg font-semibold">{f.id ? "Editar opção" : "Nova opção"}</h2>
      <p className="mb-4 text-xs text-muted-foreground">
        Cada opção é o que vai para o carrinho. Prato fixo: uma opção só, com “Nome da opção” vazio.
      </p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Prato *">
            <select
              value={f.prato_id}
              onChange={(e) => setF({ ...f, prato_id: e.target.value })}
              className={inputCls}
              required
            >
              <option value="">Escolha…</option>
              {pratos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Nome da opção"
            dica={`Ex.: "Ragu italiano de carne moída". No carrinho: "${nomeDoProduto(prato?.nome ?? "Prato", f.variacao)}".`}
          >
            <input
              value={f.variacao}
              onChange={(e) => setF({ ...f, variacao: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Preço (R$) *">
            <input
              type="number"
              step="0.01"
              min="0"
              value={f.preco}
              onChange={(e) => setF({ ...f, preco: e.target.value })}
              className={inputCls}
              required
            />
          </Field>
          <Field label="Estoque *">
            <input
              type="number"
              step="1"
              min="0"
              value={f.estoque}
              onChange={(e) => setF({ ...f, estoque: e.target.value })}
              className={inputCls}
              required
            />
          </Field>
          <Field label="Gramatura (g)">
            <input
              type="number"
              step="1"
              min="0"
              value={f.gramatura_g}
              onChange={(e) => setF({ ...f, gramatura_g: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Ordem entre as opções" dica="Menor aparece primeiro.">
            <input
              type="number"
              step="1"
              min="0"
              value={f.ordem}
              onChange={(e) => setF({ ...f, ordem: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Foto desta opção" className="sm:col-span-2">
            <UploadImagem
              valor={f.imagem_url}
              onChange={(url) => setF({ ...f, imagem_url: url })}
            />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-medium">“Sobre o prato” — só desta opção</p>
            <p className="mb-2 text-xs text-muted-foreground">Ex.: bloco “Molho”.</p>
            <EditorBlocos
              blocos={f.sobre}
              onChange={(sobre) => setF({ ...f, sobre })}
              sugestao="Molho"
            />
          </div>
          <Field label="Ingredientes" className="sm:col-span-2">
            <textarea
              value={f.ingredientes}
              onChange={(e) => setF({ ...f, ingredientes: e.target.value })}
              rows={2}
              className={inputCls}
            />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium">Selos desta receita</p>
            <SeletorSelos selos={f.selos} onChange={(selos) => setF({ ...f, selos })} />
          </div>
          {f.selos.includes("sem-oleos-vegetais") && (
            <Field
              label="Nota do asterisco (óleos vegetais)"
              dica='Ex.: "*Apenas azeite de oliva extravirgem." Vazio: o selo aparece sem asterisco.'
              className="sm:col-span-2"
            >
              <input
                value={f.nota_oleos}
                onChange={(e) => setF({ ...f, nota_oleos: e.target.value })}
                className={inputCls}
              />
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={f.ativo}
              onChange={(e) => setF({ ...f, ativo: e.target.checked })}
            />
            Ativa (pode ser comprada)
          </label>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Prévia de “Sobre o prato”</p>
          <div className="rounded-lg border border-border p-3 text-sm text-muted-foreground">
            {previaPrato ? (
              <DetalhesOpcao
                prato={previaPrato}
                opcao={{
                  produtoId: "previa",
                  variacao: f.variacao || null,
                  nomeProduto: "",
                  preco: Number(f.preco) || 0,
                  estoque: 0,
                  imagem_url: null,
                  gramatura: f.gramatura_g ? Number(f.gramatura_g) : null,
                  ingredientes: f.ingredientes || null,
                  selos: f.selos,
                  notaOleos: f.nota_oleos || null,
                  sobre: f.sobre.filter((b) => b.rotulo && b.texto),
                }}
              />
            ) : (
              <p>Escolha o prato para ver a prévia.</p>
            )}
          </div>
        </div>
      </div>

      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={salvar.isPending} className={botaoPrimario}>
          {salvar.isPending ? "Salvando..." : f.id ? "Salvar opção" : "Criar opção"}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-md border border-input px-4 py-2 text-sm"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Aba
// ---------------------------------------------------------------------------

type Editando =
  | { tipo: "prato"; form: FormPratoState }
  | { tipo: "opcao"; form: FormOpcaoState }
  | null;

export function CardapioTab() {
  const listFn = useServerFn(listarCardapioAdmin);
  const atualizarPratoFn = useServerFn(atualizarPrato);
  const atualizarProdutoFn = useServerFn(atualizarProduto);
  const duplicarFn = useServerFn(duplicarPrato);
  const excluirFn = useServerFn(excluirPrato);
  const qc = useQueryClient();
  const [editando, setEditando] = useState<Editando>(null);
  const [erro, setErro] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["admin-cardapio"], queryFn: () => listFn() });
  const pratos = useMemo(() => (q.data?.pratos ?? []) as PratoRow[], [q.data]);
  const produtos = useMemo(() => (q.data?.produtos ?? []) as ProdutoRow[], [q.data]);
  const opcoesDe = useMemo(() => {
    const m = new Map<string, ProdutoRow[]>();
    for (const p of produtos) {
      if (!p.prato_id) continue;
      m.set(p.prato_id, [...(m.get(p.prato_id) ?? []), p]);
    }
    return m;
  }, [produtos]);
  const semPrato = produtos.filter((p) => !p.prato_id);
  const categorias = Array.from(new Set(pratos.map((p) => p.categoria)));

  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["admin-cardapio"] });
    qc.invalidateQueries({ queryKey: ["cardapio"] });
    qc.invalidateQueries({ queryKey: ["produtos"] });
  };
  const fecharERecarregar = () => {
    setEditando(null);
    recarregar();
  };

  const acao = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => {
      setErro(null);
      recarregar();
    },
    onError: (e: Error) => setErro(mensagemErro(e)),
  });

  const abrir = (e: Editando) => {
    setEditando(e);
    setErro(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const editarPrato = (p: PratoRow) =>
    abrir({
      tipo: "prato",
      form: {
        id: p.id,
        nome: p.nome,
        slug: p.slug,
        slugManual: true,
        categoria: p.categoria,
        resumo: p.resumo ?? "",
        imagem_url: p.imagem_url ?? "",
        sobre: lerSobre(p.sobre),
        rotulo_variacao: p.rotulo_variacao ?? "",
        destaque: p.destaque,
        ordem: String(p.ordem),
        ativo: p.ativo,
      },
    });

  const novaOpcao = (pratoId: string) => {
    const irmas = opcoesDe.get(pratoId) ?? [];
    const base = irmas[irmas.length - 1];
    abrir({
      tipo: "opcao",
      form: {
        prato_id: pratoId,
        variacao: "",
        preco: base ? String(base.preco) : "",
        estoque: "0",
        gramatura_g: base?.gramatura_g != null ? String(base.gramatura_g) : "",
        imagem_url: "",
        ingredientes: "",
        selos: base ? lerSelos(base.selos) : [...TODOS_OS_SELOS],
        nota_oleos: "",
        sobre: [],
        ordem: String(irmas.length + 1),
        ativo: true,
      },
    });
  };

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (q.error) {
    return (
      <p className="text-sm text-destructive">
        {mensagemErro(q.error as Error)} — se for a primeira vez, rode no Supabase a migração
        20261206120000_cardapio_pratos.sql.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {editando?.tipo === "prato" && (
        <FormPrato
          key={editando.form.id ?? "novo"}
          inicial={editando.form}
          opcoes={editando.form.id ? (opcoesDe.get(editando.form.id) ?? []) : []}
          categorias={categorias}
          onSalvo={fecharERecarregar}
          onCancelar={() => setEditando(null)}
        />
      )}
      {editando?.tipo === "opcao" && (
        <FormOpcao
          key={editando.form.id ?? `nova-${editando.form.prato_id}`}
          inicial={editando.form}
          pratos={pratos}
          onSalvo={fecharERecarregar}
          onCancelar={() => setEditando(null)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Pratos ({pratos.length})</h2>
        <button
          type="button"
          onClick={() =>
            abrir({ tipo: "prato", form: pratoVazio((pratos.at(-1)?.ordem ?? 0) + 1) })
          }
          className={`${botaoPrimario} inline-flex items-center gap-1.5`}
        >
          <Plus className="h-4 w-4" /> Novo prato
        </button>
      </div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}

      <div className="space-y-4">
        {pratos.map((p) => {
          const opcoes = opcoesDe.get(p.id) ?? [];
          const foto = p.imagem_url || opcoes.find((o) => o.imagem_url)?.imagem_url;
          const visivel = p.ativo && opcoes.some((o) => o.ativo);
          return (
            <div
              key={p.id}
              className={`rounded-lg border border-border bg-card shadow-sm ${!p.ativo ? "opacity-70" : ""}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  {foto ? (
                    <img src={foto} alt="" className="h-14 w-14 rounded object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded bg-muted text-[10px] text-muted-foreground">
                      sem foto
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {p.nome}
                      {p.destaque && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          <Star className="h-3 w-3" /> Destaque
                        </span>
                      )}
                      {!visivel && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                          {p.ativo ? "Fora do site: sem opção ativa" : "Inativo"}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.categoria} • ordem {p.ordem} • /prato/{p.slug}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {visivel && (
                    <a
                      href={`/prato/${p.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${botaoCls} inline-flex items-center gap-1`}
                    >
                      Ver página <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <button type="button" onClick={() => editarPrato(p)} className={botaoCls}>
                    Editar
                  </button>
                  <button type="button" onClick={() => novaOpcao(p.id)} className={botaoCls}>
                    + Opção
                  </button>
                  <button
                    type="button"
                    disabled={acao.isPending}
                    onClick={() => acao.mutate(() => duplicarFn({ data: { id: p.id } }))}
                    className={botaoCls}
                  >
                    Duplicar
                  </button>
                  <button
                    type="button"
                    disabled={acao.isPending}
                    onClick={() =>
                      acao.mutate(() => atualizarPratoFn({ data: { id: p.id, ativo: !p.ativo } }))
                    }
                    className={botaoCls}
                  >
                    {p.ativo ? "Desativar" : "Ativar"}
                  </button>
                  {opcoes.length === 0 && (
                    <button
                      type="button"
                      disabled={acao.isPending}
                      onClick={() => {
                        if (confirm(`Excluir o prato "${p.nome}"?`)) {
                          acao.mutate(() => excluirFn({ data: { id: p.id } }));
                        }
                      }}
                      className={`${botaoCls} text-destructive`}
                      aria-label="Excluir prato"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="border-t border-border bg-muted/30 px-3 py-2">
                {opcoes.length === 0 ? (
                  <p className="py-1 text-xs text-muted-foreground">
                    Nenhuma opção ainda. Clique em “+ Opção” para definir preço, estoque e foto.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {opcoes.map((o) => (
                      <li
                        key={o.id}
                        className={`flex flex-wrap items-center justify-between gap-2 py-2 ${!o.ativo ? "opacity-60" : ""}`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {o.imagem_url ? (
                            <img
                              src={o.imagem_url}
                              alt=""
                              className="h-9 w-9 rounded object-cover"
                            />
                          ) : (
                            <div className="h-9 w-9 rounded bg-muted" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm">
                              {o.variacao || (
                                <span className="italic">Prato fixo (sem variação)</span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatBRL(Number(o.preco))} • estoque {o.estoque}
                              {o.gramatura_g ? ` • ${o.gramatura_g} g` : ""} •{" "}
                              {lerSelos(o.selos).length} selos
                              {!o.ativo ? " • inativa" : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => abrir({ tipo: "opcao", form: opcaoDeRow(o) })}
                            className={botaoCls}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              abrir({
                                tipo: "opcao",
                                form: {
                                  ...opcaoDeRow(o),
                                  id: undefined,
                                  variacao: o.variacao ? `${o.variacao} (cópia)` : "",
                                  estoque: "0",
                                  ordem: String(opcoes.length + 1),
                                },
                              })
                            }
                            className={botaoCls}
                          >
                            Duplicar
                          </button>
                          <button
                            type="button"
                            disabled={acao.isPending}
                            onClick={() =>
                              acao.mutate(() =>
                                atualizarProdutoFn({ data: { id: o.id, ativo: !o.ativo } }),
                              )
                            }
                            className={botaoCls}
                          >
                            {o.ativo ? "Desativar" : "Ativar"}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          );
        })}
        {pratos.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum prato cadastrado. Clique em “Novo prato”.
          </p>
        )}
      </div>

      {semPrato.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Produtos fora do cardápio ({semPrato.length})</h2>
          <p className="text-xs text-muted-foreground">
            Produtos antigos sem prato não aparecem no cardápio. Edite e escolha um prato para
            incluí-los.
          </p>
          <ul className="space-y-2">
            {semPrato.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm"
              >
                <span>
                  {o.nome}{" "}
                  <span className="text-xs text-muted-foreground">
                    • {formatBRL(Number(o.preco))} • estoque {o.estoque}
                    {!o.ativo ? " • inativo" : ""}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => abrir({ tipo: "opcao", form: opcaoDeRow(o) })}
                  className={botaoCls}
                >
                  Editar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
