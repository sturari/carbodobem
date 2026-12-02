/**
 * Texto da data/turno de entrega, sempre no horário de Brasília.
 * Os turnos têm 3 horas (09h às 12h, 12h às 15h, 15h às 18h); o pedido guarda
 * o início do turno.
 */
const FUSO = "America/Sao_Paulo";
const DURACAO_TURNO_H = 3;

export function descreverHorarioEntrega(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const inicio = new Date(iso);
  if (Number.isNaN(inicio.getTime())) return null;
  const dia = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(inicio);
  const hora = (d: Date) =>
    `${new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", hour12: false }).format(d)}h`;
  const fim = new Date(inicio.getTime() + DURACAO_TURNO_H * 3600_000);
  return `${dia}, das ${hora(inicio)} às ${hora(fim)}`;
}
