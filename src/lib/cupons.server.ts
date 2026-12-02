/**
 * Cupons de desconto (uso exclusivo no servidor).
 *
 * A validação roda duas vezes: quando o cliente clica em "Aplicar" (só para
 * mostrar o desconto) e de novo ao criar o pedido, que é a que vale. O
 * desconto incide sobre os produtos, não sobre o frete.
 */
import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { calcularDesconto } from "@/lib/mercadopago-pure";

type Supa = SupabaseClient<Database>;

export type CupomAplicado = { codigo: string; percentual: number; desconto: number };
export type ResultadoCupom = ({ ok: true } & CupomAplicado) | { ok: false; motivo: string };

export const normalizarCodigo = (codigo: string) => codigo.trim().toUpperCase();

/**
 * Impressão digital do CPF para reconhecer o mesmo cliente em pedidos
 * futuros sem gravar o CPF. É um HMAC com chave secreta do servidor: sem a
 * chave, não dá para testar CPFs até achar o certo.
 */
export function hashCpf(cpf: string | null | undefined): string | null {
  const digitos = (cpf ?? "").replace(/\D/g, "");
  if (digitos.length !== 11) return null;
  const chave = process.env.CPF_HASH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) return null;
  return createHmac("sha256", chave).update(digitos).digest("hex");
}

export async function avaliarCupom(
  supa: Supa,
  params: {
    codigo: string;
    subtotal: number;
    email?: string | null;
    telefone?: string | null;
    cpf?: string | null;
    userId?: string | null;
  },
): Promise<ResultadoCupom> {
  const codigo = normalizarCodigo(params.codigo);
  if (!codigo) return { ok: false, motivo: "Digite o código do cupom." };

  const { data: cupom, error } = await supa
    .from("cupons")
    .select("codigo, percentual, ativo, apenas_primeira_compra, valido_ate")
    .eq("codigo", codigo)
    .maybeSingle();
  if (error) throw new Error(error.message);

  const expirado = cupom?.valido_ate ? new Date(cupom.valido_ate).getTime() < Date.now() : false;
  if (!cupom || !cupom.ativo || expirado) {
    return { ok: false, motivo: "Cupom inválido ou expirado." };
  }

  if (cupom.apenas_primeira_compra) {
    const { data: jaComprou, error: errCompra } = await supa.rpc("cliente_ja_comprou", {
      p_email: params.email?.trim() || null,
      p_telefone: (params.telefone ?? "").replace(/\D/g, "") || null,
      p_cpf_hash: hashCpf(params.cpf),
      p_user_id: params.userId ?? null,
    });
    if (errCompra) throw new Error(errCompra.message);
    if (jaComprou) {
      return {
        ok: false,
        motivo: `O cupom ${cupom.codigo} vale apenas para a primeira compra, e encontramos um pedido anterior seu.`,
      };
    }
  }

  const percentual = Number(cupom.percentual);
  return {
    ok: true,
    codigo: cupom.codigo,
    percentual,
    desconto: calcularDesconto(params.subtotal, percentual),
  };
}
