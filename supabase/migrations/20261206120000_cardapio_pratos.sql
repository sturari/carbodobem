-- Cardápio do lançamento: pratos com opções (variações).
--
-- Um PRATO é o que aparece no cardápio e tem página própria (/prato/<slug>).
-- Cada prato tem uma ou mais OPÇÕES, que são os produtos já existentes
-- (preço, estoque, gramatura, foto): o Gnocchi tem duas (ragu e funghi); um
-- prato fixo tem uma só, sem nome de variação. O carrinho, o pedido e o
-- estoque continuam usando a tabela produtos, sem mudança.
--
-- Rodar de novo não duplica nada.

CREATE TABLE IF NOT EXISTS public.pratos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  categoria text NOT NULL DEFAULT 'Pratos',
  -- Frase curta para o card do cardápio e para o Google/WhatsApp.
  resumo text,
  -- Foto do prato antes de escolher a opção (ex.: nhoque sem molho).
  imagem_url text,
  -- Blocos de "Sobre o prato" comuns a todas as opções: [{rotulo, destaque?, texto}].
  sobre jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Como chamar a escolha: "molho" -> "Escolha o molho". Vazio = "opção".
  rotulo_variacao text,
  destaque boolean NOT NULL DEFAULT false,
  ordem integer NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- No máximo um prato em destaque na página inicial.
CREATE UNIQUE INDEX IF NOT EXISTS pratos_um_destaque ON public.pratos ((true)) WHERE destaque;
CREATE INDEX IF NOT EXISTS idx_pratos_ativos ON public.pratos (ordem) WHERE ativo;

DROP TRIGGER IF EXISTS trg_pratos_updated ON public.pratos;
CREATE TRIGGER trg_pratos_updated BEFORE UPDATE ON public.pratos
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

GRANT SELECT ON public.pratos TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.pratos TO authenticated;
GRANT ALL ON public.pratos TO service_role;
ALTER TABLE public.pratos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pratos_public_read" ON public.pratos;
CREATE POLICY "pratos_public_read" ON public.pratos
  FOR SELECT TO anon, authenticated USING (ativo = true);

DROP POLICY IF EXISTS "pratos_admin_all" ON public.pratos;
CREATE POLICY "pratos_admin_all" ON public.pratos
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- Opções: campos novos nos produtos.
ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS prato_id uuid REFERENCES public.pratos(id) ON DELETE SET NULL,
  -- Nome da opção ("Ragu italiano de carne moída"). Vazio = prato fixo.
  ADD COLUMN IF NOT EXISTS variacao text,
  ADD COLUMN IF NOT EXISTS ingredientes text,
  ADD COLUMN IF NOT EXISTS selos text[] NOT NULL DEFAULT '{}',
  -- Nota do asterisco de "Sem adição de óleos vegetais*".
  ADD COLUMN IF NOT EXISTS nota_oleos text,
  -- Blocos de "Sobre o prato" desta opção (ex.: o molho).
  ADD COLUMN IF NOT EXISTS sobre jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ordem integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_produtos_prato ON public.produtos (prato_id);

-- Gnocchi artesanal (pré-lançamento) já como prato do cardápio, com as duas
-- opções que existem hoje. Os textos são os mesmos do site.
INSERT INTO public.pratos (id, slug, nome, categoria, resumo, imagem_url, sobre, rotulo_variacao, destaque, ordem)
VALUES (
  '6f1d2c3b-4a5e-4f60-8a71-9b2c3d4e5f60',
  'gnocchi-artesanal',
  'Gnocchi artesanal',
  'Massas',
  'Gnocchi de batata de verdade, leve e sem farinha de trigo, com dois molhos à escolha.',
  '/pratos/gnocchi.webp',
  '[{"rotulo":"Principal","destaque":"Gnocchi artesanal de batata de verdade","texto":"Massa leve e delicada que desmancha na boca. Sem farinha de trigo."}]'::jsonb,
  'molho',
  true,
  0
)
ON CONFLICT (id) DO NOTHING;

UPDATE public.produtos SET
  prato_id = '6f1d2c3b-4a5e-4f60-8a71-9b2c3d4e5f60',
  variacao = 'Ragu italiano de carne moída',
  imagem_url = COALESCE(imagem_url, '/pratos/gnocchi-ragu.webp'),
  gramatura_g = COALESCE(gramatura_g, 330),
  ingredientes = COALESCE(ingredientes, 'Carne moída, tomate italiano, cebola, cenoura, beterraba, alho, banha de porco, azeite de oliva extravirgem, manjericão e sal.'),
  selos = CASE WHEN selos = '{}' THEN ARRAY['comida-de-verdade','sem-trigo','sem-oleos-vegetais','sem-conservantes','sem-acucar','sem-caldos-prontos','sem-lactose','sem-cristais-de-gelo'] ELSE selos END,
  nota_oleos = COALESCE(nota_oleos, '*Apenas azeite de oliva extravirgem.'),
  sobre = CASE WHEN sobre = '[]'::jsonb THEN '[{"rotulo":"Molho","destaque":"Ragu italiano de carne moída","texto":"Ragu encorpado feito com carne moída cozida lentamente em fogo baixo. Servido junto ao nosso molho rústico de tomates assados, preparado na casa."}]'::jsonb ELSE sobre END,
  ordem = 1
WHERE id = 'bd98eddb-5bc4-4c09-b463-1a6e105e6ab6' AND prato_id IS NULL;

UPDATE public.produtos SET
  prato_id = '6f1d2c3b-4a5e-4f60-8a71-9b2c3d4e5f60',
  variacao = 'Funghi e shitake ao vinho branco',
  imagem_url = COALESCE(imagem_url, '/pratos/gnocchi-funghi.webp'),
  gramatura_g = COALESCE(gramatura_g, 340),
  ingredientes = COALESCE(ingredientes, 'Funghi, shitake, creme bechamel caseiro, vinho branco, manteiga e sal.'),
  selos = CASE WHEN selos = '{}' THEN ARRAY['comida-de-verdade','sem-trigo','sem-oleos-vegetais','sem-conservantes','sem-acucar','sem-caldos-prontos','sem-cristais-de-gelo'] ELSE selos END,
  sobre = CASE WHEN sobre = '[]'::jsonb THEN '[{"rotulo":"Molho","destaque":"Funghi e shiitake ao vinho branco","texto":"O sabor intenso dos cogumelos dá profundidade ao molho de textura aveludada e ao aroma suave de vinho branco."}]'::jsonb ELSE sobre END,
  ordem = 2
WHERE id = '9cba67e7-ff11-4845-993a-ec9ddb45649d' AND prato_id IS NULL;
