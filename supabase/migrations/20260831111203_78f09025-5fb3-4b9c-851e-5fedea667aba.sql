-- Extend network tables for real OSM data
ALTER TABLE public.bus_lines
  ADD COLUMN IF NOT EXISTS ref text,
  ADD COLUMN IF NOT EXISTS headsign text,
  ADD COLUMN IF NOT EXISTS length_km numeric,
  ADD COLUMN IF NOT EXISTS shape jsonb;

ALTER TABLE public.line_stops
  ADD COLUMN IF NOT EXISTS along_km numeric;

-- Vehicles
CREATE TABLE IF NOT EXISTS public.bus_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text UNIQUE NOT NULL,
  label text NOT NULL,
  line_code text NOT NULL,
  simulated boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.bus_vehicles TO anon, authenticated;
GRANT ALL ON public.bus_vehicles TO service_role;
ALTER TABLE public.bus_vehicles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can read vehicles" ON public.bus_vehicles;
CREATE POLICY "Public can read vehicles" ON public.bus_vehicles FOR SELECT TO anon, authenticated USING (true);

-- GPS positions
CREATE TABLE IF NOT EXISTS public.bus_positions (
  id bigserial PRIMARY KEY,
  vehicle_id uuid NOT NULL REFERENCES public.bus_vehicles(id) ON DELETE CASCADE,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  speed_kmh numeric,
  heading numeric,
  along_km numeric,
  next_stop_code text,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bus_positions_vehicle_recorded_idx
  ON public.bus_positions (vehicle_id, recorded_at DESC);

GRANT SELECT ON public.bus_positions TO anon, authenticated;
GRANT ALL ON public.bus_positions TO service_role;
ALTER TABLE public.bus_positions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can read positions" ON public.bus_positions;
CREATE POLICY "Public can read positions" ON public.bus_positions FOR SELECT TO anon, authenticated USING (true);

-- Latest position per vehicle
CREATE OR REPLACE VIEW public.bus_live AS
SELECT DISTINCT ON (p.vehicle_id)
  p.vehicle_id, v.device_id, v.label, v.line_code, v.simulated,
  p.lat, p.lng, p.speed_kmh, p.heading, p.along_km, p.next_stop_code, p.recorded_at
FROM public.bus_positions p
JOIN public.bus_vehicles v ON v.id = p.vehicle_id
WHERE v.active
ORDER BY p.vehicle_id, p.recorded_at DESC;

GRANT SELECT ON public.bus_live TO anon, authenticated;