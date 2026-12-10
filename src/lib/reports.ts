import { supabase } from "@/integrations/supabase/client";

export type ReportInput = {
  message: string;
  stopCode?: string | null;
  lineCode?: string | null;
  contact?: string | null;
};

/**
 * Envoie un signalement communautaire (arrêt mal placé, horaire faux, etc.)
 * vers la table `reports`. Écriture seule côté client -- voir la migration
 * supabase/migrations/20260916190000_reports.sql pour les policies RLS.
 */
export async function submitReport(input: ReportInput) {
  const { error } = await supabase.from("reports").insert({
    message: input.message.trim(),
    stop_code: input.stopCode ?? null,
    line_code: input.lineCode ?? null,
    contact: input.contact?.trim() || null,
  });
  if (error) throw error;

  // Prévient l'équipe par email. Un échec ici ne doit jamais faire échouer
  // l'envoi du signalement lui-même (déjà enregistré ci-dessus).
  try {
    await fetch("/api/notify-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: input.message,
        stopCode: input.stopCode ?? null,
        lineCode: input.lineCode ?? null,
        contact: input.contact ?? null,
      }),
    });
  } catch {
    // ignoré
  }
}

/**
 * Nombre de signalements reçus pour cette ligne dans les dernières 24h
 * (compteur agrégé et public -- voir la vue `recent_line_reports`, aucun
 * contenu individuel de signalement n'est exposé ici).
 */
export async function fetchReportCount(lineCode: string): Promise<number> {
  const { data, error } = await supabase
    .from("recent_line_reports")
    .select("report_count")
    .eq("line_code", lineCode)
    .maybeSingle();
  if (error) throw error;
  return data?.report_count ?? 0;
}
