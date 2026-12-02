import { Link } from "@tanstack/react-router";
import { LogIn, LogOut, ShoppingBag, User } from "lucide-react";
import { useEffect, useState } from "react";
import { useCart } from "@/lib/cart-store";
import { supabase } from "@/integrations/supabase/client";
// Logo servido de public/principal-verde.jpg (antes ficava no armazenamento do Lovable).
const LOGO_URL = "/principal-verde.jpg";
const WHATSAPP_URL = "https://w.app/carbodobem";
const WHATSAPP_NUMERO = "+55 61 99452-9009";

function IconeWhatsApp({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

export function Header({ whatsapp = false }: { whatsapp?: boolean }) {
  const total = useCart((s) => s.totalItens());
  const abrir = useCart((s) => s.abrir);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [montado, setMontado] = useState(false);

  useEffect(() => setMontado(true), []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(!!session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function sair() {
    if (typeof window !== "undefined") {
      const ok = window.confirm("Tem certeza de que deseja sair?");
      if (!ok) return;
    }
    await supabase.auth.signOut();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2 group">
          <img src={LOGO_URL} alt="Carbo do Bem" className="h-10 w-10 rounded-full object-cover" />
          <div className="leading-tight">
            <div className="font-display text-lg font-bold tracking-tight text-primary">
              Carbo do Bem
            </div>
          </div>
        </Link>

        {whatsapp && (
          <div className="flex flex-1 justify-center px-2">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Fale conosco pelo WhatsApp"
              className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-background px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
            >
              <IconeWhatsApp className="h-5 w-5" />
              <span className="hidden sm:inline">Fale conosco</span>
              <span className="hidden whitespace-nowrap border-l border-primary/30 pl-2 font-medium md:inline">
                {WHATSAPP_NUMERO}
              </span>
            </a>
          </div>
        )}

        <div className="flex items-center gap-2">
          {signedIn ? (
            <>
              <Link
                to="/meus-pedidos"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
              >
                <User className="h-4 w-4" /> Meus pedidos
              </Link>
              <Link
                to="/meus-pedidos"
                className="sm:hidden rounded-full border border-border/70 p-2 hover:bg-muted"
                aria-label="Meus pedidos"
              >
                <User className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={sair}
                className="rounded-full border border-border/70 p-2 hover:bg-muted"
                aria-label="Sair"
                title="Sair"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : signedIn === false ? (
            <Link
              to="/auth"
              className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
            >
              <LogIn className="h-4 w-4" />
              <span className="hidden sm:inline">Entrar</span>
            </Link>
          ) : null}

          <button
            type="button"
            onClick={abrir}
            className="relative flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Carrinho</span>
            {montado && total > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-warm px-1 text-[11px] font-bold text-primary-foreground">
                {total}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
