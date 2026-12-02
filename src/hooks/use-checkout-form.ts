import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { isCPFValido, onlyDigits } from "@/lib/format";
import { validarCEP } from "@/lib/cep.functions";
import { listaEmTexto } from "@/lib/frete";
import { mensagemErro } from "@/lib/erros";

export interface ClienteState {
  nome: string;
  telefone: string;
  email: string;
  cpf: string;
}

export type Verificacao =
  | { tipo: "ok"; area: string | null; taxa: number }
  | { tipo: "fora"; regioes: string[] }
  | { tipo: "erro"; texto: string };

export interface EnderecoState {
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

const enderecoVazio: EnderecoState = {
  cep: "",
  rua: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
};

/**
 * Concentra o estado e as validações de cada etapa do checkout.
 * Retorna `true` quando a etapa está válida (chamador avança), `false`
 * quando a validação falhou (a mensagem é gravada em `erro`).
 */
export function useCheckoutForm() {
  const [cliente, setCliente] = useState<ClienteState>({
    nome: "",
    telefone: "",
    email: "",
    cpf: "",
  });
  const [cpfInput, setCpfInput] = useState("");
  const [emailConfirm, setEmailConfirm] = useState("");
  const [cepInput, setCepInput] = useState("");
  const [taxaEntrega, setTaxaEntrega] = useState<number | null>(null);
  // Região de entrega encontrada para o CEP (ex.: "Águas Claras").
  const [areaEntrega, setAreaEntrega] = useState<string | null>(null);
  // Resultado do botão "Verificar" (etapa do CEP).
  const [verificacao, setVerificacao] = useState<Verificacao | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [endereco, setEndereco] = useState<EnderecoState>(enderecoVazio);
  const [horario, setHorario] = useState("");
  const [obs, setObs] = useState("");

  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const fnValidarCEP = useServerFn(validarCEP);

  function validarEtapa1({ exigirConfirmacaoEmail }: { exigirConfirmacaoEmail: boolean }): boolean {
    setErro(null);
    if (!cliente.nome || cliente.telefone.length < 14 || !/\S+@\S+/.test(cliente.email)) {
      setErro("Preencha nome, telefone válido e e-mail.");
      return false;
    }
    if (exigirConfirmacaoEmail && cliente.email.trim() !== emailConfirm.trim()) {
      setErro("Os e-mails informados não coincidem.");
      return false;
    }
    if (!isCPFValido(cpfInput)) {
      setErro("Informe um CPF válido — é exigido pelo Mercado Pago para gerar o Pix.");
      return false;
    }
    setCliente((p) => ({ ...p, cpf: onlyDigits(cpfInput) }));
    return true;
  }

  /**
   * Botão "Verificar": só consulta a área de entrega e mostra o resultado ao
   * lado do campo; não avança de etapa nem altera o endereço do pedido.
   */
  async function verificarCEP() {
    setErro(null);
    setVerificacao(null);
    const cepDigits = onlyDigits(cepInput);
    if (cepDigits.length !== 8) {
      setVerificacao({ tipo: "erro", texto: "Informe o CEP completo, com 8 números." });
      return;
    }
    setVerificando(true);
    try {
      const res = await fnValidarCEP({ data: { cep: cepDigits } });
      setVerificacao(
        res.atende
          ? { tipo: "ok", area: res.area ?? null, taxa: res.taxa_entrega }
          : { tipo: "fora", regioes: res.regioes },
      );
    } catch (e: unknown) {
      setVerificacao({
        tipo: "erro",
        texto: mensagemErro(e, "Não foi possível verificar agora. Tente novamente."),
      });
    } finally {
      setVerificando(false);
    }
  }

  async function executarEtapa2(): Promise<boolean> {
    setErro(null);
    setCarregando(true);
    try {
      const cepDigits = onlyDigits(cepInput);
      if (cepDigits.length !== 8) {
        setErro("Informe o CEP completo, com 8 números.");
        return false;
      }
      const res = await fnValidarCEP({ data: { cep: cepDigits } });
      if (!res.atende) {
        setTaxaEntrega(null);
        setAreaEntrega(null);
        setErro(
          res.regioes.length > 0
            ? `Puxa! Ainda não entregamos nesse CEP. Hoje atendemos ${listaEmTexto(res.regioes)}.`
            : "Puxa! Ainda não entregamos nesse CEP.",
        );
        return false;
      }
      setTaxaEntrega(res.taxa_entrega);
      setAreaEntrega(res.area ?? null);
      setEndereco((p) => ({
        ...p,
        cep: res.cep,
        rua: res.endereco?.rua ?? "",
        bairro: res.endereco?.bairro ?? "",
        cidade: res.endereco?.cidade ?? "",
        uf: res.endereco?.uf ?? "",
      }));
      return true;
    } catch (e: unknown) {
      setErro(mensagemErro(e, "Não foi possível validar o CEP agora. Tente novamente."));
      return false;
    } finally {
      setCarregando(false);
    }
  }

  function validarEtapa3(): boolean {
    setErro(null);
    if (
      !endereco.rua ||
      !endereco.numero ||
      !endereco.bairro ||
      !endereco.cidade ||
      endereco.uf.length !== 2
    ) {
      setErro("Preencha o endereço completo.");
      return false;
    }
    return true;
  }

  function validarEtapa4(): boolean {
    setErro(null);
    if (!horario) {
      setErro("Escolha um horário de entrega.");
      return false;
    }
    return true;
  }

  return {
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
    endereco,
    setEndereco,
    horario,
    setHorario,
    obs,
    setObs,
    erro,
    setErro,
    carregando,
    validarEtapa1,
    executarEtapa2,
    validarEtapa3,
    validarEtapa4,
  };
}
