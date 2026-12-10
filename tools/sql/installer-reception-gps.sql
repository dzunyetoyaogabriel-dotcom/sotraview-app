-- Réception des positions GPS des boîtiers (traceurs) SOTRAVIEW.
--
-- Principe : chaque bus a un jeton secret (stocké HACHÉ). Le boîtier envoie
-- ses positions à /api/ingest (appli Cloudflare), qui appelle la fonction
-- ingest_position() ci-dessous. Seul un jeton valide permet d'écrire : la
-- table bus_positions reste en lecture seule pour le public.

-- 1. Jetons des boîtiers (aucune lecture publique : RLS activé, aucune policy)
CREATE TABLE IF NOT EXISTS public.bus_device_tokens (
  vehicle_id uuid PRIMARY KEY REFERENCES public.bus_vehicles(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bus_device_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bus_device_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.bus_device_tokens TO service_role;

-- 2. Enregistrer une position (appelable par l'appli avec la clé publique,
--    mais ne fait rien sans jeton valide).
CREATE OR REPLACE FUNCTION public.ingest_position(
  p_device_id text,
  p_token text,
  p_lat double precision,
  p_lng double precision,
  p_speed_kmh numeric DEFAULT NULL,
  p_heading numeric DEFAULT NULL,
  p_recorded_at timestamptz DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_ts timestamptz;
  v_last timestamptz;
BEGIN
  SELECT v.id INTO v_id
  FROM public.bus_vehicles v
  JOIN public.bus_device_tokens t ON t.vehicle_id = v.id
  WHERE v.device_id = p_device_id
    AND v.active
    AND t.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  IF v_id IS NULL THEN
    RETURN 'invalid';
  END IF;

  -- Position plausible : Burkina Faso (boîte large). Écarte aussi le (0,0) d'un GPS sans fix.
  IF p_lat IS NULL OR p_lng IS NULL
     OR p_lat NOT BETWEEN 9 AND 15.5
     OR p_lng NOT BETWEEN -6 AND 3 THEN
    RETURN 'bad_position';
  END IF;

  -- Horodatage du boîtier si crédible, sinon heure du serveur.
  v_ts := CASE
    WHEN p_recorded_at IS NULL
      OR p_recorded_at > now() + interval '2 minutes'
      OR p_recorded_at < now() - interval '1 day'
    THEN now()
    ELSE p_recorded_at
  END;

  -- Anti-rafale : une position toutes les 2 s maximum par bus.
  SELECT max(recorded_at) INTO v_last FROM public.bus_positions WHERE vehicle_id = v_id;
  IF v_last IS NOT NULL AND v_ts >= v_last AND v_ts < v_last + interval '2 seconds' THEN
    RETURN 'throttled';
  END IF;

  INSERT INTO public.bus_positions (vehicle_id, lat, lng, speed_kmh, heading, recorded_at)
  VALUES (
    v_id,
    p_lat,
    p_lng,
    CASE WHEN p_speed_kmh IS NULL THEN NULL ELSE least(greatest(p_speed_kmh, 0), 150) END,
    CASE WHEN p_heading IS NULL THEN NULL ELSE ((p_heading % 360) + 360) % 360 END,
    v_ts
  );
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.ingest_position(text, text, double precision, double precision, numeric, numeric, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ingest_position(text, text, double precision, double precision, numeric, numeric, timestamptz) TO anon, authenticated, service_role;

-- 3. Outil d'administration : déclarer un bus et générer son jeton.
--    À lancer par l'équipe dans l'éditeur SQL (jamais exposé au public).
--    Le jeton est affiché UNE SEULE FOIS : le noter tout de suite.
--    Relancer la fonction pour le même bus génère un NOUVEAU jeton
--    (l'ancien cesse de marcher) -- utile si un jeton fuite.
CREATE OR REPLACE FUNCTION public.create_bus_device(
  p_device_id text,
  p_label text,
  p_line_code text,
  p_simulated boolean DEFAULT false
) RETURNS TABLE (device_id text, token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_id uuid;
  v_token text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.bus_lines WHERE code = p_line_code) THEN
    RAISE EXCEPTION 'Ligne inconnue : % (voir SELECT code, name FROM bus_lines)', p_line_code;
  END IF;

  INSERT INTO public.bus_vehicles (device_id, label, line_code, simulated, active)
  VALUES (p_device_id, p_label, p_line_code, p_simulated, true)
  ON CONFLICT (device_id) DO UPDATE
    SET label = EXCLUDED.label,
        line_code = EXCLUDED.line_code,
        simulated = EXCLUDED.simulated,
        active = true
  RETURNING id INTO v_id;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  INSERT INTO public.bus_device_tokens (vehicle_id, token_hash)
  VALUES (v_id, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  ON CONFLICT (vehicle_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash, created_at = now();

  RETURN QUERY SELECT p_device_id, v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.create_bus_device(text, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_bus_device(text, text, text, boolean) TO service_role;

-- 4. Ménage : supprime les positions de plus de N jours (7 par défaut) pour
--    que la table ne grossisse pas indéfiniment. À lancer de temps en temps.
CREATE OR REPLACE FUNCTION public.purge_old_positions(p_days integer DEFAULT 7)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n bigint;
BEGIN
  DELETE FROM public.bus_positions WHERE recorded_at < now() - make_interval(days => p_days);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_old_positions(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_old_positions(integer) TO service_role;
