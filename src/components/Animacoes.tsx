import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Texto que aparece palavra por palavra. `inicio` é o índice da primeira
 * palavra (para continuar a sequência em outro trecho do mesmo título).
 */
export function Palavras({
  texto,
  inicio = 0,
  atraso = 0,
}: {
  texto: string;
  inicio?: number;
  atraso?: number;
}) {
  const palavras = texto.split(" ").filter(Boolean);
  return (
    <>
      {palavras.map((p, i) => (
        <span key={`${p}-${i}`}>
          <span className="palavra-mascara">
            <span
              className="palavra"
              style={{ "--i": inicio + i, "--d": `${atraso}ms` } as CSSProperties}
            >
              {p}
            </span>
          </span>
          {i < palavras.length - 1 ? " " : null}
        </span>
      ))}
    </>
  );
}

/**
 * Mostra o conteúdo com um movimento leve quando ele entra na tela (uma vez).
 * Antes do JavaScript carregar, o conteúdo fica visível normalmente.
 */
export function Revelar({
  children,
  className = "",
  atraso = 0,
}: {
  children: ReactNode;
  className?: string;
  /** Atraso da animação em ms (para entrar em sequência com outros). */
  atraso?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<"inicial" | "escondido" | "visivel">("inicial");

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const r = el.getBoundingClientRect();
    // Já visível ao carregar: não esconde (evita "piscar"); só anima o que está abaixo.
    if (r.top < window.innerHeight * 0.9) return;
    setEstado("escondido");
    const io = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setEstado("visivel");
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const classe =
    estado === "escondido" ? "revelar-escondido" : estado === "visivel" ? "revelar-visivel" : "";
  return (
    <div
      ref={ref}
      className={`${classe} ${className}`}
      style={atraso ? { animationDelay: `${atraso}ms` } : undefined}
    >
      {children}
    </div>
  );
}
