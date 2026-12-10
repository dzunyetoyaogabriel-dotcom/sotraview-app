import { Link } from "@tanstack/react-router";
import { Bus, CloudOff, Map, Radio, Route as RouteIcon, Settings, Signpost } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useIsOfflineData } from "@/lib/network";

const navItems = [
  { to: "/", label: "Itinéraire", icon: RouteIcon },
  { to: "/direct", label: "Direct", icon: Radio },
  { to: "/lignes", label: "Lignes", icon: Bus },
  { to: "/carte", label: "Carte", icon: Map },
  { to: "/arrets", label: "Arrêts", icon: Signpost },
] as const;

function OfflineBanner() {
  const isOffline = useIsOfflineData();
  if (!isOffline) return null;
  return (
    <div className="border-b border-border bg-muted px-4 py-2 text-center text-xs font-medium text-foreground/80">
      <span className="inline-flex items-center gap-1.5">
        <CloudOff className="size-3.5" />
        Connexion instable — vous consultez la dernière version enregistrée des données.
      </span>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  // iPhone : empêche le zoom de la page au pincement (la balise viewport seule
  // ne suffit pas sur iOS). Les gestes de la carte ne sont pas concernés.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", stop);
    document.addEventListener("gesturechange", stop);
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
    };
  }, []);
  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <header className="sticky top-0 z-[900] border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <img src="/icon-192.png" alt="" className="size-10 shrink-0" />
            <span className="min-w-0 leading-tight">
              <span className="block font-display text-lg font-semibold">SOTRAVIEW</span>
              <span className="block truncate text-xs uppercase tracking-[0.12em] text-muted-foreground">
                SOTRACO · Ouagadougou
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/" }}
                className="rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                activeProps={{ className: "bg-primary/10 text-primary hover:bg-primary/10" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <Link
            to="/parametres"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            activeProps={{ className: "bg-primary/10 text-primary hover:bg-primary/10" }}
            aria-label="Paramètres"
          >
            <Settings className="size-5" />
          </Link>
        </div>
      </header>

      <OfflineBanner />

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-[900] border-t border-border bg-background/95 backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className="flex flex-col items-center gap-1 py-2.5 text-xs font-medium text-muted-foreground"
              activeProps={{ className: "text-primary" }}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
