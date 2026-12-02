/**
 * Dados do cliente guardados na própria conta (user_metadata do Supabase
 * Auth): nome, telefone e CPF. Preenchem automaticamente a finalização do
 * pedido para quem está logado. Só o dono da conta (e o servidor) os lê.
 */
import { formatCPF, formatTelefone, onlyDigits } from "@/lib/format";

export type PerfilCliente = { nome: string; telefone: string; cpf: string };

type ComMetadata = { user_metadata?: Record<string, unknown> | null } | null | undefined;

/** Lê o perfil salvo na conta (campos ausentes voltam vazios). */
export function lerPerfil(user: ComMetadata): PerfilCliente {
  const m = user?.user_metadata ?? {};
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const telefone = texto(m.telefone);
  const cpf = onlyDigits(texto(m.cpf));
  return {
    nome: texto(m.nome),
    telefone: telefone ? formatTelefone(telefone) : "",
    cpf: cpf.length === 11 ? cpf : "",
  };
}

/** Normaliza para gravar: telefone formatado, CPF só com números. */
export function normalizarPerfil(p: PerfilCliente): PerfilCliente {
  return {
    nome: p.nome.trim(),
    telefone: formatTelefone(p.telefone),
    cpf: onlyDigits(p.cpf),
  };
}

/** true quando o que está no formulário difere do que a conta guarda. */
export function perfilMudou(atual: PerfilCliente, novo: PerfilCliente): boolean {
  const a = normalizarPerfil(atual);
  const b = normalizarPerfil(novo);
  return a.nome !== b.nome || a.telefone !== b.telefone || a.cpf !== b.cpf;
}

export const cpfParaCampo = (cpf: string) => (cpf ? formatCPF(cpf) : "");
