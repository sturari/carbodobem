/**
 * Cálculo de frete por região (faixas de CEP).
 *
 * As faixas ficam na tabela `areas_cobertura` (editável no painel /admin).
 * Esta é a única regra de escolha da faixa, usada na validação do CEP no
 * checkout e na criação do pedido — assim o valor mostrado ao cliente é
 * sempre o mesmo cobrado.
 */

export type AreaCobertura = {
  cep_inicio: string;
  cep_fim: string;
  taxa_entrega: number | string;
  descricao?: string | null;
  regiao?: string | null;
};

export const somenteDigitos = (v: string) => v.replace(/\D/g, "");

/**
 * Escolhe a faixa que contém o CEP. Se mais de uma servir (faixas que se
 * sobrepõem), vence a mais estreita: a regra mais específica ganha, sem
 * depender da ordem em que o banco devolve as linhas.
 */
export function encontrarArea<T extends AreaCobertura>(cep: string, areas: T[]): T | null {
  const c = somenteDigitos(cep);
  if (c.length !== 8) return null;
  let melhor: T | null = null;
  let menorLargura = Infinity;
  for (const a of areas) {
    if (c < a.cep_inicio || c > a.cep_fim) continue;
    const largura = Number(a.cep_fim) - Number(a.cep_inicio);
    if (largura < menorLargura) {
      melhor = a;
      menorLargura = largura;
    }
  }
  return melhor;
}

/** Nomes das regiões atendidas, sem repetição, na ordem em que aparecem. */
export function regioesAtendidas(areas: AreaCobertura[]): string[] {
  const vistos = new Set<string>();
  for (const a of areas) {
    const nome = (a.regiao || a.descricao || "").trim();
    if (nome) vistos.add(nome);
  }
  return [...vistos];
}

/** "Asa Sul, Asa Norte e Lago Sul" */
export function listaEmTexto(itens: string[]): string {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}
