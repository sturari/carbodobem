/**
 * Pedidos feitos sem conta ("convidado") que pertencem ao usuário logado.
 *
 * Quem compra sem conta e depois cria uma, com o MESMO e-mail, passa a ver
 * essas compras em "Meus pedidos". Só vale para e-mail CONFIRMADO: sem isso,
 * qualquer um poderia criar uma conta com o e-mail de outra pessoa e ver os
 * pedidos dela (endereço, telefone). Os pedidos continuam sem `user_id`, então
 * o link de acompanhamento enviado por e-mail segue funcionando.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Admin = SupabaseClient<Database>;

/** Escapa curingas do ILIKE (`_` é comum em e-mails). */
const escaparLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function idsPedidosConvidadoDoUsuario(
  admin: Admin,
  userId: string,
): Promise<string[]> {
  const { data: u, error: errUser } = await admin.auth.admin.getUserById(userId);
  if (errUser) throw new Error(errUser.message);
  const email = u?.user?.email?.trim().toLowerCase();
  if (!email || !u.user.email_confirmed_at) return [];

  const { data: clientes, error: errCli } = await admin
    .from("clientes")
    .select("id, email")
    .ilike("email", escaparLike(email));
  if (errCli) throw new Error(errCli.message);
  const idsClientes = (clientes ?? [])
    .filter((c) => c.email?.trim().toLowerCase() === email)
    .map((c) => c.id);
  if (idsClientes.length === 0) return [];

  const { data: pedidos, error: errPed } = await admin
    .from("pedidos")
    .select("id")
    .in("cliente_id", idsClientes)
    .is("user_id", null);
  if (errPed) throw new Error(errPed.message);
  return (pedidos ?? []).map((p) => p.id);
}
