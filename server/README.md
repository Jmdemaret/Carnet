# Carnet — Backend (Phase 1.A)

API Fastify + Prisma/SQLite pour la lecture des données du parcours enseignant.

## Démarrage

Depuis la racine du projet :

    npm run server:install
    cp server/.env.example server/.env        # puis ajuster JWT_SECRET
    npm --prefix server run migrate -- --name init   # crée server/prisma/dev.db
    npm run seed                              # peuple la base (P1 + P2)
    npm run dev                               # frontend (5173) + API (3001)

`npm run dev` lance le frontend et l'API ensemble (via `concurrently`). Le
frontend appelle `/api/...`, proxifié vers l'API par Vite. Ouvrir
**http://localhost:5173** (ne jamais ouvrir `index.html` en `file://`).

## Comptes de démonstration

Tous les comptes seedés partagent le mot de passe **carnet2026**
(démo uniquement — jamais en production).

- camille.lambert@carnet.be — titulaire 3e B (compte par défaut, pré-rempli au login)
- luis.garcia@carnet.be — direction

## Tests

    npm --prefix server test

15 tests (Vitest) : calcul des moyennes + endpoints (auth, lecture).

## Ports & configuration

- L'API écoute sur **`API_PORT`** (défaut **3001**). On n'utilise volontairement
  pas la variable générique `PORT` : certains harnais de dev (preview Vite, PaaS)
  l'injectent pour le serveur web, ce qui ferait entrer l'API en collision avec
  le frontend.
- `DATABASE_URL="file:./dev.db"` est résolu **relativement à `server/prisma/`**
  (emplacement du schéma), donc la base vit dans `server/prisma/dev.db`.
- `server/.env` est gitignored. Voir `server/.env.example` pour le gabarit.
- **IA (Phase 2.A)** : la génération de remarques de bulletin appelle l'API
  Anthropic (modèle `claude-haiku-4-5`). Renseigner `ANTHROPIC_API_KEY` dans
  `server/.env` pour l'activer ; sans clé, l'endpoint
  `POST /api/students/:id/bulletin/remark` renvoie 503 et l'UI affiche
  « IA non configurée ». La clé reste côté serveur (jamais exposée au frontend).

## Notes

- SQLite en dev ; schéma conçu portable PostgreSQL (changer `provider` +
  `DATABASE_URL`, pas d'enum/array natifs utilisés).
- Endpoints en **lecture seule** (Phase 1.A). Écritures (encodage des cotes,
  CRUD admin), IA réelle, génération PDF serveur et cadre RGPD des données
  sensibles : sous-projets ultérieurs (1.B → 1.E, puis Phase 2).
- Les écrans Analyse / Programme / Parents et tous les flux d'écriture du
  frontend tournent encore sur les données mock (`src/data.js`).
