# Phase 1.A — Fondation backend + lecture réelle — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer les mocks en lecture du parcours quotidien enseignant (Tableau de bord, Élèves, Fiche élève, Bulletin) par une vraie API Fastify + Prisma/SQLite, avec authentification JWT et calcul des moyennes côté serveur.

**Architecture:** Monorepo, Approche A. Le frontend React/Vite existant reste à la racine ; un dossier `server/` est ajouté à côté. En dev, Vite proxifie `/api` → Fastify (port 3001). SQLite via Prisma, schéma portable Postgres (pas d'enum/array natifs). Le seed crée de vraies lignes Evaluation + Grade sur P1 et P2 ; l'API calcule form/cert/pondérée/tendance.

**Tech Stack:** Node, Fastify, @fastify/jwt, Prisma + SQLite, bcryptjs, Vitest, concurrently. Frontend : React 18 + Vite (existant).

**Spec de référence :** `docs/superpowers/specs/2026-06-11-phase1-fondation-backend-design.md`

---

## File Structure

**Créés (backend) :**
- `server/package.json` — dépendances + scripts backend
- `server/.env` — `DATABASE_URL`, `JWT_SECRET`
- `server/.gitignore` — `node_modules`, `prisma/dev.db*`, `.env`
- `server/prisma/schema.prisma` — schéma complet
- `server/prisma/seed.js` — peuplement depuis les valeurs du mock
- `server/src/prisma.js` — singleton PrismaClient
- `server/src/app.js` — build Fastify (plugins + routes), exporté pour les tests
- `server/src/server.js` — démarre `app` sur le port 3001
- `server/src/auth/plugin.js` — `@fastify/jwt`, décorateurs `requireAuth`/`requireRole`
- `server/src/auth/routes.js` — `POST /api/auth/login`, `GET /api/auth/me`
- `server/src/services/grades.js` — calculs de moyennes (logique pure, testée)
- `server/src/routes/reference.js` — `GET /api/periods`, `GET /api/subjects`
- `server/src/routes/classes.js` — `GET /api/classes`, `GET /api/classes/:id/students`
- `server/src/routes/students.js` — `GET /api/students/:id`, `GET /api/students/:id/bulletin`
- `server/test/grades.test.js` — unitaire sur `services/grades`
- `server/test/api.test.js` — intégration endpoints
- `server/vitest.config.js` — config Vitest (séquentiel, BD test)

**Créés (frontend) :**
- `src/api.js` — wrapper fetch + token
- `src/auth.jsx` — `AuthContext`, `AuthProvider`, écran de login

**Modifiés (frontend) :**
- `package.json` (racine) — scripts `dev`/`server`/`seed`, devDep `concurrently`
- `vite.config.js` — proxy `/api`
- `src/main.jsx` — enrober `<App/>` dans `<AuthProvider>`
- `src/App.jsx` — portail login, `user` réel, `classId`, passe les données chargées
- `src/screens/Dashboard.jsx` — lit l'API
- `src/screens/Eleves.jsx` — lit l'API
- `src/screens/Eleve.jsx` — lit l'API (remplace `seededResults`)
- `src/screens/Bulletin.jsx` — lit l'API

`src/data.js` n'est **pas** supprimé (Analyse/Programme/Parents et les écritures continuent de l'utiliser).

---

## Task 1: Init git + scaffold serveur Fastify

**Files:**
- Create: `.gitignore` (racine), `server/package.json`, `server/.env`, `server/.gitignore`, `server/src/app.js`, `server/src/server.js`

- [ ] **Step 1: Initialiser git si nécessaire**

Run:
```bash
git rev-parse --is-inside-work-tree 2>/dev/null || git init
```
Expected: soit `true`, soit `Initialized empty Git repository`.

- [ ] **Step 2: Créer le `.gitignore` racine**

Create `.gitignore`:
```
node_modules/
dist/
server/node_modules/
server/prisma/dev.db
server/prisma/dev.db-journal
server/.env
.DS_Store
```

- [ ] **Step 3: Créer `server/package.json`**

Create `server/package.json`:
```json
{
  "name": "carnet-server",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "node src/server.js",
    "start": "node src/server.js",
    "seed": "node prisma/seed.js",
    "migrate": "prisma migrate dev",
    "generate": "prisma generate",
    "test": "vitest run"
  },
  "dependencies": {
    "@fastify/jwt": "^9.0.4",
    "@prisma/client": "^6.2.1",
    "bcryptjs": "^2.4.3",
    "fastify": "^5.2.1"
  },
  "devDependencies": {
    "prisma": "^6.2.1",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 4: Créer `server/.gitignore` et `server/.env`**

Create `server/.gitignore`:
```
node_modules/
prisma/dev.db
prisma/dev.db-journal
.env
```

Create `server/.env`:
```
DATABASE_URL="file:./prisma/dev.db"
JWT_SECRET="dev-secret-change-me"
PORT=3001
```

- [ ] **Step 5: Installer les dépendances**

Run: `npm install --no-fund --no-audit --prefix server`
Expected: installation sans erreur (peut afficher un avertissement Prisma sur `prisma generate` — normal, traité en Task 2).

- [ ] **Step 6: Créer l'app Fastify avec une route santé**

Create `server/src/app.js`:
```js
import Fastify from "fastify";

export function buildApp(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

  app.get("/api/health", async () => ({ ok: true }));

  return app;
}
```

Create `server/src/server.js`:
```js
import { buildApp } from "./app.js";

const app = buildApp({ logger: true });
const port = Number(process.env.PORT) || 3001;

app.listen({ port, host: "127.0.0.1" }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
```

- [ ] **Step 7: Démarrer le serveur et vérifier la route santé**

Run: `node server/src/server.js` (laisser tourner dans un terminal) puis dans un autre :
```bash
curl -s http://127.0.0.1:3001/api/health
```
Expected: `{"ok":true}`. Arrêter le serveur ensuite (Ctrl+C).

- [ ] **Step 8: Commit**

```bash
git add .gitignore server/package.json server/.gitignore server/src/app.js server/src/server.js
git commit -m "chore: scaffold Fastify server with health route"
```
(`server/.env` est ignoré par git — normal.)

---

## Task 2: Schéma Prisma + client

**Files:**
- Create: `server/prisma/schema.prisma`, `server/src/prisma.js`

- [ ] **Step 1: Écrire le schéma Prisma complet**

Create `server/prisma/schema.prisma`:
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

model Period {
  id            Int          @id @default(autoincrement())
  code          String       @unique
  label         String
  debut         DateTime
  fin           DateTime
  courante      Boolean      @default(false)
  anneeScolaire String
  evaluations   Evaluation[]
}

model Subject {
  id           Int             @id @default(autoincrement())
  nom          String
  abbr         String
  hue          Int
  pondForm     Int
  pondCert     Int
  active       Boolean         @default(true)
  classes      ClassSubject[]
  evaluations  Evaluation[]
  competencies Competency[]
  behavior     BehaviorEntry[]
}

model User {
  id           Int     @id @default(autoincrement())
  nom          String
  email        String  @unique
  passwordHash String
  role         String
  scope        String
  actif        Boolean @default(true)
  classes      Klass[]
}

model Klass {
  id            Int            @id @default(autoincrement())
  nom           String
  niveau        String
  titulaireId   Int?
  titulaire     User?          @relation(fields: [titulaireId], references: [id])
  anneeScolaire String
  active        Boolean        @default(true)
  subjects      ClassSubject[]
  students      Student[]
  evaluations   Evaluation[]
}

model ClassSubject {
  id        Int     @id @default(autoincrement())
  klassId   Int
  subjectId Int
  klass     Klass   @relation(fields: [klassId], references: [id])
  subject   Subject @relation(fields: [subjectId], references: [id])

  @@unique([klassId, subjectId])
}

model Student {
  id       Int              @id @default(autoincrement())
  prenom   String
  nom      String
  klassId  Int
  klass    Klass            @relation(fields: [klassId], references: [id])
  style    String
  comp     Float
  part     Float
  focus    Boolean          @default(false)
  risk     Boolean          @default(false)
  troubles StudentTrouble[]
  grades   Grade[]
  behavior BehaviorEntry[]
  messages ParentMessage[]
}

model Trouble {
  code     String           @id
  label    String
  students StudentTrouble[]
}

model StudentTrouble {
  id          Int     @id @default(autoincrement())
  studentId   Int
  troubleCode String
  student     Student @relation(fields: [studentId], references: [id])
  trouble     Trouble @relation(fields: [troubleCode], references: [code])

  @@unique([studentId, troubleCode])
}

model Style {
  id    Int    @id @default(autoincrement())
  label String @unique
}

model Evaluation {
  id           Int                    @id @default(autoincrement())
  subjectId    Int
  klassId      Int
  periodId     Int
  titre        String
  type         String
  date         String
  ponderation  Int
  bareme       Int
  encoded      Boolean                @default(false)
  subject      Subject                @relation(fields: [subjectId], references: [id])
  klass        Klass                  @relation(fields: [klassId], references: [id])
  period       Period                 @relation(fields: [periodId], references: [id])
  themes       EvaluationTheme[]
  grades       Grade[]
  competencies EvaluationCompetency[]
}

model EvaluationTheme {
  id           Int        @id @default(autoincrement())
  evaluationId Int
  label        String
  evaluation   Evaluation @relation(fields: [evaluationId], references: [id])
}

model Grade {
  id           Int        @id @default(autoincrement())
  evaluationId Int
  studentId    Int
  note         Float?
  evaluation   Evaluation @relation(fields: [evaluationId], references: [id])
  student      Student    @relation(fields: [studentId], references: [id])

  @@unique([evaluationId, studentId])
}

model BehaviorMotif {
  id       Int    @id @default(autoincrement())
  category String
  label    String
}

model BehaviorEntry {
  id        Int      @id @default(autoincrement())
  studentId Int
  date      String
  type      String
  motif     String
  subjectId Int?
  note      String
  student   Student  @relation(fields: [studentId], references: [id])
  subject   Subject? @relation(fields: [subjectId], references: [id])
}

model Competency {
  id          Int                    @id @default(autoincrement())
  subjectId   Int
  theme       String
  comp        String
  subject     Subject                @relation(fields: [subjectId], references: [id])
  evaluations EvaluationCompetency[]
}

model EvaluationCompetency {
  id           Int        @id @default(autoincrement())
  evaluationId Int
  competencyId Int
  evaluation   Evaluation @relation(fields: [evaluationId], references: [id])
  competency   Competency @relation(fields: [competencyId], references: [id])

  @@unique([evaluationId, competencyId])
}

model ParentMessage {
  id        Int      @id @default(autoincrement())
  studentId Int?
  canal     String
  date      String
  titre     String
  lu        Boolean  @default(false)
  direction String
  broadcast Boolean  @default(false)
  student   Student? @relation(fields: [studentId], references: [id])
}
```

- [ ] **Step 2: Créer la première migration et générer le client**

Run: `npm --prefix server run migrate -- --name init`
Expected: crée `server/prisma/migrations/<timestamp>_init/`, applique le schéma à `dev.db`, génère le client Prisma. Message final `Your database is now in sync with your schema.`

- [ ] **Step 3: Créer le singleton PrismaClient**

Create `server/src/prisma.js`:
```js
import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();
```

- [ ] **Step 4: Vérifier que le client se connecte**

Run:
```bash
node --input-type=module -e "import('./server/src/prisma.js').then(async m => { await m.prisma.$connect(); console.log('connected'); await m.prisma.$disconnect(); })"
```
Expected: `connected`.

- [ ] **Step 5: Commit**

```bash
git add server/prisma/schema.prisma server/prisma/migrations server/src/prisma.js
git commit -m "feat: add Prisma schema and migration for core entities"
```

---

## Task 3: Service de calcul des moyennes (TDD)

**Files:**
- Create: `server/src/services/grades.js`, `server/test/grades.test.js`, `server/vitest.config.js`

- [ ] **Step 1: Créer la config Vitest**

Create `server/vitest.config.js`:
```js
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
  },
});
```

- [ ] **Step 2: Écrire le test qui échoue**

Create `server/test/grades.test.js`:
```js
import { describe, it, expect } from "vitest";
import { round1, subjectAverages, studentAverage } from "../src/services/grades.js";

const subject = { pondForm: 30, pondCert: 70 };

describe("round1", () => {
  it("arrondit à une décimale", () => {
    expect(round1(7.26)).toBe(7.3);
    expect(round1(5)).toBe(5);
  });
});

describe("subjectAverages", () => {
  it("calcule form, cert et pondérée en ramenant /10", () => {
    const grades = [
      { type: "form", note: 8, bareme: 10 },
      { type: "form", note: 6, bareme: 10 },
      { type: "cert", note: 14, bareme: 20 }, // = 7/10
    ];
    const r = subjectAverages(grades, subject);
    expect(r.form).toBe(7); // (8+6)/2
    expect(r.cert).toBe(7); // 14/20*10
    expect(r.pondere).toBe(7); // (7*30 + 7*70)/100
  });

  it("renvoie null quand aucune note (pas 0)", () => {
    const r = subjectAverages([], subject);
    expect(r.form).toBeNull();
    expect(r.cert).toBeNull();
    expect(r.pondere).toBeNull();
  });

  it("ignore les notes nulles et gère un seul type présent", () => {
    const grades = [
      { type: "form", note: 9, bareme: 10 },
      { type: "form", note: null, bareme: 10 },
    ];
    const r = subjectAverages(grades, subject);
    expect(r.form).toBe(9);
    expect(r.cert).toBeNull();
    expect(r.pondere).toBe(9); // un seul type → pondérée = ce type
  });
});

describe("studentAverage", () => {
  it("moyenne des pondérées non nulles", () => {
    expect(studentAverage([7, 8, null, 6])).toBe(7); // (7+8+6)/3
  });
  it("null si aucune pondérée", () => {
    expect(studentAverage([null, null])).toBeNull();
  });
});
```

- [ ] **Step 3: Lancer le test pour vérifier l'échec**

Run: `npm --prefix server test`
Expected: FAIL — `Failed to resolve import "../src/services/grades.js"` (le fichier n'existe pas encore).

- [ ] **Step 4: Implémenter le service**

Create `server/src/services/grades.js`:
```js
export function round1(x) {
  return Math.round(x * 10) / 10;
}

function mean(arr) {
  if (!arr.length) return null;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

// grades: [{ type: "form"|"cert", note: number|null, bareme: number }]
// subject: { pondForm, pondCert }
export function subjectAverages(grades, subject) {
  const norm = (g) => (g.note / g.bareme) * 10;
  const form = grades.filter((g) => g.type === "form" && g.note != null).map(norm);
  const cert = grades.filter((g) => g.type === "cert" && g.note != null).map(norm);

  const formAvg = mean(form);
  const certAvg = mean(cert);

  let pondere = null;
  if (formAvg != null && certAvg != null) {
    pondere = (formAvg * subject.pondForm + certAvg * subject.pondCert) / 100;
  } else if (formAvg != null) {
    pondere = formAvg;
  } else if (certAvg != null) {
    pondere = certAvg;
  }

  return {
    form: formAvg == null ? null : round1(formAvg),
    cert: certAvg == null ? null : round1(certAvg),
    pondere: pondere == null ? null : round1(pondere),
  };
}

// ponderes: (number|null)[] — pondérées par matière
export function studentAverage(ponderes) {
  const vals = ponderes.filter((p) => p != null);
  if (!vals.length) return null;
  return round1(vals.reduce((a, b) => a + b, 0) / vals.length);
}
```

- [ ] **Step 5: Lancer le test pour vérifier le succès**

Run: `npm --prefix server test`
Expected: PASS — tous les tests verts.

- [ ] **Step 6: Commit**

```bash
git add server/src/services/grades.js server/test/grades.test.js server/vitest.config.js
git commit -m "feat: add grade averaging service with tests"
```

---

## Task 4: Script de seed

**Files:**
- Create: `server/prisma/seed.js`

- [ ] **Step 1: Écrire le seed**

Les valeurs reprennent celles de `src/data.js` (mêmes élèves, matières, troubles). Le seed crée des notes sur **P1 et P2** pour que la tendance se calcule. Le générateur de notes est déterministe (seed par élève) pour des résultats reproductibles.

Create `server/prisma/seed.js`:
```js
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const DEV_PASSWORD = "carnet2026";

const SUBJECTS = [
  { nom: "Français", abbr: "FR", hue: 12, pondForm: 40, pondCert: 60 },
  { nom: "Mathématiques", abbr: "MA", hue: 255, pondForm: 30, pondCert: 70 },
  { nom: "Néerlandais", abbr: "NL", hue: 40, pondForm: 50, pondCert: 50 },
  { nom: "Anglais", abbr: "AN", hue: 300, pondForm: 50, pondCert: 50 },
  { nom: "Sciences", abbr: "SC", hue: 150, pondForm: 35, pondCert: 65 },
  { nom: "Histoire", abbr: "HI", hue: 65, pondForm: 40, pondCert: 60 },
  { nom: "Géographie", abbr: "GE", hue: 195, pondForm: 40, pondCert: 60 },
  { nom: "EPC", abbr: "EP", hue: 230, pondForm: 60, pondCert: 40 },
];

const TROUBLES = [
  { code: "tdah", label: "Trouble déficitaire de l'attention" },
  { code: "dyslex", label: "Trouble de la lecture" },
  { code: "dyscal", label: "Trouble du calcul" },
  { code: "dysor", label: "Trouble de l'orthographe" },
  { code: "dyspra", label: "Trouble de la coordination" },
  { code: "hp", label: "Haut potentiel" },
];

const STYLES = ["Visuel", "Auditif", "Kinesthésique", "Lecture/écriture", "Logique"];

const MOTIFS = {
  pos: ["Participation active", "Entraide", "Travail soigné", "Progrès notable", "Autonomie"],
  neg: ["Devoir non remis", "Bavardages", "Matériel oublié", "Retard", "Manque de respect"],
  neutre: ["Aménagement appliqué", "Absence justifiée", "Entretien parents"],
};

const ROLE_OF = { direction: "direction", titulaire: "titulaire", enseignant: "enseignant", educateur: "educateur" };
const STAFF = [
  { nom: "Camille Lambert", role: "titulaire", scope: "3e B" },
  { nom: "Marc Denis", role: "titulaire", scope: "3e A" },
  { nom: "Sophie Moreau", role: "enseignant", scope: "Mathématiques · 3e-4e" },
  { nom: "Anne Petit", role: "enseignant", scope: "Français · 4e" },
  { nom: "Luis Garcia", role: "direction", scope: "Établissement" },
  { nom: "Karim Haddad", role: "educateur", scope: "3e-4e" },
];

const STUDENTS = [
  { prenom: "Nora", nom: "El Amrani", moy: 5.9, comp: 3.6, part: 2.9, amen: ["tdah", "dyslex"], style: "Kinesthésique", focus: true },
  { prenom: "Liam", nom: "Vandenberghe", moy: 8.2, comp: 4.6, part: 4.4, amen: [], style: "Logique" },
  { prenom: "Inès", nom: "Diallo", moy: 7.4, comp: 4.2, part: 4.0, amen: [], style: "Visuel" },
  { prenom: "Mathéo", nom: "Lejeune", moy: 4.8, comp: 2.8, part: 2.4, amen: ["dyscal"], style: "Kinesthésique", risk: true },
  { prenom: "Sofia", nom: "Rossi", moy: 8.9, comp: 4.8, part: 4.7, amen: ["hp"], style: "Lecture/écriture" },
  { prenom: "Adam", nom: "Bouchikhi", moy: 6.7, comp: 4.0, part: 3.6, amen: [], style: "Auditif" },
  { prenom: "Camille", nom: "Dubois", moy: 7.1, comp: 4.1, part: 3.9, amen: ["dysor"], style: "Visuel" },
  { prenom: "Yanis", nom: "Mertens", moy: 5.4, comp: 3.2, part: 2.7, amen: [], style: "Kinesthésique", risk: true },
  { prenom: "Léa", nom: "Janssens", moy: 8.0, comp: 4.5, part: 4.3, amen: [], style: "Logique" },
  { prenom: "Noah", nom: "Peeters", moy: 6.3, comp: 3.7, part: 3.4, amen: [], style: "Auditif" },
  { prenom: "Aya", nom: "Benali", moy: 7.8, comp: 4.4, part: 4.1, amen: [], style: "Visuel" },
  { prenom: "Tom", nom: "De Smet", moy: 4.2, comp: 2.5, part: 2.2, amen: ["dyslex", "dysor"], style: "Kinesthésique", risk: true },
  { prenom: "Lina", nom: "Haddad", moy: 7.6, comp: 4.3, part: 4.2, amen: [], style: "Lecture/écriture" },
  { prenom: "Hugo", nom: "Maes", moy: 6.9, comp: 3.9, part: 3.5, amen: [], style: "Logique" },
  { prenom: "Sara", nom: "Kowalski", moy: 8.5, comp: 4.7, part: 4.5, amen: ["hp"], style: "Logique" },
  { prenom: "Eliott", nom: "Claes", moy: 6.1, comp: 3.5, part: 3.1, amen: [], style: "Auditif" },
  { prenom: "Maya", nom: "Nguyen", moy: 7.3, comp: 4.2, part: 4.0, amen: [], style: "Visuel" },
  { prenom: "Rayan", nom: "Toussaint", moy: 5.7, comp: 3.0, part: 2.8, amen: ["tdah"], style: "Kinesthésique", risk: true },
];

// Référentiel (PROGRAMME du mock) : evals = nb d'évals à rattacher (0 = lacune)
const COMPETENCIES = {
  Mathématiques: [
    { theme: "Fractions", comp: "Calculer avec des fractions", evals: 1 },
    { theme: "Proportionnalité", comp: "Résoudre un problème de proportionnalité", evals: 1 },
    { theme: "Équations du 1er degré", comp: "Mettre en équation et résoudre", evals: 2 },
    { theme: "Géométrie — triangles", comp: "Appliquer le théorème de Pythagore", evals: 0 },
    { theme: "Statistiques descriptives", comp: "Lire et produire un graphique", evals: 0 },
  ],
  Français: [
    { theme: "Argumentation", comp: "Rédiger un texte d'opinion", evals: 1 },
    { theme: "Orthographe", comp: "Maîtriser les accords", evals: 1 },
    { theme: "Compréhension à la lecture", comp: "Analyser un texte narratif", evals: 1 },
    { theme: "Expression orale", comp: "Présenter un exposé structuré", evals: 0 },
  ],
  Sciences: [
    { theme: "Biologie cellulaire", comp: "Décrire la cellule", evals: 1 },
    { theme: "Méthode expérimentale", comp: "Mener une démarche scientifique", evals: 1 },
    { theme: "Énergie", comp: "Distinguer les formes d'énergie", evals: 0 },
  ],
};

const COMPORTEMENT = [
  { date: "07/02", type: "pos", motif: "Participation active", matiere: "Sciences", note: "A présenté l'expérience au groupe." },
  { date: "05/02", type: "neg", motif: "Devoir non remis", matiere: "Mathématiques", note: "2e oubli sur la période." },
  { date: "31/01", type: "neutre", motif: "Aménagement appliqué", matiere: "Français", note: "Tiers-temps accordé pour l'évaluation." },
  { date: "27/01", type: "pos", motif: "Entraide", matiere: "EPC", note: "A aidé un camarade en difficulté." },
  { date: "22/01", type: "neg", motif: "Bavardages", matiere: "Néerlandais", note: "Rappelée à l'ordre 2×." },
  { date: "15/01", type: "neutre", motif: "Absence justifiée", matiere: null, note: "Certificat médical." },
];

const PARENT_MSGS = [
  { studentIdx: 3, canal: "comportement", date: "06/02", titre: "Devoirs de mathématiques non remis", lu: false, direction: "out", broadcast: false },
  { studentIdx: 0, canal: "bulletin", date: "05/02", titre: "Bulletin P2 disponible", lu: true, direction: "out", broadcast: false },
  { studentIdx: 11, canal: "comportement", date: "03/02", titre: "Demande de rendez-vous", lu: true, direction: "in", broadcast: false },
  { studentIdx: null, canal: "general", date: "01/02", titre: "Réunion de parents — 28/02 à 18h", lu: true, direction: "out", broadcast: true },
  { studentIdx: 4, canal: "general", date: "29/01", titre: "Sortie pédagogique — autorisation", lu: true, direction: "out", broadcast: false },
];

// Générateur déterministe : 2 évals form + 1 cert par matière/période,
// centrées sur la moyenne de l'élève (P1 légèrement décalée pour une tendance).
function makeRng(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}
function clampNote(x) {
  return Math.max(0, Math.min(10, Math.round(x * 2) / 2));
}

async function main() {
  // Vider (ordre inverse des dépendances)
  await prisma.evaluationCompetency.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.evaluationTheme.deleteMany();
  await prisma.evaluation.deleteMany();
  await prisma.competency.deleteMany();
  await prisma.behaviorEntry.deleteMany();
  await prisma.parentMessage.deleteMany();
  await prisma.studentTrouble.deleteMany();
  await prisma.student.deleteMany();
  await prisma.classSubject.deleteMany();
  await prisma.klass.deleteMany();
  await prisma.behaviorMotif.deleteMany();
  await prisma.style.deleteMany();
  await prisma.trouble.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.period.deleteMany();
  await prisma.user.deleteMany();

  // Périodes
  const p1 = await prisma.period.create({ data: { code: "P1", label: "Période 1", debut: new Date("2025-09-01"), fin: new Date("2025-11-30"), courante: false, anneeScolaire: "2025-2026" } });
  const p2 = await prisma.period.create({ data: { code: "P2", label: "Période 2", debut: new Date("2025-12-01"), fin: new Date("2026-03-15"), courante: true, anneeScolaire: "2025-2026" } });
  await prisma.period.create({ data: { code: "P3", label: "Période 3", debut: new Date("2026-03-16"), fin: new Date("2026-06-30"), courante: false, anneeScolaire: "2025-2026" } });

  // Matières
  const subjects = {};
  for (const s of SUBJECTS) {
    const row = await prisma.subject.create({ data: s });
    subjects[s.nom] = row;
  }

  // Troubles, styles, motifs
  for (const t of TROUBLES) await prisma.trouble.create({ data: t });
  for (const label of STYLES) await prisma.style.create({ data: { label } });
  for (const [category, labels] of Object.entries(MOTIFS)) {
    for (const label of labels) await prisma.behaviorMotif.create({ data: { category, label } });
  }

  // Utilisateurs
  const hash = await bcrypt.hash(DEV_PASSWORD, 10);
  const users = {};
  for (const st of STAFF) {
    const email = st.nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, ".") + "@carnet.be";
    const row = await prisma.user.create({ data: { nom: st.nom, email, passwordHash: hash, role: ROLE_OF[st.role], scope: st.scope, actif: st.nom !== "Karim Haddad" } });
    users[st.nom] = row;
  }

  // Classe 3e B (la seule peuplée d'élèves) — tous les cours
  const klass = await prisma.klass.create({ data: { nom: "3e B", niveau: "3e", titulaireId: users["Camille Lambert"].id, anneeScolaire: "2025-2026", active: true } });
  for (const s of SUBJECTS) {
    await prisma.classSubject.create({ data: { klassId: klass.id, subjectId: subjects[s.nom].id } });
  }

  // Compétences (référentiel) — on garde une référence pour rattacher les évals
  const compsBySubject = {};
  for (const [subName, comps] of Object.entries(COMPETENCIES)) {
    compsBySubject[subName] = [];
    for (const c of comps) {
      const row = await prisma.competency.create({ data: { subjectId: subjects[subName].id, theme: c.theme, comp: c.comp } });
      compsBySubject[subName].push({ row, evals: c.evals });
    }
  }

  // Évaluations par matière/période (2 form + 1 cert), pour la classe
  // On stocke les évals créées par matière+période pour générer les notes ensuite.
  const evalsByPeriod = { [p1.id]: [], [p2.id]: [] };
  const evalTemplate = (subName, periodCode) => ([
    { titre: `Interrogation ${subName} ${periodCode}`, type: "form", date: periodCode === "P1" ? "12/10" : "23/01", ponderation: 10, bareme: 10 },
    { titre: `Travail ${subName} ${periodCode}`, type: "form", date: periodCode === "P1" ? "06/11" : "29/01", ponderation: 10, bareme: 10 },
    { titre: `Contrôle ${subName} ${periodCode}`, type: "cert", date: periodCode === "P1" ? "21/11" : "06/02", ponderation: 30, bareme: 10 },
  ]);
  for (const period of [p1, p2]) {
    for (const s of SUBJECTS) {
      for (const tpl of evalTemplate(s.nom, period.code)) {
        const ev = await prisma.evaluation.create({
          data: { subjectId: subjects[s.nom].id, klassId: klass.id, periodId: period.id, titre: tpl.titre, type: tpl.type, date: tpl.date, ponderation: tpl.ponderation, bareme: tpl.bareme, encoded: true },
        });
        evalsByPeriod[period.id].push({ ev, subName: s.nom });
      }
    }
  }

  // Rattachement éval↔compétence (pour la couverture) — sur P2, autant que `evals`
  for (const [subName, comps] of Object.entries(compsBySubject)) {
    const subjectP2Evals = evalsByPeriod[p2.id].filter((e) => e.subName === subName);
    for (const c of comps) {
      for (let i = 0; i < c.evals && i < subjectP2Evals.length; i++) {
        await prisma.evaluationCompetency.create({ data: { evaluationId: subjectP2Evals[i].ev.id, competencyId: c.row.id } });
      }
    }
  }

  // Élèves + troubles + notes (P1 décalée de -0.4 pour produire une tendance) + comportement (élève focus)
  for (let i = 0; i < STUDENTS.length; i++) {
    const st = STUDENTS[i];
    const student = await prisma.student.create({
      data: { prenom: st.prenom, nom: st.nom, klassId: klass.id, style: st.style, comp: st.comp, part: st.part, focus: !!st.focus, risk: !!st.risk },
    });
    for (const code of st.amen) {
      await prisma.studentTrouble.create({ data: { studentId: student.id, troubleCode: code } });
    }

    const rng = makeRng((i + 1) * 7 + 3);
    for (const period of [p1, p2]) {
      const center = st.moy + (period.code === "P1" ? -0.4 : 0);
      for (const { ev } of evalsByPeriod[period.id]) {
        const note = clampNote(center + (rng() - 0.5) * 3);
        await prisma.grade.create({ data: { evaluationId: ev.id, studentId: student.id, note } });
      }
    }

    // Journal de comportement uniquement pour l'élève focus (comme le mock)
    if (st.focus) {
      for (const e of COMPORTEMENT) {
        const subId = e.matiere ? subjects[e.matiere]?.id ?? null : null;
        await prisma.behaviorEntry.create({ data: { studentId: student.id, date: e.date, type: e.type, motif: e.motif, subjectId: subId, note: e.note } });
      }
    }
  }

  // Messages parents
  const allStudents = await prisma.student.findMany({ orderBy: { id: "asc" } });
  for (const m of PARENT_MSGS) {
    const studentId = m.studentIdx == null ? null : allStudents[m.studentIdx].id;
    await prisma.parentMessage.create({ data: { studentId, canal: m.canal, date: m.date, titre: m.titre, lu: m.lu, direction: m.direction, broadcast: m.broadcast } });
  }

  const counts = {
    users: await prisma.user.count(),
    students: await prisma.student.count(),
    evaluations: await prisma.evaluation.count(),
    grades: await prisma.grade.count(),
  };
  console.log("Seed terminé :", counts);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
```

- [ ] **Step 2: Lancer le seed**

Run: `npm --prefix server run seed`
Expected: `Seed terminé : { users: 6, students: 18, evaluations: 48, grades: 864 }`
(8 matières × 3 évals × 2 périodes = 48 évals ; 48 × 18 élèves = 864 notes.)

- [ ] **Step 3: Commit**

```bash
git add server/prisma/seed.js
git commit -m "feat: add database seed from mock data (P1+P2 grades)"
```

---

## Task 5: Plugin d'authentification + routes login/me (TDD)

**Files:**
- Create: `server/src/auth/plugin.js`, `server/src/auth/routes.js`
- Modify: `server/src/app.js`
- Test: `server/test/api.test.js`

- [ ] **Step 1: Écrire le test d'intégration auth (échoue)**

Create `server/test/api.test.js`:
```js
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});

async function login(email = "camille.lambert@carnet.be", password = "carnet2026") {
  const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password } });
  return res;
}

describe("auth", () => {
  it("login réussi renvoie un token et l'utilisateur", async () => {
    const res = await login();
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.token).toBeTruthy();
    expect(body.user.email).toBe("camille.lambert@carnet.be");
    expect(body.user.passwordHash).toBeUndefined();
  });

  it("login échoué renvoie 401", async () => {
    const res = await login("camille.lambert@carnet.be", "mauvais");
    expect(res.statusCode).toBe(401);
  });

  it("GET /api/auth/me sans token renvoie 401", async () => {
    const res = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(res.statusCode).toBe(401);
  });

  it("GET /api/auth/me avec token renvoie l'utilisateur", async () => {
    const token = (await login()).json().token;
    const res = await app.inject({ method: "GET", url: "/api/auth/me", headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json().email).toBe("camille.lambert@carnet.be");
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm --prefix server test`
Expected: FAIL — les routes `/api/auth/*` n'existent pas (404), donc les assertions échouent.

- [ ] **Step 3: Implémenter le plugin auth**

Create `server/src/auth/plugin.js`:
```js
import fastifyJwt from "@fastify/jwt";

export async function authPlugin(app) {
  app.register(fastifyJwt, { secret: process.env.JWT_SECRET || "dev-secret-change-me" });

  app.decorate("requireAuth", async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      reply.code(401).send({ error: "Non authentifié" });
    }
  });

  app.decorate("requireRole", (...roles) => async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Non authentifié" });
    }
    if (!roles.includes(request.user.role)) {
      reply.code(403).send({ error: "Accès refusé" });
    }
  });
}
```

- [ ] **Step 4: Implémenter les routes auth**

Create `server/src/auth/routes.js`:
```js
import bcrypt from "bcryptjs";
import { prisma } from "../prisma.js";

export async function authRoutes(app) {
  app.post("/api/auth/login", async (request, reply) => {
    const { email, password } = request.body || {};
    if (!email || !password) return reply.code(400).send({ error: "Email et mot de passe requis" });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.actif) return reply.code(401).send({ error: "Identifiants invalides" });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return reply.code(401).send({ error: "Identifiants invalides" });

    const payload = { id: user.id, role: user.role, scope: user.scope, nom: user.nom, email: user.email };
    const token = app.jwt.sign(payload, { expiresIn: "12h" });
    return { token, user: payload };
  });

  app.get("/api/auth/me", { preHandler: (req, reply) => app.requireAuth(req, reply) }, async (request) => {
    return request.user;
  });
}
```

- [ ] **Step 5: Brancher dans `app.js`**

Replace the contents of `server/src/app.js`:
```js
import Fastify from "fastify";
import { authPlugin } from "./auth/plugin.js";
import { authRoutes } from "./auth/routes.js";

export function buildApp(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

  app.register(async (instance) => {
    await authPlugin(instance);
    instance.get("/api/health", async () => ({ ok: true }));
    await authRoutes(instance);
  });

  return app;
}
```

- [ ] **Step 6: Lancer le test pour vérifier le succès**

Run: `npm --prefix server test`
Expected: PASS — la suite `auth` et les tests `grades` sont verts.

- [ ] **Step 7: Commit**

```bash
git add server/src/auth server/src/app.js server/test/api.test.js
git commit -m "feat: add JWT auth plugin with login and me routes"
```

---

## Task 6: Routes de lecture (référence, classes, élèves, bulletin)

**Files:**
- Create: `server/src/routes/reference.js`, `server/src/routes/classes.js`, `server/src/routes/students.js`
- Modify: `server/src/app.js`, `server/test/api.test.js`

- [ ] **Step 1: Ajouter les tests d'intégration des routes de lecture (échouent)**

Append to `server/test/api.test.js` (après le bloc `describe("auth"...)`):
```js
describe("lecture", () => {
  let token;
  let klassId;
  beforeAll(async () => {
    token = (await login()).json().token;
  });
  const auth = () => ({ authorization: `Bearer ${token}` });

  it("GET /api/classes renvoie la classe 3e B avec effectif", async () => {
    const res = await app.inject({ method: "GET", url: "/api/classes", headers: auth() });
    expect(res.statusCode).toBe(200);
    const classes = res.json();
    const b = classes.find((c) => c.nom === "3e B");
    expect(b).toBeTruthy();
    expect(b.effectif).toBe(18);
    expect(b.subjects.length).toBeGreaterThan(0);
    klassId = b.id;
  });

  it("GET /api/classes/:id/students renvoie 18 élèves avec moyenne calculée", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/students?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const students = res.json();
    expect(students.length).toBe(18);
    for (const s of students) {
      expect(typeof s.moy).toBe("number");
      expect(s.moy).toBeGreaterThanOrEqual(0);
      expect(s.moy).toBeLessThanOrEqual(10);
      expect(Array.isArray(s.amenagements)).toBe(true);
    }
  });

  it("GET /api/students/:id renvoie résultats par matière et comportement", async () => {
    const list = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/students?period=P2`, headers: auth() })).json();
    const focus = list.find((s) => s.focus) || list[0];
    const res = await app.inject({ method: "GET", url: `/api/students/${focus.id}?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.results.length).toBe(8); // 8 matières
    expect(typeof body.moy).toBe("number");
    for (const r of body.results) {
      expect(r.subject.nom).toBeTruthy();
    }
  });

  it("GET /api/students/:id/bulletin renvoie lacunes et moyenne", async () => {
    const list = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/students?period=P2`, headers: auth() })).json();
    const res = await app.inject({ method: "GET", url: `/api/students/${list[0].id}/bulletin?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.results)).toBe(true);
    expect(Array.isArray(body.lacunes)).toBe(true);
    expect(body.lacunes.length).toBeGreaterThan(0); // Pythagore + stats non couverts
  });

  it("GET /api/subjects exige un token", async () => {
    const res = await app.inject({ method: "GET", url: "/api/subjects" });
    expect(res.statusCode).toBe(401);
  });
});
```

- [ ] **Step 2: Lancer pour vérifier l'échec**

Run: `npm --prefix server test`
Expected: FAIL — les routes `/api/classes`, `/api/students`, `/api/subjects` renvoient 404.

- [ ] **Step 3: Implémenter les routes de référence**

Create `server/src/routes/reference.js`:
```js
import { prisma } from "../prisma.js";

export async function referenceRoutes(app) {
  app.get("/api/periods", { preHandler: app.requireAuth }, async () => {
    const periods = await prisma.period.findMany({ orderBy: { code: "asc" } });
    return periods.map((p) => ({ code: p.code, label: p.label, courante: p.courante }));
  });

  app.get("/api/subjects", { preHandler: app.requireAuth }, async () => {
    const subjects = await prisma.subject.findMany({ where: { active: true }, orderBy: { id: "asc" } });
    return subjects.map((s) => ({ id: s.id, nom: s.nom, abbr: s.abbr, hue: s.hue, pondForm: s.pondForm, pondCert: s.pondCert }));
  });
}
```

- [ ] **Step 4: Implémenter les routes classes**

Create `server/src/routes/classes.js`:
```js
import { prisma } from "../prisma.js";
import { subjectAverages, studentAverage, round1 } from "../services/grades.js";

// Charge les notes d'un élève pour une période, groupées par matière.
async function studentSubjectResults(studentId, periodCode) {
  const period = await prisma.period.findUnique({ where: { code: periodCode } });
  if (!period) return { results: [], moy: null };

  const subjects = await prisma.subject.findMany({ where: { active: true }, orderBy: { id: "asc" } });
  const grades = await prisma.grade.findMany({
    where: { studentId, evaluation: { periodId: period.id } },
    include: { evaluation: true },
  });

  const results = subjects.map((subject) => {
    const subjGrades = grades
      .filter((g) => g.evaluation.subjectId === subject.id)
      .map((g) => ({ type: g.evaluation.type, note: g.note, bareme: g.evaluation.bareme }));
    const avg = subjectAverages(subjGrades, subject);
    return { subject, ...avg };
  });

  const moy = studentAverage(results.map((r) => r.pondere));
  return { results, moy };
}

async function studentTrend(studentId, periodCode) {
  const order = ["P1", "P2", "P3"];
  const idx = order.indexOf(periodCode);
  if (idx <= 0) return 0;
  const cur = await studentSubjectResults(studentId, periodCode);
  const prev = await studentSubjectResults(studentId, order[idx - 1]);
  if (cur.moy == null || prev.moy == null) return 0;
  return round1(cur.moy - prev.moy);
}

export { studentSubjectResults, studentTrend };

export async function classRoutes(app) {
  app.get("/api/classes", { preHandler: app.requireAuth }, async () => {
    const classes = await prisma.klass.findMany({
      include: { titulaire: true, subjects: { include: { subject: true } }, _count: { select: { students: true } } },
      orderBy: { id: "asc" },
    });
    return classes.map((c) => ({
      id: c.id,
      nom: c.nom,
      niveau: c.niveau,
      titulaire: c.titulaire ? c.titulaire.nom : null,
      effectif: c._count.students,
      active: c.active,
      subjects: c.subjects.map((cs) => ({ id: cs.subject.id, nom: cs.subject.nom, abbr: cs.subject.abbr, hue: cs.subject.hue })),
    }));
  });

  app.get("/api/classes/:id/students", { preHandler: app.requireAuth }, async (request) => {
    const klassId = Number(request.params.id);
    const periodCode = request.query.period || "P2";
    const students = await prisma.student.findMany({
      where: { klassId },
      include: { troubles: true },
      orderBy: { nom: "asc" },
    });

    const out = [];
    for (const s of students) {
      const { moy } = await studentSubjectResults(s.id, periodCode);
      const tend = await studentTrend(s.id, periodCode);
      out.push({
        id: s.id,
        prenom: s.prenom,
        nom: s.nom,
        style: s.style,
        comp: s.comp,
        part: s.part,
        focus: s.focus,
        risk: s.risk,
        amenagements: s.troubles.map((t) => t.troubleCode),
        moy: moy ?? 0,
        tend,
      });
    }
    return out;
  });
}
```

- [ ] **Step 5: Implémenter les routes élèves + bulletin**

Create `server/src/routes/students.js`:
```js
import { prisma } from "../prisma.js";
import { studentSubjectResults, studentTrend } from "./classes.js";

async function loadStudent(studentId) {
  return prisma.student.findUnique({
    where: { id: studentId },
    include: { klass: true, troubles: { include: { trouble: true } } },
  });
}

export async function studentRoutes(app) {
  app.get("/api/students/:id", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    const periodCode = request.query.period || "P2";
    const student = await loadStudent(studentId);
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });

    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    const { results, moy } = await studentSubjectResults(studentId, periodCode);
    const tend = await studentTrend(studentId, periodCode);

    // Évaluations + notes par matière pour le détail dépliable
    const grades = await prisma.grade.findMany({
      where: { studentId, evaluation: { periodId: period?.id ?? -1 } },
      include: { evaluation: { include: { subject: true } } },
    });
    const evalsBySubject = {};
    for (const g of grades) {
      const subId = g.evaluation.subjectId;
      (evalsBySubject[subId] ||= []).push({
        date: g.evaluation.date,
        type: g.evaluation.type,
        titre: g.evaluation.titre,
        note: g.note,
        bareme: g.evaluation.bareme,
      });
    }

    const behavior = await prisma.behaviorEntry.findMany({
      where: { studentId },
      include: { subject: true },
      orderBy: { id: "asc" },
    });

    return {
      id: student.id,
      prenom: student.prenom,
      nom: student.nom,
      klass: student.klass.nom,
      style: student.style,
      moy: moy ?? 0,
      tend,
      amenagements: student.troubles.map((t) => ({ code: t.trouble.code, label: t.trouble.label })),
      results: results.map((r) => ({
        subject: { id: r.subject.id, nom: r.subject.nom, abbr: r.subject.abbr, hue: r.subject.hue, pondForm: r.subject.pondForm, pondCert: r.subject.pondCert },
        form: r.form,
        cert: r.cert,
        pondere: r.pondere,
        evals: evalsBySubject[r.subject.id] || [],
      })),
      comportement: behavior.map((b) => ({ date: b.date, type: b.type, motif: b.motif, matiere: b.subject ? b.subject.nom : "—", note: b.note })),
    };
  });

  app.get("/api/students/:id/bulletin", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    const periodCode = request.query.period || "P2";
    const student = await loadStudent(studentId);
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });

    const { results, moy } = await studentSubjectResults(studentId, periodCode);

    // Lacunes = compétences sans évaluation rattachée (toutes matières)
    const competencies = await prisma.competency.findMany({ include: { evaluations: true } });
    const lacunes = competencies.filter((c) => c.evaluations.length === 0).map((c) => ({ theme: c.theme }));

    return {
      student: { id: student.id, prenom: student.prenom, nom: student.nom },
      klass: student.klass.nom,
      period: periodCode,
      anneeScolaire: student.klass.anneeScolaire,
      moy: moy ?? 0,
      results: results.map((r) => ({
        subject: { id: r.subject.id, nom: r.subject.nom, hue: r.subject.hue },
        form: r.form,
        cert: r.cert,
        pondere: r.pondere,
      })),
      lacunes,
    };
  });
}
```

- [ ] **Step 6: Brancher toutes les routes dans `app.js`**

Replace the contents of `server/src/app.js`:
```js
import Fastify from "fastify";
import { authPlugin } from "./auth/plugin.js";
import { authRoutes } from "./auth/routes.js";
import { referenceRoutes } from "./routes/reference.js";
import { classRoutes } from "./routes/classes.js";
import { studentRoutes } from "./routes/students.js";

export function buildApp(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

  app.register(async (instance) => {
    await authPlugin(instance);
    instance.get("/api/health", async () => ({ ok: true }));
    await authRoutes(instance);
    await referenceRoutes(instance);
    await classRoutes(instance);
    await studentRoutes(instance);
  });

  return app;
}
```

- [ ] **Step 7: Lancer la suite complète**

Run: `npm --prefix server test`
Expected: PASS — `grades`, `auth` et `lecture` verts.

- [ ] **Step 8: Vérification manuelle bout-en-bout**

Run (serveur arrêté) : `node server/src/server.js` dans un terminal, puis :
```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:3001/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"camille.lambert@carnet.be\",\"password\":\"carnet2026\"}" | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).token))")
curl -s "http://127.0.0.1:3001/api/classes" -H "Authorization: Bearer $TOKEN"
```
Expected: JSON listant « 3e B » avec `effectif: 18`. Arrêter le serveur ensuite.

> Note Windows : si `TOKEN=$(...)` ne fonctionne pas sous PowerShell, récupérer le token manuellement depuis la réponse `login` et le coller dans l'en-tête. Le test Vitest (Step 7) reste la vérification de référence.

- [ ] **Step 9: Commit**

```bash
git add server/src/routes server/src/app.js server/test/api.test.js
git commit -m "feat: add read endpoints for classes, students and bulletin"
```

---

## Task 7: Scripts racine + proxy Vite

**Files:**
- Modify: `package.json` (racine), `vite.config.js`

- [ ] **Step 1: Installer `concurrently` à la racine**

Run: `npm install --save-dev concurrently --no-fund --no-audit`
Expected: ajoute `concurrently` aux `devDependencies` racine.

- [ ] **Step 2: Mettre à jour les scripts racine**

In `package.json` (racine), replace the `"scripts"` block:
```json
  "scripts": {
    "dev": "concurrently -n web,api -c blue,green \"vite\" \"npm --prefix server run dev\"",
    "dev:web": "vite",
    "dev:api": "npm --prefix server run dev",
    "build": "vite build",
    "preview": "vite preview",
    "seed": "npm --prefix server run seed",
    "server:install": "npm --prefix server install"
  },
```

- [ ] **Step 3: Ajouter le proxy dans `vite.config.js`**

Replace the contents of `vite.config.js`:
```js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
    },
  },
});
```

- [ ] **Step 4: Vérifier que `npm run dev` lance les deux**

Run: `npm run dev` (laisser tourner ~5s)
Expected: deux flux de logs préfixés `web` (Vite, port 5173) et `api` (Fastify, port 3001). Arrêter ensuite (Ctrl+C).

- [ ] **Step 5: Commit**

```bash
git add package.json vite.config.js package-lock.json
git commit -m "chore: add concurrently dev script and Vite api proxy"
```

---

## Task 8: Client API + contexte d'authentification + écran de login

**Files:**
- Create: `src/api.js`, `src/auth.jsx`
- Modify: `src/main.jsx`

- [ ] **Step 1: Créer le client API**

Create `src/api.js`:
```js
const TOKEN_KEY = "carnet_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(t) {
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, { ...options, headers });
  if (res.status === 401) {
    setToken(null);
    if (onUnauthorized) onUnauthorized();
    throw new Error("Non authentifié");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Erreur ${res.status}`);
  }
  return res.json();
}

export async function login(email, password) {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Connexion échouée");
  }
  return res.json(); // { token, user }
}
```

- [ ] **Step 2: Créer le contexte d'auth + écran de login**

Create `src/auth.jsx`:
```jsx
import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken, setUnauthorizedHandler, login as apiLogin } from "./api.js";

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    const token = getToken();
    if (!token) { setReady(true); return; }
    api("/auth/me")
      .then((u) => setUser(u))
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  async function doLogin(email, password) {
    const { token, user } = await apiLogin(email, password);
    setToken(token);
    setUser(user);
  }
  function logout() {
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, login: doLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("camille.lambert@carnet.be");
  const [password, setPassword] = useState("carnet2026");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "oklch(0.99 0.006 255)", fontFamily: "'Hanken Grotesque', system-ui, sans-serif" }}>
      <form onSubmit={submit} style={{ width: 340, background: "#fff", border: "1px solid oklch(0.92 0.006 255)", borderRadius: 16, padding: 28, boxShadow: "0 4px 24px rgba(20,30,60,.06)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 20 }}>
          <div style={{ width: 34, height: 34, borderRadius: 10, background: "#2f6bd6", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>C</div>
          <div>
            <div style={{ font: "700 17px/1 'Bricolage Grotesque', sans-serif", color: "oklch(0.26 0.02 260)" }}>Carnet</div>
            <div style={{ fontSize: 11, color: "oklch(0.55 0.015 260)", fontWeight: 600 }}>Suivi · FW-B</div>
          </div>
        </div>
        <label style={{ fontSize: 13, fontWeight: 700, color: "oklch(0.26 0.02 260)" }}>Email</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username"
          style={inp} />
        <label style={{ fontSize: 13, fontWeight: 700, color: "oklch(0.26 0.02 260)", marginTop: 14, display: "block" }}>Mot de passe</label>
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password"
          style={inp} />
        {error && <div style={{ color: "oklch(0.52 0.16 25)", fontSize: 13, marginTop: 12 }}>{error}</div>}
        <button type="submit" disabled={busy}
          style={{ width: "100%", marginTop: 18, padding: "11px", borderRadius: 10, border: "none", background: "#2f6bd6", color: "#fff", fontWeight: 700, fontSize: 14, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, fontFamily: "inherit" }}>
          {busy ? "Connexion…" : "Se connecter"}
        </button>
        <p style={{ fontSize: 11.5, color: "oklch(0.55 0.015 260)", marginTop: 14, textAlign: "center" }}>Démo : carnet2026</p>
      </form>
    </div>
  );
}
const inp = { width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 10, border: "1px solid oklch(0.92 0.006 255)", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box", outline: "none" };
```

- [ ] **Step 3: Enrober l'app dans le provider**

Replace the contents of `src/main.jsx`:
```jsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { AuthProvider } from "./auth.jsx";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>
);
```

- [ ] **Step 4: Vérifier le login dans le navigateur**

Run: `npm run dev`, ouvrir http://localhost:5173.
Expected (après Task 9 le portail s'activera ; pour l'instant `App` ne lit pas encore `useAuth`). Vérifier au moins qu'aucune erreur console n'apparaît au chargement de `src/auth.jsx` (import résolu). Arrêter ensuite.

- [ ] **Step 5: Commit**

```bash
git add src/api.js src/auth.jsx src/main.jsx
git commit -m "feat: add API client, auth context and login screen"
```

---

## Task 9: Portail d'auth dans App + données de classe

**Files:**
- Modify: `src/App.jsx`, `src/shell.jsx`

- [ ] **Step 1: Ajouter les imports auth + api dans App**

In `src/App.jsx`, ajouter aux imports existants (fusionner `useEffect` dans l'import React existant s'il y en a un) :
```jsx
import { useEffect } from "react";
import { useAuth, LoginScreen } from "./auth.jsx";
import { api } from "./api.js";
```

- [ ] **Step 2: État auth + chargement de la classe + garde-fous**

In `src/App.jsx`, au tout début du composant `App()`, avant les `useState` existants, insérer :
```jsx
  const { user, ready, logout } = useAuth();
```
Juste après les `useState` existants (`route`, `eleve`, `period`, `collapsed`), ajouter :
```jsx
  const [klass, setKlass] = useState(null);
  useEffect(() => {
    if (!user) return;
    api("/classes")
      .then((cs) => setKlass(cs.find((c) => c.nom === "3e B") || cs[0] || null))
      .catch(() => setKlass(null));
  }, [user]);
```
Juste avant le `return (` principal, ajouter :
```jsx
  if (!ready) return null;
  if (!user) return <LoginScreen />;
```

- [ ] **Step 3: Passer `klassId`/`studentId` aux écrans et adapter le titre**

In `src/App.jsx`, remplacer le bloc de rendu des écrans dans `<main>` par :
```jsx
          {route === "dashboard" && <ScreenDashboard period={period} klassId={klass?.id} onOpenEleve={openEleve} />}
          {route === "eleves" && <ScreenEleves klassId={klass?.id} onOpenEleve={openEleve} />}
          {route === "eleve" && <ScreenEleve studentId={eleve?.id} period={period} />}
          {route === "evals" && <ScreenEvaluations period={period} />}
          {route === "injection" && <ScreenInjection />}
          {route === "analyse" && <ScreenAnalyse period={period} onOpenEleve={openEleve} />}
          {route === "programme" && <ScreenProgramme period={period} />}
          {route === "parents" && <ScreenParents />}
          {route === "admin" && <ScreenAdmin />}
          {route === "bulletins" && <ScreenBulletin period={period} klassId={klass?.id} />}
```
Remplacer la ligne du titre `eleve:` dans l'objet `titles` par :
```jsx
    eleve: { t: eleve ? `${eleve.prenom} ${eleve.nom}` : "Élève", c: "Élèves · 3e B" },
```
`openEleve` reçoit déjà l'objet élève cliqué (désormais `{ id, prenom, nom, ... }` venant de l'API) — aucune autre modification de `openEleve` n'est nécessaire.

- [ ] **Step 4: User réel + déconnexion dans la sidebar**

In `src/App.jsx`, passer `user`/`logout` à la `Sidebar` :
```jsx
        <Sidebar route={route === "eleve" ? "eleves" : route} onNav={setRoute} collapsed={collapsed} user={user} onLogout={logout} />
```
In `src/shell.jsx`, changer la signature : `export function Sidebar({ route, onNav, collapsed, user, onLogout })`. Dans le bloc profil en bas (le `div` avec « C. Lambert »), remplacer le nom et le rôle codés en dur par :
```jsx
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{user ? user.nom : "Utilisateur"}</div>
            <div style={{ fontSize: 11.5, color: "var(--ink-soft)", whiteSpace: "nowrap" }}>{user ? user.scope : ""}</div>
```
Et ajouter, juste après ce bloc profil (toujours dans `!collapsed`), un bouton de déconnexion :
```jsx
          {onLogout && <button onClick={onLogout} className="btn" style={{ marginTop: 8, width: "100%", border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 9, padding: "7px", fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)", cursor: "pointer", fontFamily: "var(--font-ui)" }}>Déconnexion</button>}
```

- [ ] **Step 5: Vérifier le portail**

Run: `npm run dev`, ouvrir http://localhost:5173.
Expected: écran de login ; après connexion (carnet2026), l'app apparaît avec « Camille Lambert » dans la sidebar et un bouton Déconnexion. La console peut afficher des erreurs sur Dashboard/Eleve/Bulletin tant que Tasks 10-13 ne sont pas faites — normal.

- [ ] **Step 6: Commit**

```bash
git add src/App.jsx src/shell.jsx
git commit -m "feat: gate app behind login and load active class"
```

---

## Task 10: Brancher le Tableau de bord sur l'API

**Files:**
- Modify: `src/screens/Dashboard.jsx`

- [ ] **Step 1: Charger les élèves depuis l'API**

Replace the imports + le début du composant dans `src/screens/Dashboard.jsx`. Nouveaux imports (retirer l'import de `STUDENTS`/`fullName`/`round1` depuis data.js) :
```jsx
import { useEffect, useState } from "react";
import { AIChip, Avatar, Bar, Card, Cote, Icon, SegTabs, StatCard, Tend } from "../components.jsx";
import { api } from "../api.js";

function round1(x) { return Math.round(x * 10) / 10; }
```
Remplacer la signature et le préambule du composant (jusqu'à la définition de `aRisque`) par :
```jsx
export function ScreenDashboard({ period, klassId, onOpenEleve }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState("alpha");

  useEffect(() => {
    if (!klassId) return;
    setLoading(true);
    api(`/classes/${klassId}/students?period=${period}`)
      .then((rows) => setStudents(rows))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  }, [klassId, period]);

  const moyClasse = students.length ? round1(students.reduce((a, s) => a + s.moy, 0) / students.length) : 0;
  const enDiff = students.filter((s) => s.moy < 6).length;

  const sorted = [...students].sort((a, b) =>
    sort === "alpha" ? a.nom.localeCompare(b.nom) :
    sort === "moy" ? a.moy - b.moy : b.comp - a.comp);

  const aRisque = students.filter((s) => s.risk || s.moy < 6).sort((a, b) => a.moy - b.moy);

  if (loading) return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;
```
Le reste du JSX reste identique **sauf** :
- remplacer `Période {period} · 18 élèves` par `Période {period} · {students.length} élèves` ;
- remplacer chaque `{fullName(s)}` par `{s.prenom} {s.nom}`.

Les `StatCard` « Évaluations encodées » (14/19) et « Couverture programme » (68%) **restent en valeurs statiques** (hors périmètre 1.A).

- [ ] **Step 2: Vérifier dans le navigateur**

Run: `npm run dev`, se connecter, rester sur le Tableau de bord.
Expected: liste des 18 élèves avec moyennes/tendances réelles ; tris fonctionnels ; clic → fiche élève ; pas d'erreur console (la fiche peut encore échouer jusqu'à Task 12).

- [ ] **Step 3: Commit**

```bash
git add src/screens/Dashboard.jsx
git commit -m "feat: wire dashboard to students API"
```

---

## Task 11: Brancher la liste Élèves sur l'API

**Files:**
- Modify: `src/screens/Eleves.jsx`, `src/data.js`

- [ ] **Step 1: Charger les élèves depuis l'API**

Replace the contents of `src/screens/Eleves.jsx`:
```jsx
// Eleves.jsx — Liste élèves (route Élèves), lit l'API.
import { useEffect, useState } from "react";
import { Avatar, Cote, SectionTitle } from "../components.jsx";
import { api } from "../api.js";

export function ScreenEleves({ klassId, onOpenEleve }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!klassId) return;
    setLoading(true);
    api(`/classes/${klassId}/students?period=P2`)
      .then((rows) => setStudents(rows))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  }, [klassId]);

  return (
    <div className="screen">
      <SectionTitle sub="Cliquez sur un élève pour ouvrir sa fiche de suivi.">Élèves — 3e B</SectionTitle>
      {loading ? (
        <p style={{ color: "var(--ink-soft)" }}>Chargement…</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px,1fr))", gap: "var(--gap)" }}>
          {students.map((s) => (
            <button key={s.id} onClick={() => onOpenEleve(s)} className="rowbtn" style={{ display: "flex", alignItems: "center", gap: 12,
              background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: 14,
              cursor: "pointer", textAlign: "left", fontFamily: "var(--font-ui)" }}>
              <Avatar student={s} size={42} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 600, fontSize: 14.5, color: "var(--ink)" }}>{s.prenom} {s.nom}</span>
                <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>{s.style}</span>
              </span>
              <Cote v={s.moy} size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Rendre `initials` tolérant aux deux formes**

In `src/data.js`, replace the `initials` function:
```js
export function initials(s) {
  const p = s.prenom || s.p || "";
  const n = s.nom || s.n || "";
  return ((p[0] || "") + (n[0] || "")).toUpperCase();
}
```
(`avatarColor(s.id)` fonctionne déjà avec l'`id` API.)

- [ ] **Step 3: Vérifier**

Run: `npm run dev`, se connecter, aller sur « Élèves ».
Expected: 18 cartes avec initiales, style et moyenne ; pas d'erreur console.

- [ ] **Step 4: Commit**

```bash
git add src/screens/Eleves.jsx src/data.js
git commit -m "feat: wire student list to API"
```

---

## Task 12: Brancher la Fiche élève sur l'API

**Files:**
- Modify: `src/screens/Eleve.jsx`, `src/screens/RemarquesTab.jsx`

- [ ] **Step 1: Remplacer le composant `ScreenEleve` (chargement API)**

Replace the imports + le composant `ScreenEleve` en haut de `src/screens/Eleve.jsx`. Nouveaux imports (on retire `COMPORTEMENT`, `TROUBLES`, `fullName`, `round1`, `seededResults`) :
```jsx
// Eleve.jsx — Fiche élève : lit l'API.
import { useEffect, useState } from "react";
import { AmenagementBadge, Avatar, Btn, Card, Cote, Icon, SegTabs, SubjectDot, Tend, TypeBadge } from "../components.jsx";
import { api } from "../api.js";
import { RemarquesTab } from "./RemarquesTab.jsx";

export function ScreenEleve({ studentId, period }) {
  const [tab, setTab] = useState("resultats");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    api(`/students/${studentId}?period=${period}`)
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [studentId, period]);

  const tabs = [
    { v: "resultats", label: "Résultats" },
    { v: "comportement", label: "Comportement" },
    { v: "amenagements", label: "Aménagements" },
    { v: "remarques", label: "Remarques" },
  ];

  if (loading || !data) return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;
  const student = data;

  return (
    <div className="screen" style={{ maxWidth: 1080 }}>
      <Card style={{ marginBottom: "var(--gap)", padding: "20px 22px" }}>
        <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
          <Avatar student={student} size={68} />
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ font: "700 26px/1 var(--font-display)", margin: 0, color: "var(--ink)", letterSpacing: "-0.02em" }}>{student.prenom} {student.nom}</h1>
              <span style={{ fontSize: 13, color: "var(--ink-soft)", fontWeight: 600 }}>{student.klass} · n° {student.id}</span>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 11, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600,
                color: "var(--ink-soft)", background: "var(--surface-2)", padding: "4px 11px", borderRadius: 999 }}>
                Style&nbsp;: <b style={{ color: "var(--ink)" }}>{student.style}</b>
              </span>
              {student.amenagements.map((a) => <AmenagementBadge key={a.code} code={a.code} />)}
              {student.amenagements.length === 0 && <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Aucun aménagement déclaré</span>}
            </div>
          </div>
          <div style={{ textAlign: "center", paddingLeft: 18, borderLeft: "1px solid var(--border)" }}>
            <div style={{ fontSize: 11.5, color: "var(--ink-soft)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Moyenne {period}</div>
            <Cote v={student.moy} size={22} />
            <div style={{ marginTop: 7 }}><Tend v={student.tend} /> <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>vs préc.</span></div>
          </div>
        </div>
      </Card>

      <div style={{ marginBottom: "var(--gap)" }}><SegTabs tabs={tabs} value={tab} onChange={setTab} /></div>

      {tab === "resultats" && <ResultatsTab results={student.results} />}
      {tab === "comportement" && <ComportementTab comportement={student.comportement} />}
      {tab === "amenagements" && <AmenagementsTab amenagements={student.amenagements} />}
      {tab === "remarques" && <RemarquesTab student={student} results={student.results} />}
    </div>
  );
}
```

- [ ] **Step 2: Remplacer `ResultatsTab` (clé `subject`)**

In `src/screens/Eleve.jsx`, replace `ResultatsTab`:
```jsx
function ResultatsTab({ results }) {
  const [open, setOpen] = useState(null);
  return (
    <Card pad={false}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 110px 110px 92px 90px 40px", padding: "13px 18px",
        fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
        <span>Matière</span>
        <span style={{ textAlign: "center" }}>Formatif</span>
        <span style={{ textAlign: "center" }}>Certificatif</span>
        <span style={{ textAlign: "center" }}>Pondérée</span>
        <span style={{ textAlign: "center" }}>Tend.</span><span />
      </div>
      {results.map((r) => {
        const isOpen = open === r.subject.id;
        return (
          <div key={r.subject.id} style={{ borderTop: "1px solid var(--border)" }}>
            <button onClick={() => setOpen(isOpen ? null : r.subject.id)} className="rowbtn" style={{ display: "grid",
              gridTemplateColumns: "1fr 110px 110px 92px 90px 40px", alignItems: "center", width: "100%", border: "none",
              background: "transparent", cursor: "pointer", padding: "12px 18px", textAlign: "left", fontFamily: "var(--font-ui)" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <SubjectDot sub={r.subject} size={12} />
                <span style={{ fontWeight: 600, color: "var(--ink)", fontSize: 14 }}>{r.subject.nom}</span>
                <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>pond. {r.subject.pondForm}/{r.subject.pondCert}</span>
              </span>
              <span style={{ textAlign: "center" }}><Cote v={r.form} size={13.5} /></span>
              <span style={{ textAlign: "center" }}><Cote v={r.cert} size={13.5} /></span>
              <span style={{ textAlign: "center" }}><Cote v={r.pondere} size={13.5} /></span>
              <span style={{ textAlign: "center", color: "var(--ink-soft)", fontSize: 12 }}>—</span>
              <span style={{ display: "flex", justifyContent: "flex-end", color: "var(--ink-soft)" }}>
                <Icon name={isOpen ? "chevD" : "chevR"} size={16} />
              </span>
            </button>
            {isOpen && (
              <div style={{ padding: "4px 18px 16px 41px", background: "var(--surface-2)" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 12 }}>
                  {r.evals.map((e, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--surface)",
                      borderRadius: 9, padding: "9px 13px", border: "1px solid var(--border)" }}>
                      <span style={{ fontSize: 12.5, color: "var(--ink-soft)", fontFamily: "var(--font-num)", width: 42 }}>{e.date}</span>
                      <TypeBadge type={e.type} />
                      <span style={{ fontWeight: 600, fontSize: 13.5, color: "var(--ink)", flex: 1 }}>{e.titre}</span>
                      <Cote v={e.note} sur={e.bareme} size={13} />
                    </div>
                  ))}
                  {r.evals.length === 0 && <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>Aucune évaluation encodée.</span>}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );
}
```

- [ ] **Step 3: Remplacer `ComportementTab` et `AmenagementsTab` (props API)**

In `src/screens/Eleve.jsx`, replace `ComportementTab`:
```jsx
function ComportementTab({ comportement }) {
  const tone = { pos: { c: "oklch(0.5 0.13 150)", bg: "oklch(0.95 0.05 150)", t: "Positif" },
    neg: { c: "oklch(0.55 0.16 25)", bg: "oklch(0.95 0.05 25)", t: "À corriger" },
    neutre: { c: "oklch(0.5 0.04 255)", bg: "var(--surface-2)", t: "Info" } };
  const entries = comportement || [];
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Journal de classe — comportement & participation</h3>
        <Btn kind="soft" icon="plus" size="sm">Ajouter une note</Btn>
      </div>
      {entries.length === 0 ? (
        <p style={{ color: "var(--ink-soft)", fontSize: 14, margin: 0 }}>Aucune note de comportement sur la période.</p>
      ) : (
        <div style={{ position: "relative", paddingLeft: 22 }}>
          <div style={{ position: "absolute", left: 6, top: 6, bottom: 6, width: 2, background: "var(--border)" }} />
          {entries.map((e, i) => {
            const tn = tone[e.type];
            return (
              <div key={i} style={{ position: "relative", paddingBottom: i === entries.length - 1 ? 0 : 18 }}>
                <span style={{ position: "absolute", left: -22, top: 3, width: 14, height: 14, borderRadius: "50%",
                  background: tn.c, border: "3px solid var(--surface)", boxShadow: "0 0 0 1px var(--border)" }} />
                <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{e.date}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: tn.c, background: tn.bg, padding: "2px 8px", borderRadius: 6 }}>{tn.t}</span>
                  <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{e.motif}</span>
                  {e.matiere !== "—" && <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>· {e.matiere}</span>}
                </div>
                <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "4px 0 0" }}>{e.note}</p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
```
And replace `AmenagementsTab`:
```jsx
function AmenagementsTab({ amenagements }) {
  const tips = {
    tdah: ["Fractionner les consignes longues", "Placer au calme, près du tableau", "Pauses actives autorisées"],
    dyslex: ["Tiers-temps pour les évaluations écrites", "Police adaptée & textes aérés", "Lecture des consignes à voix haute"],
    dyscal: ["Calculatrice et tables autorisées", "Énoncés illustrés et concrets", "Moins d'exercices, plus de temps"],
    dysor: ["Ne pas pénaliser l'orthographe hors dictée", "Correcteur orthographique toléré"],
    dyspra: ["Photocopies plutôt que recopiage", "Quadrillage agrandi"],
    hp: ["Tâches d'approfondissement", "Tutorat entre pairs"],
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card style={{ display: "flex", alignItems: "flex-start", gap: 12, borderColor: "oklch(0.88 0.04 300)", background: "oklch(0.985 0.012 300)" }}>
        <span style={{ color: "oklch(0.5 0.1 300)", marginTop: 1 }}><Icon name="lock" size={18} stroke={2} /></span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>Données sensibles — accès restreint (RGPD)</div>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>
            Visibles uniquement par l'équipe éducative concernée. Consultation tracée. Non communiquées aux parents sans accord.
          </p>
        </div>
      </Card>
      {amenagements.length === 0 ? (
        <Card><p style={{ color: "var(--ink-soft)", fontSize: 14, margin: 0 }}>Aucun aménagement raisonnable déclaré pour cet élève.</p></Card>
      ) : amenagements.map((a) => (
        <Card key={a.code}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <span style={{ fontWeight: 700, fontSize: 16, color: "var(--ink)", fontFamily: "var(--font-display)" }}>{a.label}</span>
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 9 }}>Aménagements appliqués</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {(tips[a.code] || []).map((tip, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13.5, color: "var(--ink)" }}>
                <span style={{ color: "oklch(0.55 0.1 300)" }}><Icon name="check" size={15} stroke={2.2} /></span>{tip}
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Adapter `RemarquesTab` à la forme API**

In `src/screens/RemarquesTab.jsx`, retirer `import { TROUBLES } from "../data.js";`. Replace the computation block at the top of `RemarquesTab` (jusqu'au `const [state...]`):
```jsx
  const valid = results.filter((r) => r.pondere != null);
  const weakest = [...valid].sort((a, b) => a.pondere - b.pondere)[0];
  const best = [...valid].sort((a, b) => b.pondere - a.pondere)[0];
  const prenom = student.prenom || student.p || "L'élève";
  const moy = student.moy ?? 0;
  const hasAmen = (student.amenagements || []).length > 0;

  const draft =
    `${prenom} fournit un travail ${moy >= 7 ? "régulier et solide" : moy >= 6 ? "globalement satisfaisant" : "irrégulier"} sur la période. ` +
    `${best ? `Les résultats en ${best.subject.nom.toLowerCase()} sont encourageants` : ""}${moy < 6 && weakest ? ", mais " + weakest.subject.nom.toLowerCase() + " reste fragile et demande un soutien ciblé" : ""}. ` +
    `${hasAmen ? "Les aménagements prévus sont mis en place et portent leurs fruits. " : ""}` +
    `Je l'encourage à poursuivre ses efforts au cours de la prochaine période.`;
```
Dans la colonne droite (carte « Éléments pris en compte »), remplacer les lignes `Insight` par :
```jsx
          <Insight label="Point fort" value={best ? best.subject.nom : "—"} tone="150" />
          <Insight label="Point d'attention" value={weakest ? weakest.subject.nom : "—"} tone="25" />
          <Insight label="Participation" value="—" tone="230" />
          {hasAmen && <Insight label="Aménagements" value={student.amenagements.map((a) => a.label || a.code).join(", ")} tone="300" />}
```
Dans la carte « Remarques par matière », remplacer `r.sub` par `r.subject` (deux occurrences : `<SubjectDot sub={r.subject} />` et `{r.subject.nom}`).

- [ ] **Step 5: Vérifier la fiche élève**

Run: `npm run dev`, se connecter, ouvrir un élève.
Expected: en-tête (nom, moyenne, tendance, aménagements), Résultats (8 matières + évals dépliables), Comportement (rempli pour Nora El Amrani, vide sinon), Aménagements, Remarques (génération IA simulée). Pas d'erreur console.

- [ ] **Step 6: Commit**

```bash
git add src/screens/Eleve.jsx src/screens/RemarquesTab.jsx
git commit -m "feat: wire student detail (results, behavior, remarks) to API"
```

---

## Task 13: Brancher le Bulletin sur l'API

**Files:**
- Modify: `src/screens/Bulletin.jsx`

- [ ] **Step 1: Remplacer `ScreenBulletin` (chargement API)**

Replace the imports + le composant `ScreenBulletin` en haut de `src/screens/Bulletin.jsx`. Nouveaux imports (retirer `STUDENTS`, `PROGRAMME`, `fullName`, `round1`, `seededResults`, `useMemo`) :
```jsx
// Bulletin.jsx — Bulletin imprimable, lit l'API.
import { useEffect, useState } from "react";
import { AIChip, Btn, Card, Icon, SubjectDot, coteTone } from "../components.jsx";
import { api } from "../api.js";

export function ScreenBulletin({ period, klassId }) {
  const [students, setStudents] = useState([]);
  const [studentId, setStudentId] = useState(null);
  const [bulletin, setBulletin] = useState(null);
  const [iaRemarks, setIaRemarks] = useState(false);

  useEffect(() => {
    if (!klassId) return;
    api(`/classes/${klassId}/students?period=${period}`)
      .then((rows) => {
        setStudents(rows);
        setStudentId((cur) => cur ?? (rows[0] ? rows[0].id : null));
      })
      .catch(() => setStudents([]));
  }, [klassId, period]);

  useEffect(() => {
    if (!studentId) return;
    api(`/students/${studentId}/bulletin?period=${period}`)
      .then((b) => setBulletin(b))
      .catch(() => setBulletin(null));
  }, [studentId, period]);

  if (!students.length || !bulletin) {
    return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "300px minmax(0,1fr)", gap: "var(--gap)", alignItems: "start" }} className="eval-grid">
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }} className="no-print">
        <Card>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 11 }}>Élève</div>
          <select value={studentId} onChange={(e) => setStudentId(+e.target.value)} style={{ width: "100%", padding: "10px 12px",
            borderRadius: 10, border: "1px solid var(--border)", fontSize: 14, fontWeight: 600, color: "var(--ink)",
            background: "var(--surface)", fontFamily: "var(--font-ui)", outline: "none" }}>
            {students.map((s) => <option key={s.id} value={s.id}>{s.prenom} {s.nom}</option>)}
          </select>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <Btn kind="ghost" size="sm" onClick={() => setStudentId((id) => { const i = students.findIndex((s) => s.id === id); return students[(i - 1 + students.length) % students.length].id; })} style={{ flex: 1, justifyContent: "center" }}>
              <Icon name="chevR" size={14} stroke={2} style={{ transform: "scaleX(-1)" }} />Préc.
            </Btn>
            <Btn kind="ghost" size="sm" icon="chevR" onClick={() => setStudentId((id) => { const i = students.findIndex((s) => s.id === id); return students[(i + 1) % students.length].id; })} style={{ flex: 1, justifyContent: "center" }}>Suiv.</Btn>
          </div>
        </Card>

        <Card style={{ background: "var(--ai-bg)", borderColor: "var(--ai-border)" }}>
          <AIChip>Génération assistée</AIChip>
          <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "11px 0 13px" }}>
            Pré-remplir les remarques de bulletin à partir des cotes et du comportement. <b>Relisez avant publication.</b>
          </p>
          <label style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>
            <span onClick={() => setIaRemarks((v) => !v)} style={{ width: 40, height: 23, borderRadius: 999, background: iaRemarks ? "var(--ai-ink)" : "var(--border)",
              position: "relative", transition: "background .2s", flex: "none" }}>
              <span style={{ position: "absolute", top: 2.5, left: iaRemarks ? 19 : 2.5, width: 18, height: 18, borderRadius: "50%",
                background: "#fff", transition: "left .2s", boxShadow: "0 1px 2px rgba(0,0,0,.2)" }} />
            </span>
            Remarques pré-rédigées par l'IA
          </label>
        </Card>

        <Card>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 12 }}>Sortie</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <Btn kind="primary" icon="print" onClick={() => window.print()} style={{ justifyContent: "center" }}>Imprimer le bulletin</Btn>
            <Btn kind="ghost" icon="doc" style={{ justifyContent: "center" }}>Étiquettes imprimables</Btn>
            <Btn kind="ghost" icon="message" style={{ justifyContent: "center" }}>Envoyer aux parents</Btn>
          </div>
        </Card>
      </div>

      <div className="bulletin-wrap" style={{ display: "flex", justifyContent: "center" }}>
        <BulletinSheet bulletin={bulletin} period={period} iaRemarks={iaRemarks} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Remplacer `BulletinSheet` (données API)**

In `src/screens/Bulletin.jsx`, replace `BulletinSheet`:
```jsx
function BulletinSheet({ bulletin, period, iaRemarks }) {
  const { student, results, moy, lacunes, anneeScolaire, klass } = bulletin;
  const remByMatiere = (r) => r.pondere == null ? "—"
    : r.pondere >= 7.5 ? "Très bon trimestre, maîtrise solide."
    : r.pondere >= 6 ? "Résultats satisfaisants, à confirmer."
    : r.pondere >= 5 ? "Acquis fragiles, soutien conseillé."
    : "En difficulté — remédiation nécessaire.";
  const general = `${student.prenom} ${moy >= 7 ? "réalise une bonne période" : moy >= 6 ? "fournit un travail correct" : "traverse une période difficile"}. ` +
    `${moy < 6 ? "Un soutien ciblé est mis en place pour la prochaine période." : "À encourager à poursuivre ses efforts."}`;

  return (
    <div className="bulletin-sheet" style={{ width: 740, background: "#fff", color: "#1a1c1f", borderRadius: 4,
      boxShadow: "0 6px 30px rgba(0,0,0,.1)", border: "1px solid var(--border)", overflow: "hidden" }}>
      <div style={{ padding: "26px 36px", borderBottom: "3px solid var(--primary)", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: "var(--primary)", textTransform: "uppercase" }}>Athénée Royal — FW-B</div>
          <h1 style={{ font: "700 24px/1.1 var(--font-display)", margin: "5px 0 0", letterSpacing: "-0.02em" }}>Bulletin — Période {period.replace("P", "")}</h1>
          <div style={{ fontSize: 12.5, color: "#6b7078", marginTop: 4 }}>Année scolaire {anneeScolaire} · {klass}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "var(--font-display)" }}>{student.prenom} {student.nom}</div>
          <div style={{ fontSize: 12.5, color: "#6b7078", marginTop: 3 }}>N° {student.id} · Titulaire&nbsp;: C. Lambert</div>
          <div style={{ marginTop: 8 }}>
            <span style={{ fontSize: 11, color: "#6b7078" }}>Moyenne générale</span>
            <div style={{ fontSize: 26, fontWeight: 800, fontFamily: "var(--font-num)", color: coteTone(moy).c, lineHeight: 1 }}>{moy.toFixed(1)}<span style={{ fontSize: 14, color: "#9aa0a6" }}>/10</span></div>
          </div>
        </div>
      </div>

      <div style={{ padding: "8px 36px 0" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ color: "#8a9098", fontSize: 10.5, textTransform: "uppercase", letterSpacing: 0.5 }}>
              <th style={{ textAlign: "left", padding: "12px 6px", fontWeight: 700 }}>Matière</th>
              <th style={{ textAlign: "center", padding: "12px 6px", fontWeight: 700 }}>Form.</th>
              <th style={{ textAlign: "center", padding: "12px 6px", fontWeight: 700 }}>Cert.</th>
              <th style={{ textAlign: "center", padding: "12px 6px", fontWeight: 700 }}>Cote</th>
              <th style={{ textAlign: "left", padding: "12px 6px 12px 18px", fontWeight: 700 }}>Remarque</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.subject.id} style={{ borderTop: "1px solid #eceef0" }}>
                <td style={{ padding: "10px 6px" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}><SubjectDot sub={r.subject} /><b style={{ fontWeight: 600 }}>{r.subject.nom}</b></span>
                </td>
                <td style={{ textAlign: "center", padding: "10px 6px", fontFamily: "var(--font-num)", color: "#6b7078" }}>{r.form == null ? "—" : r.form.toFixed(1)}</td>
                <td style={{ textAlign: "center", padding: "10px 6px", fontFamily: "var(--font-num)", color: "#6b7078" }}>{r.cert == null ? "—" : r.cert.toFixed(1)}</td>
                <td style={{ textAlign: "center", padding: "10px 6px", fontFamily: "var(--font-num)", fontWeight: 700, color: coteTone(r.pondere).c }}>{r.pondere == null ? "—" : r.pondere.toFixed(1)}</td>
                <td style={{ padding: "10px 6px 10px 18px", color: "#52575e", fontSize: 12 }}>{iaRemarks ? remByMatiere(r) : <span style={{ color: "#c2c6cb" }}>…</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ padding: "18px 36px 8px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.5, color: "#8a9098", textTransform: "uppercase", marginBottom: 8 }}>Résumé des lacunes</div>
          {lacunes.length === 0 ? <p style={{ fontSize: 12.5, color: "#6b7078", margin: 0 }}>Aucune lacune relevée.</p> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {lacunes.map((l, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "oklch(0.62 0.16 25)", flex: "none" }} />
                  <span style={{ color: "#52575e" }}>{l.theme} <span style={{ color: "#9aa0a6" }}>(non évalué)</span></span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.5, color: "#8a9098", textTransform: "uppercase", marginBottom: 8 }}>Remarque générale</div>
          <p style={{ fontSize: 12.5, color: "#3c4046", margin: 0, lineHeight: 1.55 }}>{iaRemarks ? general : <span style={{ color: "#c2c6cb" }}>À compléter par le titulaire…</span>}</p>
        </div>
      </div>

      <div style={{ padding: "20px 36px 28px", marginTop: 8, display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "#9aa0a6" }}>
        <div>Signature du titulaire<div style={{ width: 150, borderBottom: "1px solid #d4d7da", marginTop: 26 }} /></div>
        <div>Signature des parents<div style={{ width: 150, borderBottom: "1px solid #d4d7da", marginTop: 26 }} /></div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Vérifier le bulletin**

Run: `npm run dev`, se connecter, aller sur « Bulletins ».
Expected: sélecteur d'élève (18), Préc./Suiv., feuille A4 avec moyennes réelles, lacunes (Pythagore, Statistiques…), toggle remarques IA, Imprimer (Ctrl+P). Pas d'erreur console.

- [ ] **Step 4: Build de production**

Run: `npm run build`
Expected: build réussi sans erreur.

- [ ] **Step 5: Commit**

```bash
git add src/screens/Bulletin.jsx
git commit -m "feat: wire bulletin screen to API"
```

---

## Task 14: README serveur + vérification finale

**Files:**
- Create: `server/README.md`

- [ ] **Step 1: Documenter le serveur**

Create `server/README.md`:
```markdown
# Carnet — Backend (Phase 1.A)

API Fastify + Prisma/SQLite pour la lecture des données du parcours enseignant.

## Démarrage

Depuis la racine du projet :

    npm run server:install
    npm --prefix server run migrate -- --name init
    npm run seed
    npm run dev

`npm run dev` lance le frontend (5173) et l'API (3001) ensemble.

## Comptes de démonstration

Tous les comptes seedés partagent le mot de passe **carnet2026**
(démo uniquement — jamais en production).

- camille.lambert@carnet.be — titulaire 3e B (compte par défaut)
- luis.garcia@carnet.be — direction

## Tests

    npm --prefix server test

## Notes

- SQLite en dev ; schéma conçu portable PostgreSQL (changer `provider` + `DATABASE_URL`).
- Endpoints en lecture seule (Phase 1.A). Écritures, IA réelle et cadre RGPD
  des données sensibles : sous-projets ultérieurs.
```

- [ ] **Step 2: Vérification complète de bout en bout**

Run:
```bash
npm --prefix server test
npm run build
```
Expected: tests serveur verts, build frontend réussi.

Puis `npm run dev`, se connecter, parcourir : Tableau de bord → clic élève → Fiche élève (4 onglets) → Bulletins (impression) → Déconnexion. Vérifier l'absence d'erreur console.

- [ ] **Step 3: Commit**

```bash
git add server/README.md
git commit -m "docs: add server README for phase 1.A"
```

---

## Notes de mise en œuvre

- **Ordre des tâches** : strictement séquentiel (1→14). Le backend (1-6) doit être vert avant le câblage frontend (8-13).
- **TDD** : Tasks 3, 5, 6 écrivent le test avant l'implémentation. Ne pas implémenter avant d'avoir vu le test échouer.
- **`src/data.js` conservé** : les écrans Analyse/Programme/Parents/Évaluations/Injection continuent de l'importer ; ne pas le supprimer.
- **`seededResults` / `COMPORTEMENT` / `PROGRAMME` / `fullName`** restent exportés de `data.js` pour les écrans encore en mock ; seuls les 4 écrans câblés cessent de les utiliser.
- **Windows/PowerShell** : les commandes `curl`/`$(...)` des vérifications manuelles peuvent nécessiter une adaptation ; les tests Vitest sont la vérification de référence, indépendante du shell.
