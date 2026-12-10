import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { fetchReportCount } from "@/lib/reports";

const THRESHOLD = 3;

/** Bandeau automatique si une ligne a reçu plusieurs signalements récents (24h). */
export function RecentReportsBanner({ lineCode }: { lineCode: string }) {
  const { data: count } = useQuery({
    queryKey: ["recent-reports", lineCode],
    queryFn: () => fetchReportCount(lineCode),
    staleTime: 5 * 60 * 1000,
  });

  if (!count || count < THRESHOLD) return null;

  return (
    <div className="flex items-start gap-2 rounded-xl border border-border bg-muted p-3 text-sm text-foreground/80">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <p>
        {count} signalements reçus sur cette ligne dans les dernières 24h — un problème est peut-être
        en cours (retard, déviation...).
      </p>
    </div>
  );
}
