import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { networkQueryOptions } from "@/lib/network";
import { AppShell } from "@/components/AppShell";
import { LineBadge } from "@/components/JourneyCard";
import { ErrorState } from "@/components/ErrorState";
import { StopListSkeleton } from "@/components/LoadingSkeletons";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/arrets/")({
  head: () => ({
    meta: [
      { title: "Arrêts de bus de Ouagadougou | SOTRAVIEW" },
      {
        name: "description",
        content:
          "Recherchez un arrêt de bus SOTRACO à Ouagadougou et découvrez les lignes qui le desservent, par quartier.",
      },
      { property: "og:title", content: "Arrêts de bus de Ouagadougou" },
      {
        property: "og:description",
        content: "Recherchez un arrêt SOTRACO et voyez les lignes qui le desservent.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ArretsPage,
});

function ArretsPage() {
  const { data: network, isLoading, isError, refetch } = useQuery(networkQueryOptions);
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    if (!network) return [];
    const q = query.trim().toLowerCase();
    return network.stops.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.district.toLowerCase().includes(q),
    );
  }, [network, query]);

  return (
    <AppShell>
      <h1 className="font-display text-2xl font-semibold">Arrêts</h1>
      <div className="relative mt-4">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nom d'arrêt ou quartier (Gounghin, Tanghin…)"
          className="h-12 rounded-xl pl-9"
        />
      </div>

      {isError && <ErrorState onRetry={() => refetch()} />}
      {isLoading && <StopListSkeleton />}

      {network && (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {results.map((stop) => (
            <li key={stop.code}>
              <Link
                to="/arrets/$code"
                params={{ code: stop.code }}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-secondary/60"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{stop.name}</span>
                  <span className="block text-xs text-muted-foreground">{stop.district}</span>
                </span>
                <span className="flex shrink-0 gap-1">
                  {(network.linesByStop[stop.code] ?? []).map((code) => (
                    <LineBadge key={code} network={network} code={code} />
                  ))}
                </span>
              </Link>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">Aucun arrêt trouvé.</li>
          )}
        </ul>
      )}
    </AppShell>
  );
}
