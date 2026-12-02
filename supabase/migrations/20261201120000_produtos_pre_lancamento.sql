-- Pré-lançamento: o Gnocchi artesanal, um produto por opção de molho.
-- Os IDs são fixos porque a página inicial (src/lib/pre-lancamento.ts) os usa.
-- Estoque inicial 50: ajuste no painel /admin. Rodar de novo não duplica.
INSERT INTO public.produtos (id, nome, descricao, preco, categoria, estoque, ativo)
VALUES
  ('bd98eddb-5bc4-4c09-b463-1a6e105e6ab6', 'Gnocchi artesanal — Ragu italiano de carne moída',
   'Gnocchi artesanal com molho ragu italiano de carne moída.', 45.00, 'Massas', 50, true),
  ('9cba67e7-ff11-4845-993a-ec9ddb45649d', 'Gnocchi artesanal — Funghi e shitake ao vinho branco',
   'Gnocchi artesanal com molho de funghi e shitake ao vinho branco.', 45.00, 'Massas', 50, true)
ON CONFLICT (id) DO NOTHING;
