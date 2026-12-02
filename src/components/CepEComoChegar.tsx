import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MapPinned } from "lucide-react";
import { IconeMarca } from "@/components/IconeMarca";
import { validarCEP } from "@/lib/cep.functions";
import { mensagemErro } from "@/lib/erros";
import { formatBRL, formatCEP, onlyDigits } from "@/lib/format";
import { listaEmTexto } from "@/lib/frete";
import { ENDERECO_LOJA_TEXTO, MAPA_LOJA_URL } from "@/lib/retirada";

type Resultado =
  | { tipo: "ok"; area: string | null; taxa: number }
  | { tipo: "fora"; regioes: string[] }
  | { tipo: "erro"; texto: string };

const estiloCartao =
  "flex h-full flex-col rounded-3xl border border-border bg-card p-6 shadow-[0_16px_36px_-22px_rgba(11,74,61,0.3)] md:p-7";
const estiloBotao =
  "inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow transition hover:opacity-90 disabled:opacity-60";

/** "Descubra se o Carbo do Bem já chega até o seu endereço" — consulta de CEP na home. */
export function ConsultaCep() {
  const fnValidar = useServerFn(validarCEP);
  const [cep, setCep] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  async function consultar(e: React.FormEvent) {
    e.preventDefault();
    const digitos = onlyDigits(cep);
    if (digitos.length !== 8) {
      setResultado({ tipo: "erro", texto: "Informe o CEP completo, com 8 números." });
      return;
    }
    setCarregando(true);
    setResultado(null);
    try {
      const r = await fnValidar({ data: { cep: digitos } });
      setResultado(
        r.atende
          ? { tipo: "ok", area: r.area ?? null, taxa: r.taxa_entrega }
          : { tipo: "fora", regioes: r.regioes },
      );
    } catch (err) {
      setResultado({
        tipo: "erro",
        texto: mensagemErro(err, "Não foi possível consultar agora. Tente novamente."),
      });
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className={estiloCartao}>
      <div className="flex items-center gap-4">
        <IconeMarca nome="busca-cep" className="h-14 w-14 shrink-0 text-primary" />
        <h3 className="font-display text-xl font-bold leading-snug text-primary md:text-2xl">
          Descubra se o Carbo do Bem já chega até o seu endereço
        </h3>
      </div>
      <form onSubmit={consultar} className="mt-5 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="cep-home" className="sr-only">
          CEP
        </label>
        <input
          id="cep-home"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          value={cep}
          onChange={(e) => {
            setCep(formatCEP(e.target.value));
            setResultado(null);
          }}
          className="input min-w-0 flex-1"
        />
        <button type="submit" disabled={carregando} className={estiloBotao}>
          {carregando && <Loader2 className="h-4 w-4 animate-spin" />}
          Consultar meu CEP
        </button>
      </form>
      {resultado && (
        <p
          role="status"
          className={`mt-3 rounded-xl px-3 py-2.5 text-sm ${
            resultado.tipo === "ok"
              ? "bg-secondary text-primary"
              : "bg-destructive/10 text-destructive"
          }`}
        >
          {resultado.tipo === "ok" &&
            `✔ Entregamos no seu CEP${resultado.area ? ` (${resultado.area})` : ""}. Taxa de entrega: ${formatBRL(resultado.taxa)}.`}
          {resultado.tipo === "fora" &&
            `Ainda não entregamos nesse CEP${
              resultado.regioes.length > 0
                ? ` — hoje atendemos ${listaEmTexto(resultado.regioes)}`
                : ""
            }. Você pode retirar na loja, sem taxa.`}
          {resultado.tipo === "erro" && resultado.texto}
        </p>
      )}
    </div>
  );
}

/** "Como chegar" — para quem vai retirar na loja. */
export function ComoChegar() {
  return (
    <div className={estiloCartao}>
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
          <MapPinned className="h-7 w-7" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">Como chegar</p>
          <h3 className="font-display text-xl font-bold leading-snug text-primary md:text-2xl">
            Vai retirar na loja?
          </h3>
        </div>
      </div>
      <p className="mt-4 text-base text-foreground">
        Agende seu pedido e clique abaixo para traçar a rota até o Carbo do Bem.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{ENDERECO_LOJA_TEXTO}</p>
      <div className="mt-auto pt-5">
        <a
          href={MAPA_LOJA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${estiloBotao} w-full sm:w-auto`}
        >
          <MapPinned className="h-4 w-4" aria-hidden="true" />
          Abrir no mapa
        </a>
      </div>
    </div>
  );
}
