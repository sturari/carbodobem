import type { CSSProperties } from "react";

/**
 * Ícones da marca (public/icones/*.png, só o traço, com transparência),
 * pintados com a cor do texto atual: `text-primary` fica verde-carbo e
 * `text-primary-foreground` fica branco, sem precisar de uma imagem por cor.
 */
import type { SeloId } from "@/lib/selos";

export type NomeIcone = "sacola-termica" | "busca-cep" | `selo-${SeloId}`;

export function IconeMarca({
  nome,
  className = "h-6 w-6",
}: {
  nome: NomeIcone;
  className?: string;
}) {
  const url = `url(/icones/${nome}.png)`;
  const estilo: CSSProperties = {
    WebkitMaskImage: url,
    maskImage: url,
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
    WebkitMaskSize: "contain",
    maskSize: "contain",
  };
  return (
    <span aria-hidden="true" className={`inline-block bg-current ${className}`} style={estilo} />
  );
}
