# SOTRAVIEW — mises à jour et mode hors ligne

## Comment une appli déjà installée se met à jour
1. À chaque `build`, un identifiant de version est fixé (`vite.config.ts` → `__APP_BUILD__`).
   Le serveur le publie sur `/api/version`.
2. L'appli installée interroge `/api/version` à l'ouverture, au retour sur l'appli, au retour
   de la connexion et toutes les 10 minutes. Si la valeur diffère de la sienne, un bandeau
   propose « Mettre à jour » ou « Plus tard » (nouveau rappel dans 1 heure).
3. Mise à jour automatique sans interrompre : si l'appli vient de s'ouvrir (moins de 45 s), elle se
   met à jour toute seule ; sinon le bandeau s'affiche et la mise à jour se fait dès que la personne
   quitte l'appli. Favoris, trajets et réglages (localStorage) sont conservés.
4. Si `public/sw.js` change, le nouveau service worker attend aussi l'accord de la personne.

**À ne pas faire** : changer le nom des caches dans `public/sw.js` sans raison. Si vous
modifiez la logique du service worker, augmentez `VERSION` en haut du fichier.

## Ce qui marche hors ligne
- Lignes, arrêts, horaires, itinéraires : copie locale (localStorage), calculs dans le navigateur.
- Favoris, trajets récents.
- Voix mooré et dioula, après « Préparer le mode hors ligne » (Paramètres).
- Pages principales et leurs fichiers : gardés automatiquement dès l'installation (sans bouton).
  Fonds de carte déjà consultés (300 maximum).
- NE marche PAS hors ligne : positions GPS en direct, signalements, fonds de carte jamais vus.

## Après une mise à jour
Les voix et pages gardées sont remplacées en arrière-plan à l'ouverture suivante (le mode
hors ligne n'est jamais vidé). Les anciens fichiers de l'appli sont supprimés.
Si les extraits vocaux changent (nouveaux enregistrements), ils arrivent par ce chemin.

## À tester sur un vrai téléphone (5 minutes)
1. Ouvrir l'appli (https), Paramètres → « Installer SOTRAVIEW ».
2. Paramètres → « Préparer le mode hors ligne » (bonne connexion).
3. Mode avion, rouvrir l'appli : accueil, une ligne, un itinéraire, la voix.
4. Déployer une nouvelle version, rouvrir l'appli connectée : le bandeau doit apparaître.
