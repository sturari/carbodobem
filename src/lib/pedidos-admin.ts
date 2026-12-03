/**
 * Abas de pedidos do painel (regras puras, sem banco).
 *
 * - "A entregar": pagos ainda não entregues + cancelados das últimas 48 h.
 * - "Entregues": pedidos já entregues.
 * Cancelados com mais de 48 h só saem da tela: continuam no banco.
 * O momento do cancelamento é o `updated_at` do pedido (atualizado a cada mudança).
 */
export type AbaPedidos = "a_entregar" | "entregues";

export const HORAS_CANCELADO_VISIVEL = 48;

export const STATUS_A_ENTREGAR = [
  "pagamento_confirmado",
  "em_preparo",
  "saiu_para_entrega",
] as const;

/** Limite a partir do qual um cancelado ainda aparece (ISO). */
export function limiteCancelados(agora: Date = new Date()): string {
  return new Date(agora.getTime() - HORAS_CANCELADO_VISIVEL * 3600_000).toISOString();
}

/** Filtro `or` do PostgREST para a aba "A entregar". */
export function filtroAEntregar(agora: Date = new Date()): string {
  return `status.in.(${STATUS_A_ENTREGAR.join(",")}),and(status.eq.cancelado,updated_at.gte."${limiteCancelados(agora)}")`;
}

/** Horas (arredondadas para cima) até um cancelado sair da tela; 0 se já saiu. */
export function horasAteSumir(updatedAt: string, agora: Date = new Date()): number {
  const fim = new Date(updatedAt).getTime() + HORAS_CANCELADO_VISIVEL * 3600_000;
  return Math.max(0, Math.ceil((fim - agora.getTime()) / 3600_000));
}
