/**
 * Converte erros técnicos em mensagens que o cliente entende.
 *
 * As server functions validam a entrada com zod; quando a validação falha, o
 * `message` do erro é um JSON cru com a lista de problemas (ex.:
 * `[{"code":"too_small","path":["cep"],...}]`). Aqui esse JSON vira uma frase.
 */

type ProblemaZod = {
  code?: string;
  message?: string;
  path?: Array<string | number>;
  minimum?: number;
  maximum?: number;
  exact?: boolean;
  validation?: string;
  type?: string;
};

const CAMPOS: Record<string, string> = {
  cep: "CEP",
  cpf: "CPF",
  nome: "nome",
  telefone: "telefone",
  email: "e-mail",
  rua: "rua",
  numero: "número",
  bairro: "bairro",
  cidade: "cidade",
  uf: "UF",
  horario_entrega: "horário de entrega",
  itens: "itens do pedido",
  quantidade: "quantidade",
  cartao: "dados do cartão",
  token: "dados do cartão",
  payment_method_id: "bandeira do cartão",
  installments: "parcelas",
};

const GENERICA = "Confira os dados informados e tente novamente.";

function nomeDoCampo(path: ProblemaZod["path"]): string | null {
  if (!path?.length) return null;
  for (let i = path.length - 1; i >= 0; i--) {
    const chave = String(path[i]);
    if (CAMPOS[chave]) return CAMPOS[chave];
  }
  return null;
}

function descreverProblema(p: ProblemaZod): string {
  // Mensagens já escritas em português nos schemas (começam com maiúscula e
  // não são os textos padrão do zod em inglês) são usadas como estão.
  if (p.message && !/^(String|Number|Invalid|Required|Expected|Array)\b/.test(p.message)) {
    return p.message;
  }
  const campo = nomeDoCampo(p.path);
  const alvo = campo ?? "um dos campos";
  if (p.validation === "email") return "Informe um e-mail válido.";
  if (p.code === "too_small" && p.exact && p.minimum) {
    return `O campo ${alvo} deve ter ${p.minimum} dígitos.`;
  }
  if (p.code === "too_small")
    return `Preencha ${campo ? `o campo ${campo}` : "todos os campos obrigatórios"}.`;
  if (p.code === "too_big") return `O campo ${alvo} está longo demais.`;
  if (p.code === "invalid_type")
    return `Preencha ${campo ? `o campo ${campo}` : "todos os campos obrigatórios"}.`;
  return campo ? `Confira o campo ${campo}.` : GENERICA;
}

/** Texto seguro para mostrar ao cliente a partir de qualquer erro capturado. */
export function mensagemErro(erro: unknown, padrao = "Algo deu errado. Tente novamente."): string {
  const bruto = erro instanceof Error ? erro.message : typeof erro === "string" ? erro : "";
  if (!bruto) return padrao;

  const texto = bruto.trim();
  if (texto.startsWith("[") || texto.startsWith("{")) {
    try {
      const json = JSON.parse(texto) as unknown;
      const lista = (Array.isArray(json) ? json : (json as { issues?: unknown })?.issues) as
        | ProblemaZod[]
        | undefined;
      if (Array.isArray(lista) && lista.length > 0) {
        return descreverProblema(lista[0]);
      }
      return GENERICA;
    } catch {
      return padrao;
    }
  }

  // Mensagens em inglês do login/cadastro (Supabase Auth).
  const auth: Array<[RegExp, string]> = [
    [/invalid login credentials/i, "E-mail ou senha incorretos."],
    [
      /user already registered|already been registered/i,
      "Este e-mail já tem cadastro. Entre com a sua senha.",
    ],
    [
      /email not confirmed/i,
      "Confirme seu e-mail antes de entrar: veja sua caixa de entrada (e o spam).",
    ],
    [/password should be at least/i, "A senha deve ter pelo menos 6 caracteres."],
    [
      /(rate limit|too many requests|security purposes)/i,
      "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
    ],
    [/unable to validate email|invalid email|valid email/i, "Informe um e-mail válido."],
    [/signup.*disabled|signups not allowed/i, "Cadastros indisponíveis no momento."],
  ];
  for (const [padraoRx, frase] of auth) if (padraoRx.test(texto)) return frase;

  // Erros técnicos do banco não devem aparecer para o cliente.
  if (
    /column .* does not exist|relation .* does not exist|schema cache|permission denied|violates .* constraint|invalid input syntax|function .* does not exist|PGRST\d+/i.test(
      texto,
    )
  ) {
    return "Tivemos um problema técnico do nosso lado. Tente novamente em instantes; se continuar, fale com a gente.";
  }

  // Falhas de rede/infra não ajudam o cliente.
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(texto)) {
    return "Sem conexão com o servidor. Verifique sua internet e tente de novo.";
  }
  return texto;
}
