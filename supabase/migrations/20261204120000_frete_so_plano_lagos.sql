-- Área de entrega do pré-lançamento: Plano Piloto, Lagos, Sudoeste e Noroeste.
-- Funciona com ou sem a migração 20261202120000 aplicada. As demais regiões
-- ficam DESATIVADAS (não apagadas): dá para reativar no painel /admin > Frete.

ALTER TABLE public.areas_cobertura ADD COLUMN IF NOT EXISTS regiao TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS areas_cobertura_faixa_uidx
  ON public.areas_cobertura (cep_inicio, cep_fim);

-- 1) Cidades-satélite saem da área de entrega.
UPDATE public.areas_cobertura SET ativo = false
  WHERE coalesce(regiao, descricao) IN ('Guará', 'Águas Claras', 'Park Way', 'Paranoá', 'Sobradinho');

-- 2) A faixa antiga "SMU" (70630-70679) misturava SMU, Cruzeiro, Octogonal e
--    Sudoeste. Ela passa a ser só o SMU; Sudoeste/Octogonal ganham faixa
--    própria e o Cruzeiro fica cadastrado, porém desativado.
UPDATE public.areas_cobertura SET cep_fim = '70639999'
  WHERE cep_inicio = '70630000' AND cep_fim = '70679999';

INSERT INTO public.areas_cobertura (descricao, regiao, cep_inicio, cep_fim, taxa_entrega, ativo) VALUES
  ('Sudoeste e Octogonal', 'Sudoeste', '70660000', '70679999', 15.00, true),
  ('Cruzeiro',             'Cruzeiro', '70640000', '70659999', 15.00, false)
ON CONFLICT (cep_inicio, cep_fim) DO NOTHING;

-- 3) Lago Norte não invade o Paranoá (71570+), que não é atendido.
UPDATE public.areas_cobertura SET cep_fim = '71569999'
  WHERE descricao = 'Lago Norte' AND cep_inicio = '71500000' AND cep_fim = '71599999';

-- 4) Nomes exibidos ao cliente ("Hoje atendemos ...").
UPDATE public.areas_cobertura SET regiao = 'Plano Piloto'
  WHERE descricao IN ('Asa Sul', 'Asa Norte', 'Setor Militar Urbano (SMU)',
                      'Plano Piloto — setores centrais', 'Plano Piloto — demais setores');
UPDATE public.areas_cobertura SET regiao = 'Noroeste'   WHERE descricao = 'Noroeste';
UPDATE public.areas_cobertura SET regiao = 'Lago Norte' WHERE descricao = 'Lago Norte';
UPDATE public.areas_cobertura SET regiao = 'Lago Sul'   WHERE descricao = 'Lago Sul';
