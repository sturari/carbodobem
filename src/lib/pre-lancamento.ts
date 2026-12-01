/**
 * Modo pré-lançamento da página inicial.
 *
 * Com PRE_LANCAMENTO = true a home mostra só o prato em destaque (com escolha
 * de molho e encomenda direta) e o vídeo de primeira vez. Para voltar ao
 * catálogo completo, troque para false.
 *
 * Cada molho é um produto próprio no banco (ver a migração
 * supabase/migrations/20261201120000_produtos_pre_lancamento.sql): assim o
 * pedido, o e-mail e o painel admin mostram qual molho foi escolhido, e o
 * preço cobrado continua vindo do banco.
 */
export const PRE_LANCAMENTO = true;

export const PRATO_DESTAQUE = {
  nome: "Gnocchi artesanal",
  /** Preço exibido enquanto os produtos não carregam do banco. */
  precoExibido: 45,
  /** Foto do nhoque sem molho (antes de escolher). Arquivos em public/pratos/. */
  imagem: "/pratos/gnocchi.webp",
};

/** Cada molho tem a foto do prato pronto, mostrada ao escolher a opção. */
export const MOLHOS = [
  {
    produtoId: "bd98eddb-5bc4-4c09-b463-1a6e105e6ab6",
    nome: "Ragu italiano de carne moída",
    imagem: "/pratos/gnocchi-ragu.webp",
  },
  {
    produtoId: "9cba67e7-ff11-4845-993a-ec9ddb45649d",
    nome: "Funghi e shitake ao vinho branco",
    imagem: "/pratos/gnocchi-funghi.webp",
  },
] as const;

export const VIDEO_PRIMEIRA_VEZ = {
  src: "/videos/tutorial-primeira-vez.mp4",
  poster: "/videos/tutorial-primeira-vez.jpg",
};
