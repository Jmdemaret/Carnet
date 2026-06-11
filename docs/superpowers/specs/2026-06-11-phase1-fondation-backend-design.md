# Phase 1 — Sous-projet 1.A : Fondation backend + lecture réelle

_Spec de design — 2026-06-11_

## Contexte

Le frontend complet de **Carnet — Suivi & bulletins FW-B** existe (React + Vite,
9 modules) et tourne sur des **données mock** (`src/data.js`) avec des flux IA
simulés côté client. La Phase 1 vise à mettre ce socle en production. Phase 1
étant trop large pour un seul cycle, elle est découpée en sous-projets ; ce
document cadre **le premier, 1.A**.

Décisions déjà actées avec l'utilisateur :

- **Stack backend** : Node + Fastify + Prisma.
- **Base de données** : SQLite (fichier local), schéma conçu pour rester
  portable vers PostgreSQL.
- **Structure** : Approche A — monorepo, dossier `server/` ajouté à côté du
  frontend (aucun fichier frontend déplacé), proxy Vite `/api` → Fastify.
- **Périmètre 1.A** : Fondation + lecture réelle (pas d'écriture).

## Objectif

Remplacer les mocks **en lecture** du parcours quotidien de l'enseignant par une
vraie API adossée à une base de données, avec authentification et rôles côté
serveur. À la fin de 1.A : on se connecte, et Tableau de bord / Élèves / Fiche
élève / Bulletin affichent des données issues de la BD, calculées côté serveur.

### Critères de réussite

1. `npm run dev` à la racine lance le frontend **et** le backend.
2. Un écran de login authentifie un compte seedé ; le token est conservé.
3. Les 4 écrans du parcours quotidien lisent l'API (plus de `src/data.js` pour
   ces écrans).
4. Les moyennes form/cert/pondérée sont **calculées côté serveur** à partir de
   vraies lignes Grade, pas fabriquées.
5. Tout `/api` (sauf login) exige un JWT valide.
6. Les tests serveur passent (calcul des moyennes + endpoints).

## Périmètre

### Dans le périmètre (1.A)

- Scaffold `server/` : Fastify, Prisma, `@fastify/jwt`, bcrypt, Vitest.
- Schéma Prisma complet (toutes les entités cœur ; le schéma est défini une fois,
  même si seules les lectures sont exposées maintenant).
- Seed depuis les shapes de `src/data.js`, **création de vraies Evaluation +
  Grade**.
- Auth : login, JWT, `GET /me`, middleware `requireAuth` + `requireRole`.
- Endpoints **lecture seule** : periods, subjects, classes, students (liste +
  détail), bulletin.
- Frontend : `src/api.js`, `AuthContext`, écran de login, bascule des 4 écrans
  (Tableau de bord, Élèves, Fiche élève, Bulletin) vers l'API.

### Hors périmètre (sous-projets ultérieurs)

- Toute **écriture** : encodage des cotes, tiroirs d'édition Admin, ajout de
  notes de comportement.
- CRUD Administration en réel.
- Génération PDF côté serveur (l'impression navigateur actuelle reste).
- Vraie IA (remarques, extraction de thèmes, injection) — restent simulées.
- Modules Analyse / Programme / Parents câblés à l'API — restent en mock.
- Portail parents, horaires/planning, multi-établissement, refresh tokens,
  application stricte de la portée multi-classes.

## Architecture & structure

Aucun fichier frontend existant n'est déplacé.

```
PROJET/Bulletin/
  index.html, vite.config.js, src/   ← frontend inchangé (proxy /api ajouté à vite.config.js)
  package.json                       ← + scripts dev (concurrently), seed ; + concurrently en devDep
  server/
    package.json                     ← fastify, @fastify/jwt, @prisma/client, bcrypt, prisma, vitest
    .env                             ← DATABASE_URL="file:./prisma/dev.db", JWT_SECRET
    .gitignore                       ← prisma/dev.db, node_modules, .env
    prisma/
      schema.prisma
      seed.js                        ← peuple la BD (réutilise les valeurs de src/data.js)
    src/
      app.js                         ← build l'instance Fastify + enregistre plugins/routes
      server.js                      ← démarre app sur le port 3001
      prisma.js                      ← PrismaClient singleton
      auth/
        plugin.js                    ← @fastify/jwt, decorate requireAuth / requireRole
        routes.js                    ← POST /api/auth/login, GET /api/auth/me
      routes/
        periods.js, subjects.js, classes.js, students.js, bulletin.js
      services/
        grades.js                    ← calcul moyennes form/cert/pondérée, tendance
    test/
      grades.test.js                 ← unitaire sur services/grades
      api.test.js                    ← intégration endpoints sur BD SQLite de test
```

**Dev** : Vite (port 5173) proxifie `/api` → `http://localhost:3001`. **Prod**
(plus tard) : même origin, zéro CORS.

Le `package.json` racine reste celui du frontend (Approche A) ; `server/` a son
propre `package.json`. Scripts racine :

- `dev` : `concurrently "vite" "npm --prefix server run dev"`
- `seed` : `npm --prefix server run seed`

## Modèle de données (Prisma)

Contraintes SQLite : pas d'enum ni de scalaire `[]` natif. On utilise des champs
`String` (valeurs validées applicativement) et des tables de jointure. Tous les
identifiants sont des entiers auto-incrémentés sauf mention contraire.

- **Period** — `code` (P1|P2|P3, unique), `label`, `debut` (DateTime), `fin`
  (DateTime), `courante` (Bool), `anneeScolaire` (String, ex. "2025-2026").
- **Subject** — `nom`, `abbr`, `hue` (Int), `pondForm` (Int), `pondCert` (Int),
  `active` (Bool).
- **User** — `nom`, `email` (unique), `passwordHash`, `role`
  (direction|titulaire|enseignant|educateur), `scope` (String), `actif` (Bool).
- **Klass** — `nom`, `niveau`, `titulaireId` (→ User, nullable), `anneeScolaire`,
  `active` (Bool).
- **ClassSubject** — jointure `klassId` × `subjectId` (le tableau `cours`).
- **Student** — `prenom`, `nom`, `klassId` (→ Klass), `style` (String), `comp`
  (Float, score comportement /5), `part` (Float, score participation /5), `focus`
  (Bool), `risk` (Bool). `comp`/`part` sont des scores dénormalisés seedés
  directement (leur dérivation depuis les entrées de comportement est hors
  périmètre 1.A).
- **Trouble** — `code` (unique, ex. "tdah"), `label`. Catalogue seedé.
- **StudentTrouble** — jointure `studentId` × `troubleCode` (les aménagements).
- **Style** — `label` (unique). Catalogue (éditable dans un sous-projet ultérieur).
- **Evaluation** — `subjectId`, `klassId`, `periodId`, `titre`, `type`
  (form|cert), `date` (String "JJ/MM" pour coller au mock ; voir Décisions),
  `ponderation` (Int), `bareme` (Int), `encoded` (Bool).
- **EvaluationTheme** — `evaluationId`, `label` (les thèmes d'une éval).
- **Grade** — `evaluationId`, `studentId`, `note` (Float, nullable). Unicité
  (`evaluationId`, `studentId`).
- **BehaviorMotif** — `category` (pos|neg|neutre), `label`. Catalogue seedé.
- **BehaviorEntry** — `studentId`, `date` (String "JJ/MM"), `type`
  (pos|neg|neutre), `motif`, `subjectId` (nullable), `note` (String).
- **Competency** — `subjectId`, `theme`, `comp`. Référentiel programme.
- **EvaluationCompetency** — jointure `evaluationId` × `competencyId` (sert au
  calcul de couverture, exploité par le module Programme ultérieurement).
- **ParentMessage** — `studentId` (nullable si broadcast), `canal`
  (comportement|bulletin|general), `date` (String "JJ/MM"), `titre`, `lu` (Bool),
  `direction` (in|out), `broadcast` (Bool).

### Calcul des résultats (services/grades.js)

Pour un élève et une matière sur une période :

- `form` = moyenne des notes des évaluations `type=form` (ramenées /10 via
  `note / bareme * 10`).
- `cert` = idem pour `type=cert`.
- `pondere` = `(form * subject.pondForm + cert * subject.pondCert) / 100`.
- Moyenne générale élève = moyenne des `pondere` sur toutes les matières.
- `tend` (tendance vs période précédente) : différence de moyenne générale entre
  la période demandée et la précédente, si elle existe ; sinon 0.

Toutes les valeurs arrondies à 1 décimale (`round1`).

**Important pour le seed** : pour que `tend` soit réellement calculée (et non 0
partout), le seed peuple les notes de **P1 et P2** (même logique de génération,
deux périodes). La tendance par matière et la tendance générale en découlent.

## Authentification & rôles

- `POST /api/auth/login` `{ email, password }` → `{ token, user }`. Vérifie
  `bcrypt.compare`. 401 si échec ou compte inactif.
- `GET /api/auth/me` → `user` décodé du JWT (sans le hash).
- Plugin auth : `app.decorate("requireAuth")` (vérifie le JWT, sinon 401) appliqué
  en `preHandler` sur toutes les routes `/api` sauf `/api/auth/login`.
- `requireRole(...roles)` disponible (utilisé dès les sous-projets en écriture).
- **Seed des comptes** : les 6 entrées `STAFF`, `email` dérivé
  (`prenom.nom@carnet.be`, en minuscules), `passwordHash` d'un mot de passe dev
  commun **`carnet2026`** (à changer ; documenté comme non-production). Compte par
  défaut suggéré à la connexion : Camille Lambert (titulaire 3e B).
- **Portée** : le guard expose `request.user` (id, role, scope) ; l'application
  stricte (un titulaire ne lit que sa classe) est amorcée mais non bloquante en
  1.A puisqu'une seule classe (3e B) est réellement peuplée d'élèves.

## Contrats API (lecture seule)

Toutes les réponses en JSON. Périodes passées en query `?period=P2` (défaut P2,
la période courante seedée).

- `GET /api/periods` → `[{ code, label, courante }]`
- `GET /api/subjects` → `[{ id, nom, abbr, hue, pondForm, pondCert }]`
- `GET /api/classes` → `[{ id, nom, niveau, titulaire, effectif, subjects: [...] }]`
- `GET /api/classes/:id/students?period=P2` →
  `[{ id, prenom, nom, moy, tend, comp, part, style, amenagements: [code], focus, risk }]`
  (`moy`/`tend` calculés serveur).
- `GET /api/students/:id?period=P2` →
  `{ id, prenom, nom, klass, style, amenagements: [{code,label}], moy, tend,
     results: [{ subject, form, cert, pondere, tend, evals: [{date,type,titre,note,bareme}] }],
     comportement: [{date,type,motif,matiere,note}] }`
- `GET /api/students/:id/bulletin?period=P2` →
  `{ student, period, moy, results: [{subject, form, cert, pondere}],
     lacunes: [{theme}], anneeScolaire, klass }`

## Intégration frontend

- `src/api.js` : wrapper `fetch` (base `/api`), injecte `Authorization: Bearer
  <token>` depuis `localStorage`, gère 401 → déconnexion.
- `src/auth.jsx` : `AuthContext` (user, token, login, logout) + écran de login
  minimal (email + mot de passe, pré-rempli en dev avec le compte titulaire).
- `App.jsx` : si non authentifié → écran login ; sinon l'app actuelle. Le `user`
  réel remplace le « C. Lambert » codé en dur dans la sidebar.
- Bascule des 4 écrans vers l'API avec état chargement/erreur :
  - **Dashboard** : `GET /api/classes/:id/students` + agrégats. La moyenne de
    classe et le nombre d'élèves en difficulté sont calculés depuis les données
    API. Les deux cartes « évaluations encodées » et « couverture programme »
    **restent statiques en 1.A** (leur calcul réel relève des sous-projets
    Cotes et Programme, hors périmètre).
  - **Eleves** : `GET /api/classes/:id/students`.
  - **Eleve** : `GET /api/students/:id` (remplace `seededResults`).
  - **Bulletin** : `GET /api/students/:id/bulletin` + liste élèves.
- Les couleurs de matières viennent désormais de `GET /api/subjects` (plus de
  constante locale pour ces écrans).
- Analyse, Programme, Parents et toutes les écritures **restent sur `src/data.js`**
  pour l'instant ; `data.js` n'est pas supprimé.

## Tests

- **Unitaire** (`test/grades.test.js`) : `services/grades` — vérifie form/cert/
  pondérée et la moyenne générale sur un jeu de notes connu, et le cas « aucune
  note » (null, pas 0).
- **Intégration** (`test/api.test.js`) : démarre Fastify sur une BD SQLite de
  test seedée, vérifie login (200/401), `requireAuth` (401 sans token), et la
  forme + cohérence des réponses students/bulletin.
- `npm --prefix server test` exécute Vitest.

## Décisions & risques

- **Dates en String "JJ/MM"** : on conserve le format du mock pour ne pas
  retoucher l'affichage frontend en 1.A. Dette assumée ; à migrer en `DateTime`
  quand l'écriture des évaluations arrivera (sous-projet cotes).
- **Mot de passe dev commun** : acceptable pour un seed de démo, jamais en prod.
  Documenté dans le README serveur.
- **Données de santé (aménagements)** : exposées en lecture en 1.A sans le
  dispositif RGPD complet (chiffrement, journal d'accès). **Acceptable
  uniquement sur données mock** ; le cadre RGPD est un prérequis bloquant avant
  toute vraie donnée d'élève (Phase 2). À rappeler explicitement.
- **Portabilité Postgres** : pas d'enum/array natifs, pas de type SQLite
  spécifique ; la bascule se limitera au `provider` + types de migration.
- **Cohérence des moyennes** : le seed doit générer des notes telles que les
  moyennes restent plausibles (proches de l'esprit du mock) pour ne pas
  dérouter ; le test unitaire fige la formule, pas les valeurs seedées.

## Suite (après 1.A)

Sous-projets Phase 1 suivants, chacun son cycle spec → plan → implémentation :
1.B Encodage des cotes (écriture) · 1.C Admin CRUD · 1.D Bulletin PDF serveur ·
1.E Analyse sur données réelles.
