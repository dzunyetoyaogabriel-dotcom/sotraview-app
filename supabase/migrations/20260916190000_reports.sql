-- Signalements communautaires (arrêt/ligne/horaire incorrect, etc.)
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stop_code text,
  line_code text,
  message text NOT NULL,
  contact text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Écriture publique (n'importe qui peut signaler), sans lecture publique :
-- seul le service_role (utilisé côté administration) peut consulter les
-- signalements reçus.
GRANT INSERT ON public.reports TO anon, authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can submit reports" ON public.reports;
CREATE POLICY "Public can submit reports" ON public.reports FOR INSERT TO anon, authenticated WITH CHECK (true);
