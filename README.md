# SOTRAVIEW — application web de suivi des bus SOTRACO

**SOTRAVIEW** est une application web (installable comme une appli mobile) qui permet de **suivre en temps réel les bus SOTRACO de Ouagadougou**, de trouver un itinéraire et d'écouter les annonces en **français, mooré et dioula**. Projet réalisé pour **HackEPO 2026**.

- 🌐 Application en ligne : https://tanstack-start-ts.dzunyetoyaogabriel.workers.dev
- 🔧 Prototype physique (boîtier GPS embarqué) : dépôt `sotraview-traceur`

## Fonctionnalités

| Page | Ce qu'elle fait |
|---|---|
| **Itinéraire** | Calcule le meilleur trajet entre deux points (algorithme de Dijkstra, pénalités de correspondance, marche à pied, distance de Haversine) |
| **Direct** | Suit les bus en temps réel et affiche la vitesse et les temps d'arrivée à un arrêt |
| **Carte** | Tracé des lignes, arrêts de la ligne suivie, position des bus (pastille façon Google Maps), écoles et lieux importants, 4 fonds de carte dont le satellite |
| **Lignes / Arrêts** | Fiches des lignes et des arrêts, prochains passages, tarifs |
| **Assistant vocal** | Lit le trajet à voix haute en français (synthèse du navigateur), en **mooré** et en **dioula** (enregistrements de l'équipe : 76 phrases et 111 noms d'arrêts par langue) |
| **Signalements** | Les usagers signalent un problème (bus, arrêt) |
| **Traceur** | Page de contrôle des boîtiers GPS (dernière position reçue, état en ligne) |
| **Hors ligne / PWA** | Installable sur téléphone, mise en cache des fonds de carte et des pages |

## Architecture

```
 Boîtier GPS (ESP32)  ──HTTPS──▶  /api/ingest  ──▶  Supabase (positions, jetons hachés)
                                         │                         │
                              (Cloudflare Worker)                ▼
 Navigateur / téléphone  ◀──────  Application React  ◀──  Realtime / requêtes
```

- **TanStack Start** (React 19 + Vite + Nitro) déployé sur **Cloudflare Workers**
- **Tailwind CSS v4** pour le style, **Leaflet** pour la carte
- **Supabase** : arrêts, lignes, positions des bus, signalements
- Réception des positions : route `src/routes/api.ingest.ts`, vérification du jeton secret de chaque bus (stocké haché), limitation à une position toutes les 2 s par bus

## Lancer en local

Pré-requis : Node.js 20 ou plus et npm.

```bash
git clone <url-du-depot>
cd sotraview-app
cp .env.example .env     # puis remplir avec les clés publiques de votre projet Supabase
npm install
npm run dev
```

L'appli est servie sur http://localhost:8080 (ou le port affiché par Vite).

## Base de données

Le schéma et les données (arrêts, lignes SOTRACO) sont dans `supabase/migrations/`. Pour recréer la base sur un autre projet Supabase, exécuter les migrations dans l'ordre dans l'éditeur SQL. Les scripts utiles pour les bus réels sont dans `tools/sql/`.

## Déploiement (Cloudflare Workers)

```bash
npm run build
npx wrangler deploy
```

Après un déploiement, fermer et rouvrir l'appli sur le téléphone (réinstaller si l'ancienne version reste en cache).

## Outils

| Fichier | Rôle |
|---|---|
| `tools/simulate-tracker.mjs` | Envoie de fausses positions pour tester la chaîne sans matériel |
| `tools/check-chain.mjs` | Vérifie la chaîne complète appli → base de données |
| `tools/split_stops.py` | Découpe un enregistrement continu en un clip par arrêt (voix mooré / dioula) |
| `tools/stops-tier1.csv`, `tools/stops-tier2.csv` | Listes des noms d'arrêts à enregistrer |

## Sécurité

- Le fichier `.env` n'est **pas** versionné (voir `.env.example`). Seules des clés publiques (« publishable ») sont utilisées côté navigateur.
- Les jetons des boîtiers GPS sont stockés **hachés** (SHA-256) dans la base ; le jeton en clair n'est affiché qu'à la création du bus.

## Limites connues

- Les positions affichées dépendent du boîtier GPS ; sans boîtier, les bus sont simulés.
- Les lieux importants (écoles, hôpitaux, marchés…) sont déduits des noms d'arrêts.
- Quelques avertissements de typage TypeScript existent mais ne bloquent pas la compilation.

## Équipe et licence

Projet HackEPO 2026 — Team wemmenba, Ouagadougou (Burkina Faso). Licence MIT (voir `LICENSE`).
