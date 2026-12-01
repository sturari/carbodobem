-- Frete por região do DF.
-- As faixas de CEP e os valores abaixo são o PONTO DE PARTIDA: ajuste no painel
-- /admin (aba Frete) sem mexer em código. Confira as faixas de cada região nos
-- Correios antes de abrir ao público (as de cidades-satélite são aproximadas).

-- 1) Nome da região exibido ao cliente ("Entregamos em ...").
ALTER TABLE public.areas_cobertura ADD COLUMN IF NOT EXISTS regiao TEXT;

-- 2) Uma faixa por par início/fim (permite repetir esta migração sem duplicar).
CREATE UNIQUE INDEX IF NOT EXISTS areas_cobertura_faixa_uidx
  ON public.areas_cobertura (cep_inicio, cep_fim);

-- 3) Regiões que já existiam.
UPDATE public.areas_cobertura SET regiao = 'Plano Piloto'
  WHERE regiao IS NULL AND descricao IN ('Asa Sul', 'Asa Norte', 'Noroeste', 'Setor Militar Urbano (SMU)');
UPDATE public.areas_cobertura SET regiao = 'Lago Norte' WHERE regiao IS NULL AND descricao = 'Lago Norte';
UPDATE public.areas_cobertura SET regiao = 'Lago Sul'   WHERE regiao IS NULL AND descricao = 'Lago Sul';

-- O Lago Norte ocupava 71500-71599, o que invadia o Paranoá (71570+).
UPDATE public.areas_cobertura SET cep_fim = '71569999'
  WHERE descricao = 'Lago Norte' AND cep_inicio = '71500000' AND cep_fim = '71599999';

-- 4) Novas regiões.
-- Plano Piloto: trechos centrais que faltavam (mesmo valor das demais faixas).
INSERT INTO public.areas_cobertura (descricao, regiao, cep_inicio, cep_fim, taxa_entrega, ativo) VALUES
  ('Plano Piloto — setores centrais', 'Plano Piloto', '70000000', '70199999', 15.00, true),
  ('Plano Piloto — demais setores',   'Plano Piloto', '70400000', '70629999', 15.00, true),
  -- Cidades-satélite próximas (valores iniciais: ajuste no painel).
  ('Guará',        'Guará',        '71000000', '71199999', 20.00, true),
  ('Águas Claras', 'Águas Claras', '71900000', '71999999', 20.00, true),
  ('Park Way',     'Park Way',     '71740000', '71759999', 20.00, true),
  ('Paranoá',      'Paranoá',      '71570000', '71589999', 30.00, true),
  ('Sobradinho',   'Sobradinho',   '73000000', '73199999', 30.00, true)
ON CONFLICT (cep_inicio, cep_fim) DO NOTHING;
