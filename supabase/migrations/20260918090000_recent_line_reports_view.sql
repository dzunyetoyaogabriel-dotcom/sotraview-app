-- Vue publique et agrégée des signalements récents par ligne (uniquement un
-- compteur, jamais le contenu des messages ni les contacts) : permet
-- d'afficher un bandeau d'alerte automatique sur une ligne très signalée
-- récemment, sans exposer le contenu privé des signalements individuels.

CREATE OR REPLACE VIEW public.recent_line_reports AS
SELECT line_code, count(*) AS report_count
FROM public.reports
WHERE line_code IS NOT NULL
  AND created_at > now() - interval '24 hours'
GROUP BY line_code;

GRANT SELECT ON public.recent_line_reports TO anon, authenticated;
