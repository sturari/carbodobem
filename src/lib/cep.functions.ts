import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { encontrarArea, regioesAtendidas } from "@/lib/frete";

const cepSchema = z.object({
  cep: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .pipe(z.string().length(8, "Informe um CEP com 8 números.")),
});

export const validarCEP = createServerFn({ method: "POST" })
  .inputValidator((raw) => cepSchema.parse(raw))
  .handler(async ({ data }) => {
    const url = process.env.SUPABASE_URL!;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
    const supa = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    });

    let { data: areas, error } = await supa
      .from("areas_cobertura")
      .select("id, descricao, regiao, cep_inicio, cep_fim, taxa_entrega")
      .eq("ativo", true);
    // Banco sem a coluna "regiao" (migração de frete ainda não aplicada):
    // segue funcionando com o nome da faixa.
    if (error?.code === "42703") {
      const r = await supa
        .from("areas_cobertura")
        .select("id, descricao, cep_inicio, cep_fim, taxa_entrega")
        .eq("ativo", true);
      areas = (r.data ?? []).map((a) => ({ ...a, regiao: null }));
      error = r.error;
    }
    if (error) {
      console.error("[cep] falha ao ler areas_cobertura", error);
      throw new Error(error.message);
    }

    const match = encontrarArea(data.cep, areas ?? []);

    if (!match) {
      return {
        atende: false as const,
        cep: data.cep,
        regioes: regioesAtendidas(areas ?? []),
      };
    }

    // Consulta ViaCEP em paralelo para preencher endereço
    let endereco: {
      rua: string;
      bairro: string;
      cidade: string;
      uf: string;
    } | null = null;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${data.cep}/json/`);
      if (res.ok) {
        const j = (await res.json()) as {
          logradouro?: string;
          bairro?: string;
          localidade?: string;
          uf?: string;
          erro?: boolean;
        };
        if (!j.erro) {
          endereco = {
            rua: j.logradouro ?? "",
            bairro: j.bairro ?? "",
            cidade: j.localidade ?? "",
            uf: j.uf ?? "",
          };
        }
      }
    } catch {
      /* ignore — usuário digita manualmente */
    }

    return {
      atende: true as const,
      cep: data.cep,
      taxa_entrega: Number(match.taxa_entrega),
      area: match.regiao || match.descricao,
      endereco,
    };
  });
