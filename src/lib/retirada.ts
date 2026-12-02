/**
 * Retirada na loja. O endereço vem SEMPRE daqui (o servidor ignora o que o
 * navegador mandar), e o pedido vai marcado com MARCA_RETIRADA nas observações
 * para aparecer no painel e nos comprovantes.
 */
export const LOJA_RETIRADA = {
  cep: "71503505",
  rua: "SHIN CA 5",
  numero: "D-1",
  complemento: "Ed. Solarium Center, Loja 87",
  bairro: "Lago Norte",
  cidade: "Brasília",
  uf: "DF",
} as const;

/** Localização da loja no Google Maps. */
export const MAPA_LOJA_URL = "https://maps.app.goo.gl/21P5SikSGVMpGzme9";

export const MARCA_RETIRADA = "[RETIRADA NA LOJA]";

export const ENDERECO_LOJA_TEXTO =
  "SHIN CA 5, Ed. Solarium Center, D-1, Loja 87 — Lago Norte, Brasília/DF, CEP 71503-505";

export const ehRetirada = (observacoes: string | null | undefined) =>
  (observacoes ?? "").startsWith(MARCA_RETIRADA);

export const comMarcaRetirada = (observacoes: string | null | undefined) =>
  `${MARCA_RETIRADA}${observacoes?.trim() ? ` ${observacoes.trim()}` : ""}`;
