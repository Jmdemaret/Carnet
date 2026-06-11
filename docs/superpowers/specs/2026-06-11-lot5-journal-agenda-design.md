# Lot 5 — Journal de classe / agenda — design

_Validé le 2026-06-11. Module neuf, déterministe, **zéro token**._

## Intention

Doter Carnet d'un **journal de classe** (document FW-B : date, ce qui a été vu,
devoirs) couplé à un **agenda**, **basé sur un horaire hebdomadaire** récurrent.
Périmètre v1 retenu (décisions verrouillées) :

- **Horaire hebdomadaire récurrent** par classe (l'option « horaire » a été
  choisie plutôt que la saisie 100 % libre).
- **Pas de planning prévisionnel** (séquence de sujets planifiés à l'avance) en
  v1 — viendra plus tard.
- Les **évaluations existantes** (déjà datées) sont superposées à l'agenda.

## Approche : occurrences virtuelles (recommandée et validée)

L'horaire définit des créneaux hebdomadaires. L'agenda **calcule** les
occurrences de séances à la volée à partir de `créneaux × plage de dates de la
période`. Une ligne `Session` n'est **écrite qu'au moment où le prof remplit la
séance**. Avantages : les séances vides à compléter apparaissent
automatiquement, changer l'horaire en cours d'année ne crée pas de lignes vides
orphelines, et il n'y a aucun bouton « régénérer » à maintenir.

(Alternative écartée : matérialiser chaque occurrence en ligne → logique de
régénération à chaque changement d'horaire + lignes vides en masse.)

## Modèle de données (2 tables neuves)

```prisma
model ScheduleSlot {            // l'horaire hebdo du cours, par classe
  id        Int     @id @default(autoincrement())
  klassId   Int
  weekday   Int     // 1 = lundi … 7 = dimanche (ISO 8601)
  startTime String  // "09:00"
  endTime   String? // "09:50" (optionnel)
  ordre     Int     @default(0)
  klass     Klass   @relation(fields: [klassId], references: [id])
}

model Session {                 // une séance du journal (créée à la 1re saisie)
  id             Int     @id @default(autoincrement())
  klassId        Int
  slotId         Int?            // créneau d'origine (null = séance ponctuelle)
  date           String          // ISO "YYYY-MM-DD" (triable)
  titre          String?         // thème de la séance
  contenu        String?         // « ce qui a été vu »
  devoirs        String?         // énoncé des devoirs
  devoirEcheance String?         // date ISO d'échéance (optionnel)
  klass          Klass         @relation(fields: [klassId], references: [id])
  slot           ScheduleSlot? @relation(fields: [slotId], references: [id])
  @@unique([slotId, date])       // une séance par occurrence de créneau
}
```

Dates stockées **ISO** (`2026-06-11`) pour le tri et le mappage calendrier. Les
anciennes dates d'éval `"JJ/MM"` sont converties (avec l'année de la période)
lors de la superposition.

## Découpage (ordre d'implémentation)

- **5.A — Horaire** : `ScheduleSlot` + migration + CRUD
  (`GET/POST/PUT/DELETE`, lecture = auth, écriture = admin) + panneau de config
  dans l'écran Journal/Admin (invite à définir l'horaire s'il est vide).
- **5.B — Journal / séances** : `Session` + calcul des occurrences sur la période
  + liste des séances à compléter + tiroir d'édition
  (titre / ce qui a été vu / devoirs / échéance) ; upsert par
  `(klassId, slotId, date)`.
- **5.C — Agenda** : grille calendrier (mois) superposant séances + échéances de
  devoirs + évaluations ; clic sur un jour pour saisir.

## API (déterministe)

- `GET /api/classes/:id/schedule` — créneaux triés (weekday, startTime).
- `POST /api/classes/:id/schedule` — créer un créneau (admin).
- `PUT /api/schedule/:slotId` — modifier (admin).
- `DELETE /api/schedule/:slotId` — supprimer (admin).
- `GET /api/classes/:id/journal?period=P2` — occurrences (pleines + vides) sur la
  période, triées par date+heure, avec la `Session` si présente + devoirs +
  évaluations du jour. _(5.B)_
- `PUT /api/sessions` — upsert par `(klassId, slotId, date)`. _(5.B)_
- `POST /api/classes/:id/sessions` — séance ponctuelle hors horaire. _(5.B)_
- `DELETE /api/sessions/:id` — vider une séance. _(5.B)_
- `GET /api/classes/:id/agenda?month=YYYY-MM` — agrégation par jour. _(5.C)_

## Tests

Un fichier de tests par sous-lot (`lot5a.test.js`, `lot5b.test.js`,
`lot5c.test.js`) : CRUD + validation horaire (5.A), calcul d'occurrences +
upsert idempotent (5.B), agrégation agenda + superposition évals (5.C). Nettoyage
**hard-delete** des entités créées (convention `admin.test.js`).

## Hors périmètre v1

Planning prévisionnel, récurrences complexes (semaines A/B, jours fériés,
congés scolaires), liaison séance ↔ compétences du curriculum, notifications.
