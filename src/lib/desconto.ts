/** Desconto em reais sobre o subtotal dos produtos (não incide no frete). */
export function calcularDesconto(subtotal: number, percentual: number): number {
  if (!(subtotal > 0) || !(percentual > 0)) return 0;
  const p = Math.min(percentual, 100);
  return Number(((subtotal * p) / 100).toFixed(2));
}
