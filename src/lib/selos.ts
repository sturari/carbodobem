/**
 * Selos da marca ("Comida de verdade", "Sem farinha de trigo"…). Cada um tem
 * um ícone em public/icones/selo-<id>.png (só o traço, com transparência,
 * pintado pela cor do texto via <IconeMarca>) e o texto que aparece embaixo.
 *
 * Para usar num prato, liste os ids em `selos` do molho/prato
 * (src/lib/pre-lancamento.ts) — só os que valem para aquela receita.
 */
export const SELOS = {
  "comida-de-verdade": { texto: "Comida de verdade, preparo artesanal" },
  "sem-trigo": { texto: "Sem farinha de trigo" },
  "sem-oleos-vegetais": { texto: "Sem adição de óleos vegetais" },
  "sem-conservantes": { texto: "Sem conservantes, corantes ou aromatizantes artificiais" },
  "sem-acucar": { texto: "Sem adição de açúcares e sem adoçantes" },
  "sem-caldos-prontos": { texto: "Sem caldos prontos" },
  "sem-lactose": { texto: "Sem lactose" },
  "sem-cristais-de-gelo": { texto: "Sem cristais de gelo" },
} as const;

export type SeloId = keyof typeof SELOS;

/** Ordem padrão (a mesma do material da marca). */
export const TODOS_OS_SELOS = Object.keys(SELOS) as SeloId[];

/** Todos os selos menos os informados (ex.: prato com lactose). */
export const selosExceto = (...fora: SeloId[]): SeloId[] =>
  TODOS_OS_SELOS.filter((s) => !fora.includes(s));
