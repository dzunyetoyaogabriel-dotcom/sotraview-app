#!/usr/bin/env python3
"""Découpe un enregistrement continu (noms d'arrêts lus à la suite, pause entre chaque)
en un fichier mp3 par arrêt, nommé d'après la liste stops-tierN.csv.

Usage : python3 tools/split_stops.py enregistrement.m4a tools/stops-tier1.csv mos --debut 1 --fin 20
        (langue : mos ou dyu) -> écrit dans public/voice/<langue>/stops/
Réglages si le nombre de morceaux ne correspond pas : --silence-db -35 --pause 0.6
"""
import argparse, csv, os, re, subprocess, sys, tempfile

ap = argparse.ArgumentParser()
ap.add_argument("audio"); ap.add_argument("liste"); ap.add_argument("lang", choices=["mos", "dyu"])
ap.add_argument("--silence-db", type=float, default=-35.0, help="seuil de silence (dB)")
ap.add_argument("--pause", type=float, default=0.6, help="durée minimale de pause entre deux noms (s)")
ap.add_argument("--out", default=None)
ap.add_argument("--debut", type=int, default=1, help="n° du premier nom de la liste dans cet enregistrement")
ap.add_argument("--fin", type=int, default=None, help="n° du dernier nom (inclus)")
a = ap.parse_args()

names = list(csv.DictReader(open(a.liste, encoding="utf-8")))
names = names[a.debut - 1 : a.fin]
out = a.out or os.path.join("public", "voice", a.lang, "stops")
os.makedirs(out, exist_ok=True)

r = subprocess.run(["ffmpeg", "-i", a.audio, "-af", f"silencedetect=noise={a.silence_db}dB:d={a.pause}", "-f", "null", "-"],
                   capture_output=True, text=True)
log = r.stderr
h, m, sec = re.search(r"Duration: (\d+):(\d+):([\d.]+)", log).groups()
total = int(h) * 3600 + int(m) * 60 + float(sec)
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]

# segments sonores = entre la fin d'un silence et le début du suivant
speech, cur = [], 0.0
for i, st in enumerate(starts):
    if st - cur > 0.15: speech.append((cur, st))
    cur = ends[i] if i < len(ends) else total
if total - cur > 0.15: speech.append((cur, total))

print(f"{len(speech)} morceaux détectés pour {len(names)} noms attendus")
if len(speech) != len(names):
    print("!! Le nombre ne correspond pas : aucun fichier écrit. Ajuste --pause / --silence-db "
          "ou refais l'enregistrement avec des pauses plus nettes.")
    for i, (s_, e_) in enumerate(speech, 1): print(f"  {i:3d}: {s_:7.2f}s -> {e_:7.2f}s ({e_-s_:.1f}s)")
    sys.exit(1)

for (s_, e_), row in zip(speech, names):
    dst = os.path.join(out, row["fichier"])
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", a.audio, "-ss", f"{max(0, s_-0.08):.3f}",
                    "-to", f"{e_+0.12:.3f}", "-vn", "-ac", "1", "-ar", "44100", "-b:a", "96k", dst], check=True)
print(f"OK : {len(names)} fichiers écrits dans {out}")
