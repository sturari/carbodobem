import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PlayCircle, VolumeX } from "lucide-react";
import { VIDEO_PRIMEIRA_VEZ } from "@/lib/pre-lancamento";

/**
 * Vídeo "1ª vez" no canto superior direito da home. Começa sozinho e sem som
 * quando aparece na tela (navegadores só permitem autoplay mudo), pausa se o
 * cliente rolar para longe, e tem um botão para ativar o som. Quem pede
 * "menos movimento" no sistema não recebe o autoplay.
 */
export function VideoPrimeiraVez() {
  const ref = useRef<HTMLVideoElement>(null);
  const [mudo, setMudo] = useState(true);
  const [tocando, setTocando] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    v.muted = true; // precisa ser a propriedade para o autoplay ser aceito
    if (typeof IntersectionObserver === "undefined") {
      void v.play().catch(() => {});
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) void v.play().catch(() => {});
        else if (!v.paused) v.pause();
      },
      { threshold: 0.4 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);

  function ativarSom() {
    const v = ref.current;
    if (!v) return;
    v.muted = false;
    setMudo(false);
    if (v.ended) v.currentTime = 0;
    if (v.paused) void v.play().catch(() => {});
  }

  return (
    <div
      style={{ "--d": "350ms" } as CSSProperties}
      className="anim-entrada mx-auto w-full max-w-[280px] md:mx-0 md:max-w-[300px]"
    >
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-primary">
        <PlayCircle className="h-4 w-4" />
        Primeira vez? Assista ao tutorial
      </p>
      <div className="relative">
        <video
          ref={ref}
          src={VIDEO_PRIMEIRA_VEZ.src}
          poster={VIDEO_PRIMEIRA_VEZ.poster}
          controls
          playsInline
          muted
          preload="metadata"
          onPlay={() => setTocando(true)}
          onPause={() => setTocando(false)}
          onVolumeChange={(e) => setMudo(e.currentTarget.muted)}
          className="aspect-[9/16] w-full rounded-2xl border border-border bg-muted object-cover shadow-[0_20px_40px_-20px_rgba(11,74,61,0.35)] transition duration-300 hover:-translate-y-1"
        >
          Seu navegador não reproduz vídeos.
        </video>
        {mudo && tocando && (
          <button
            type="button"
            onClick={ativarSom}
            className="anim-etapa absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/75"
          >
            <VolumeX className="h-4 w-4" />
            Ativar som
          </button>
        )}
      </div>
    </div>
  );
}
