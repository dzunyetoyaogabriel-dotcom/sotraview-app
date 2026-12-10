-- SOTRACO Ouagadougou network

CREATE TABLE public.stops (
  code text PRIMARY KEY,
  name text NOT NULL,
  district text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.bus_lines (
  code text PRIMARY KEY,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#0f766e',
  headway_min integer NOT NULL DEFAULT 20,
  first_departure time NOT NULL DEFAULT '05:30',
  last_departure time NOT NULL DEFAULT '20:30',
  fare_fcfa integer NOT NULL DEFAULT 200,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.line_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  line_code text NOT NULL REFERENCES public.bus_lines(code) ON DELETE CASCADE,
  stop_code text NOT NULL REFERENCES public.stops(code) ON DELETE CASCADE,
  position integer NOT NULL,
  minutes_from_start integer NOT NULL,
  UNIQUE (line_code, position)
);

CREATE INDEX line_stops_stop_idx ON public.line_stops(stop_code);

GRANT SELECT ON public.stops TO anon, authenticated;
GRANT SELECT ON public.bus_lines TO anon, authenticated;
GRANT SELECT ON public.line_stops TO anon, authenticated;
GRANT ALL ON public.stops TO service_role;
GRANT ALL ON public.bus_lines TO service_role;
GRANT ALL ON public.line_stops TO service_role;

ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bus_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.line_stops ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Arrets publics" ON public.stops FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Lignes publiques" ON public.bus_lines FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Dessertes publiques" ON public.line_stops FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.stops (code, name, district, lat, lng) VALUES
('NATION','Place de la Nation','Baskuy',12.3686,-1.5275),
('GARE_SOTRACO','Gare centrale SOTRACO','Baskuy',12.3702,-1.5312),
('ROOD_WOKO','Grand Marché Rood Woko','Baskuy',12.3672,-1.5245),
('CATHEDRALE','Cathédrale de Ouagadougou','Baskuy',12.3735,-1.5220),
('UNITE_AFRICAINE','Rond-point de l''Unité Africaine','Baskuy',12.3628,-1.5169),
('NATIONS_UNIES','Rond-point des Nations Unies','Baskuy',12.3595,-1.5253),
('PATTE_OIE','Patte d''Oie','Boulmiougou',12.3348,-1.5342),
('OUAGA2000','Ouaga 2000 Centre','Boulmiougou',12.3081,-1.4988),
('KARPALA','Karpala','Boulmiougou',12.3122,-1.4726),
('BALKUY','Balkuy','Boulmiougou',12.2963,-1.5322),
('NAGRIN','Nagrin','Boulmiougou',12.3007,-1.5561),
('PISSY','Marché de Pissy','Boulmiougou',12.3446,-1.5757),
('CISSIN','Cissin','Boulmiougou',12.3521,-1.5602),
('GOUNGHIN','Gounghin Marché','Baskuy',12.3639,-1.5477),
('KAMSAOGHIN','Kamsaoghin','Baskuy',12.3712,-1.5352),
('UNIVERSITE','Université Joseph Ki-Zerbo','Nongr-Massom',12.3856,-1.5045),
('ZOGONA','Zogona','Nongr-Massom',12.3789,-1.4975),
('DASSASGHO','Marché de Dassasgho','Nongr-Massom',12.3830,-1.4776),
('WEMTENGA','Wemtenga','Nongr-Massom',12.3742,-1.4855),
('SOMGANDE','Somgandé','Nongr-Massom',12.4046,-1.4842),
('TANGHIN','Tanghin','Nongr-Massom',12.4008,-1.5182),
('KOSSODO','Zone industrielle Kossodo','Nongr-Massom',12.4176,-1.4685),
('NIOKO','Nioko II','Nongr-Massom',12.4198,-1.4485),
('SAABA','Saaba','Saaba',12.4058,-1.4149),
('KALGONDIN','Kalgondin','Saaba',12.3985,-1.4372),
('LARLE','Larlé','Baskuy',12.3811,-1.5292),
('KILWIN','Kilwin','Baskuy',12.3878,-1.5375),
('SILMIOUGOU','Silmiougou','Sig-Noghin',12.4025,-1.5510),
('BASSINKO','Bassinko','Sig-Noghin',12.4238,-1.5810),
('TAMPOUY','Tampouy','Sig-Noghin',12.3982,-1.5628),
('CITE_AZIMMO','Cité AZIMMO','Sig-Noghin',12.4113,-1.5735),
('ZONE_BOIS','Zone du Bois','Nongr-Massom',12.3729,-1.5058),
('HOPITAL_YO','CHU Yalgado Ouédraogo','Baskuy',12.3762,-1.5155),
('STADE_4AOUT','Stade du 4-Août','Baskuy',12.3554,-1.5106),
('AEROPORT','Aéroport de Ouagadougou','Baskuy',12.3532,-1.5124),
('SIAO','SIAO','Boulmiougou',12.3402,-1.5178),
('BONHEUR_VILLE','Bonheur Ville','Boulmiougou',12.3213,-1.5478),
('KOULOUBA','Koulouba','Baskuy',12.3660,-1.5170),
('PASPANGA','Paspanga','Baskuy',12.3760,-1.5230),
('SANKARIARE','Sankariaré','Baskuy',12.3889,-1.5192);

INSERT INTO public.bus_lines (code, name, color, headway_min, first_departure, last_departure, fare_fcfa) VALUES
('L1','Gare centrale ↔ Université Ki-Zerbo','#0f766e',12,'05:30','21:00',200),
('L2','Place de la Nation ↔ Ouaga 2000','#b45309',15,'05:45','20:30',200),
('L3','Gare centrale ↔ Pissy','#7c2d12',15,'05:30','20:45',200),
('L4','Nation ↔ Saaba','#1d4ed8',20,'06:00','20:00',250),
('L5','Tampouy ↔ Dassasgho','#9d174d',18,'05:45','20:30',200),
('L6','Gare centrale ↔ Kossodo','#4d7c0f',25,'06:00','19:30',250),
('L7','Nation ↔ Bassinko','#6d28d9',25,'06:00','19:45',250),
('L8','Aéroport ↔ Tanghin','#0369a1',20,'06:15','20:15',200);

INSERT INTO public.line_stops (line_code, stop_code, position, minutes_from_start) VALUES
('L1','GARE_SOTRACO',1,0),('L1','NATION',2,4),('L1','ROOD_WOKO',3,8),('L1','CATHEDRALE',4,12),('L1','PASPANGA',5,16),('L1','HOPITAL_YO',6,20),('L1','ZONE_BOIS',7,25),('L1','UNIVERSITE',8,31),('L1','ZOGONA',9,36),
('L2','NATION',1,0),('L2','UNITE_AFRICAINE',2,5),('L2','NATIONS_UNIES',3,9),('L2','STADE_4AOUT',4,14),('L2','SIAO',5,19),('L2','PATTE_OIE',6,25),('L2','OUAGA2000',7,33),('L2','KARPALA',8,41),
('L3','GARE_SOTRACO',1,0),('L3','KAMSAOGHIN',2,4),('L3','GOUNGHIN',3,9),('L3','CISSIN',4,16),('L3','PISSY',5,23),('L3','BONHEUR_VILLE',6,31),('L3','NAGRIN',7,38),
('L4','NATION',1,0),('L4','KOULOUBA',2,4),('L4','ZONE_BOIS',3,9),('L4','WEMTENGA',4,15),('L4','DASSASGHO',5,20),('L4','KALGONDIN',6,29),('L4','SAABA',7,36),
('L5','TAMPOUY',1,0),('L5','SILMIOUGOU',2,6),('L5','KILWIN',3,12),('L5','LARLE',4,16),('L5','PASPANGA',5,20),('L5','ZONE_BOIS',6,26),('L5','WEMTENGA',7,32),('L5','DASSASGHO',8,37),
('L6','GARE_SOTRACO',1,0),('L6','CATHEDRALE',2,5),('L6','SANKARIARE',3,10),('L6','TANGHIN',4,16),('L6','SOMGANDE',5,23),('L6','KOSSODO',6,31),('L6','NIOKO',7,38),
('L7','NATION',1,0),('L7','KAMSAOGHIN',2,4),('L7','KILWIN',3,10),('L7','SILMIOUGOU',4,16),('L7','TAMPOUY',5,21),('L7','CITE_AZIMMO',6,28),('L7','BASSINKO',7,35),
('L8','AEROPORT',1,0),('L8','STADE_4AOUT',2,4),('L8','NATIONS_UNIES',3,9),('L8','ROOD_WOKO',4,14),('L8','NATION',5,17),('L8','CATHEDRALE',6,21),('L8','SANKARIARE',7,26),('L8','TANGHIN',8,32);