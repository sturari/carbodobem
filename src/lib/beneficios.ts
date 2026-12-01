/**
 * Benefícios por quantidade de pratos no pedido (soma das unidades).
 * "A partir de N" inclui N: com exatamente N pratos o benefício já vale.
 */
export const LIMITE_SACOLA_TERMICA = 5;
export const LIMITE_FRETE_GRATIS = 10;

export const totalDePratos = (itens: Array<{ quantidade: number }>) =>
  itens.reduce((s, i) => s + i.quantidade, 0);

export const ganhaSacolaTermica = (pratos: number) => pratos >= LIMITE_SACOLA_TERMICA;
export const ganhaFreteGratis = (pratos: number) => pratos >= LIMITE_FRETE_GRATIS;

/** Frete efetivamente cobrado: zero a partir do limite, senão a taxa da região. */
export const freteCobrado = (taxaRegiao: number, pratos: number) =>
  ganhaFreteGratis(pratos) ? 0 : taxaRegiao;
