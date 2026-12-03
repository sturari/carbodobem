import type { CSSProperties } from "react";
import { Truck } from "lucide-react";
import { IconeMarca } from "@/components/IconeMarca";
import { Revelar } from "@/components/Animacoes";

/**
 * Seções fixas da página inicial, reaproveitadas na página de cada prato.
 */

/** Sacola térmica e frete grátis por quantidade (regra em src/lib/beneficios.ts). */
export function FaixaBeneficios({ className = "mb-12 md:mb-16" }: { className?: string }) {
  return (
    <Revelar className={className}>
      <div className="flex flex-col items-center gap-6 text-center md:flex-row md:justify-center md:gap-x-20 lg:gap-x-28">
        <div className="flex max-w-xs items-center gap-3 text-left">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <IconeMarca nome="sacola-termica" className="h-8 w-8" />
          </span>
          <p className="text-base text-foreground">
            A partir de <strong className="text-primary">5 pratos</strong>, você recebe uma{" "}
            <strong className="text-primary">sacola térmica</strong>.
          </p>
        </div>
        <div className="flex max-w-sm items-center gap-3 text-left">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Truck className="h-6 w-6" />
          </span>
          <p className="text-base text-foreground">
            A partir de <strong className="text-primary">10 pratos</strong>, você recebe uma{" "}
            <strong className="text-primary">sacola térmica</strong> +{" "}
            <strong className="text-primary">frete grátis</strong>.
          </p>
        </div>
      </div>
    </Revelar>
  );
}

/** Modo de preparo (texto da embalagem) e diferenciais, lado a lado. */
export function PreparoEDiferenciais({ className = "mt-16 md:mt-20" }: { className?: string }) {
  return (
    <div className={`grid gap-6 lg:grid-cols-2 ${className}`}>
      <Revelar className="h-full">
        <div className="h-full rounded-3xl bg-primary px-6 py-7 text-primary-foreground shadow-[0_24px_48px_-24px_rgba(11,74,61,0.45)] md:px-10 md:py-9">
          <section aria-labelledby="preparo-conservar">
            <h3 id="preparo-conservar" className="font-display text-2xl font-bold md:text-3xl">
              Conservar no freezer
            </h3>
            <p className="mt-2 text-base leading-relaxed text-primary-foreground/90 md:text-lg">
              Mantenha congelado a -18 °C ou menos até o momento do consumo.{" "}
              <strong className="font-bold text-white">
                Não deixe descongelando na geladeira ou em temperatura ambiente.
              </strong>{" "}
              Esta embalagem vai congelada do freezer direto para a panela.
            </p>
          </section>
          <hr className="my-6 border-0 border-t border-[var(--salvia)]/70 md:my-7" />
          <section aria-labelledby="preparo-aquecer">
            <h3 id="preparo-aquecer" className="font-display text-2xl font-bold md:text-3xl">
              Aquecer na panela
            </h3>
            <p className="mt-2 text-base leading-relaxed text-primary-foreground/90 md:text-lg">
              Mergulhe esta embalagem ainda congelada e{" "}
              <strong className="font-bold text-white">ainda fechada</strong> em uma panela com água
              fervente e conte 10 minutos. Após esse tempo, retire da água. Abra a embalagem e
              sirva.
            </p>
          </section>
        </div>
      </Revelar>

      <Revelar atraso={150} className="h-full">
        <div className="h-full rounded-3xl bg-[var(--salvia)] px-6 py-7 text-primary shadow-[0_24px_48px_-24px_rgba(11,74,61,0.35)] md:px-10 md:py-9">
          <section aria-labelledby="dif-congelado">
            <h3 id="dif-congelado" className="font-display text-2xl font-bold md:text-3xl">
              Sem gosto de congelado
            </h3>
            <p className="mt-2 text-base leading-relaxed text-foreground md:text-lg">
              Tecnologia que evita a formação de{" "}
              <strong className="font-bold text-primary">cristais de gelo</strong>.
            </p>
          </section>
          <hr className="my-6 border-0 border-t border-primary/30 md:my-7" />
          <section aria-labelledby="dif-artesanal">
            <h3 id="dif-artesanal" className="font-display text-2xl font-bold md:text-3xl">
              Comida de verdade
            </h3>
            <p className="mt-2 text-base leading-relaxed text-foreground md:text-lg">
              <strong className="font-bold text-primary">Preparo artesanal</strong>. Tudo{" "}
              <strong className="font-bold text-primary">sem trigo e sem óleo vegetal*</strong>.
            </p>
            <p className="mt-3 text-sm text-foreground/80 md:text-base">
              *Apenas azeite de oliva extravirgem.
            </p>
          </section>
        </div>
      </Revelar>
    </div>
  );
}
