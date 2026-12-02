import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, TicketPercent, X } from "lucide-react";
import { validarCupom } from "@/lib/mercadopago.functions";
import { mensagemErro } from "@/lib/erros";
import { formatBRL } from "@/lib/format";

export type CupomUI = { codigo: string; percentual: number };

/**
 * Campo "Cupom de desconto" da etapa de pagamento. Só mostra a prévia: o
 * servidor confere de novo (incluindo a regra de primeira compra) ao criar
 * o pedido.
 */
export function CampoCupom({
  cupom,
  desconto,
  bloqueado,
  dados,
  onChange,
}: {
  cupom: CupomUI | null;
  desconto: number;
  /** true depois que um pagamento foi gerado: o pedido já tem o valor fixado. */
  bloqueado: boolean;
  dados: {
    cliente: { email: string; telefone: string; cpf: string };
    itens: Array<{ produto_id: string; quantidade: number }>;
  };
  onChange: (c: CupomUI | null) => void;
}) {
  const fnValidar = useServerFn(validarCupom);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function aplicar(e: React.FormEvent) {
    e.preventDefault();
    if (!codigo.trim()) {
      setErro("Digite o código do cupom.");
      return;
    }
    setErro(null);
    setCarregando(true);
    try {
      const r = await fnValidar({
        data: { codigo, cliente: dados.cliente, itens: dados.itens },
      });
      if (!r.ok) {
        setErro(r.motivo);
        return;
      }
      onChange({ codigo: r.codigo, percentual: r.percentual });
      setCodigo("");
    } catch (err) {
      setErro(mensagemErro(err, "Não foi possível validar o cupom agora."));
    } finally {
      setCarregando(false);
    }
  }

  if (cupom) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-primary/50 bg-secondary px-3 py-2.5 text-sm">
        <span className="flex items-center gap-2 text-primary">
          <TicketPercent className="h-4 w-4 shrink-0" />
          <span>
            Cupom <strong>{cupom.codigo}</strong> aplicado: {cupom.percentual}% de desconto
            {desconto > 0 && <> (−{formatBRL(desconto)})</>}
          </span>
        </span>
        {!bloqueado && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Remover cupom"
            title="Remover cupom"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }

  if (bloqueado) return null;

  return (
    <form onSubmit={aplicar} className="space-y-1.5">
      <label
        htmlFor="cupom"
        className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground"
      >
        Cupom de desconto
      </label>
      <div className="flex gap-2">
        <input
          id="cupom"
          className="input flex-1 uppercase placeholder:normal-case"
          placeholder="Digite seu cupom"
          autoComplete="off"
          value={codigo}
          onChange={(e) => {
            setCodigo(e.target.value.toUpperCase());
            setErro(null);
          }}
        />
        <button
          type="submit"
          disabled={carregando}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-primary px-4 text-sm font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
        >
          {carregando && <Loader2 className="h-4 w-4 animate-spin" />}
          Aplicar
        </button>
      </div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
    </form>
  );
}
