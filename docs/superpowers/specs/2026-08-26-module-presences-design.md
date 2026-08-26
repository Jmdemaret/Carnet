# Module Présences — conception

> Statut : **conçu, en attente de validation**. Issu d'une cartographie du dépôt
> (6 agents), de 3 approches concurrentes et de 3 juges à lentilles distinctes
> (terrain / paresse d'ingénierie / conformité FW-B).

## Objectif

Permettre au professeur de **faire l'appel** avec le minimum d'interactions, à
la fois sur les cours de son horaire et **hors horaire** (remédiation, retenue,
sortie, remplacement), puis d'y greffer l'**évaluation** (comportement,
participation, points).

## Décisions utilisateur (validées)

| Question | Réponse |
|---|---|
| Qui encode | **Le prof, pour ses cours** (pas de vue école/éducateur) |
| Statuts | **Présent / Absent / Retard** — justification traitée après coup |
| Hors horaire | Remédiation, retenue, sortie, remplacement — **les 4** |
| Sortie multi-classes | **Oui, liste libre d'élèves** |
| Format | **Tiroir latéral**, pas d'écran plein |
| Ordre | **Noyau présence d'abord**, évaluation ensuite |
| Droits horaire | L'utilisateur **est admin** → aucun assouplissement nécessaire |

## Contraintes du code existant (vérifiées, pas supposées)

1. `ScheduleSlot` = `{klassId, weekday 1..7 ISO, startTime "HH:MM", endTime?, ordre}` —
   **ni matière ni professeur**. Les pastilles se calculent donc par **classe**.
2. `Session` = `{klassId, slotId?, date "YYYY-MM-DD", titre?, contenu?, devoirs?}`,
   `@@unique([slotId, date])`. `slotId = null` ⇒ **séance ponctuelle** (déjà prévu).
3. Les séances **ne sont pas matérialisées** : `computeOccurrences()`
   (`services/journal.js`) les génère à la volée. Seules les séances remplies existent.
4. Les comparaisons d'heures sont **lexicales** sur `"HH:MM"` (convention posée
   `schedule.js:3`) — aucune conversion en minutes nécessaire.
5. `abs_nonjust` vaut **0 à poids plein** dans les moyennes (`grades.js:66-69`) ;
   `abs_just` est neutre.
6. `Student.comp/part/focus/risk` sont **posés à la création et jamais modifiables**
   (`PUT /api/admin/students/:id` n'accepte que prenom/nom/style/troubles).
   `part` n'est lu nulle part ⇒ **la participation par cours n'existe pas**.
7. `GET /api/classes/:id/students` fait du **N+1 sévère** (~6 requêtes/élève × 2 périodes).
8. `clearSeance()` (bouton « Effacer », `Journal.jsx`) est à **un tap**.
9. `TopBar` (`shell.jsx:69`) : `height:64`, `flex`, `gap:16`, **sans `flex-wrap`** ;
   `styles.css` n'a que 1000px / 860px / print — **pas de breakpoint < 768px**.
10. Le seed ne crée **aucun** `ScheduleSlot` ⇒ prévoir un **démarrage à froid**.

## Modèle de données (additif)

```prisma
model Attendance {
  id        Int      @id @default(autoincrement())
  sessionId Int
  studentId Int
  statut    String   // "present" | "absent" | "retard"
  justifie  Boolean  @default(false)   // qualifié APRÈS COUP
  authorId  Int?                        // audit ; gratuit maintenant, coûteux après
  session   Session  @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  student   Student  @relation(fields: [studentId], references: [id])
  @@unique([sessionId, studentId])
}

// Session : + presenceAt DateTime?   (horodaté SERVEUR)
//           + effectif   Int?        (nb de participants figé à l'appel)
//           + startTime  String?     (TOUJOURS rempli, y compris depuis le slot)
// BehaviorEntry : + sessionId Int?   (crochet participation, phase 3)
// + index unique partiel : Session(klassId, date, startTime) WHERE slotId IS NULL
```

**Règle de stockage — asymétrique et assumée :**
- **Cours de l'horaire** : la liste se déduit de la classe ⇒ on n'écrit que les
  **exceptions** (`absent` / `retard`). Présent = aucune ligne. `effectif` fige le
  nombre d'élèves pour qu'un changement de classe ultérieur ne réécrive pas l'histoire.
- **Séance ponctuelle (liste libre)** : la liste n'est déductible de rien ⇒ on écrit
  **une ligne par participant, `present` compris**.

**Vocabulaire délibérément neutre** (`present|absent|retard` + `justifie`), distinct
de `Grade.status` (`note|abs_just|abs_nonjust`). Un helper
`attendanceToGradeStatus({statut, justifie})` fait le pont **en lecture seule** ;
**jamais d'écriture automatique dans les cotes**.

## API

| Route | Rôle |
|---|---|
| `GET /api/classes/:id/presence/day?date=YYYY-MM-DD` | Une seule requête : créneaux du jour + séances existantes (`presenceAt`, `effectif`, exceptions) + **liste d'élèves dédiée** (jamais `/classes/:id/students`) |
| `PUT /api/presence` | Upsert `Session` + remplace les `Attendance` dans **une transaction**. Renvoie `presenceAt`. |
| `DELETE /api/sessions/:id` (existant) | **Ajouter une garde 409** si des présences existent |

Le **serveur ne lit jamais `new Date()`** pour choisir le cours : le client envoie
la date/heure, le serveur répond. (Unanimité des 3 juges.)

## UX

**Pastilles** dans `TopBar` (zone droite) : `précédent · en cours · suivant`, plus
une 4ᵉ « + » pour le hors horaire. Gris = appel non fait · vert « ✓2 » = fait avec
2 exceptions. Calcul côté client par comparaison de chaînes `"HH:MM"`.

**Tiroir** (`Drawer` existant) :
- Liste **1 colonne**, **NOM en capitales avant le prénom**, lignes 56 px, tri par nom.
- Tout le monde **présent (vert) par défaut**.
- 1 tap sur la ligne cycle : présent → absent → retard → présent. **La ligne ne fait
  QUE le cycle** (pas de 2ᵉ cible : un mis-tap créerait une donnée fantôme).
- Bouton « **Valider (16/18)** » + sauvegarde à la fermeture + ligne « Enregistré · Annuler ».
- Sélecteur `Présence | Participation` (phase 3) : en mode Participation, un tap =
  une entrée de comportement. **Doit fonctionner sur un élève PRÉSENT.**

**Coût cible** : 3 gestes pour 18 élèves dont 2 absents. Hors horaire : +2.

**Démarrage à froid** : si la classe n'a aucun créneau, les pastilles affichent
« Aucun horaire » et renvoient vers la saisie de l'horaire ; l'appel reste possible
en mode hors horaire.

## Correctifs bloquants à appliquer (trouvés par les juges dans le code réel)

*Intégrité*
1. **409** sur `DELETE /api/sessions/:id` si des présences existent (`clearSeance()` est à un tap).
2. `presenceAt` **horodaté serveur** — une trace client sans fuseau ni auteur est pire qu'aucune trace.
3. `attendance.deleteMany` **avant** `session.deleteMany` lors de la suppression de classe (`admin.js:193`).
4. `"attendance"` ajouté à `TABLES` de `services/snapshot.js`, **après `"session"` et `"student"`** — sinon absent des sauvegardes.
5. `onDelete: Cascade` explicite dans `schema.prisma`.
6. Garder la validation `isoWeekday(date) === slot.weekday` (`journal.js:62-64`).
7. Index unique **partiel** pour les ponctuelles (`@@unique([slotId,date])` ne protège rien quand `slotId` est NULL en SQLite).

*Métier*
8. **Jamais `abs_nonjust` par défaut** (= 0 à poids plein).
9. `authorId Int?` posé dès la migration (seul moment gratuit).
10. **Pas de champ `motif` libre** : données de santé de mineurs en clair, recopiées dans chaque snapshot, sans purge.
11. Aucune écriture automatique vers `Grade.status` — indice **en lecture seule**.
12. Le carnet **n'est pas** le registre officiel de présences de l'établissement.

*Terrain*
13. Dimensionner pour **30 élèves**, pas 18.
14. Corriger `TopBar` **avant** d'y ajouter les pastilles (pas de `flex-wrap`, pas de breakpoint < 768px).
15. Commit **visible** (wifi d'école capricieux) — pas seulement de l'autosave.
16. Aucune cible tactile **< 44 px**.
17. Pas d'appui long (conflit avec la sélection iPadOS).
18. **Liste d'élèves dédiée** — `GET /classes/:id/students` est inutilisable ici (N+1).

## Lots de livraison

1. **Noyau** — pastilles + tiroir + appel sur les cours de l'horaire. *(ce lot)*
2. **Hors horaire** — séance ponctuelle, sélecteur d'élèves multi-classes.
3. **Évaluation inline** — mode Participation → `BehaviorEntry.sessionId`.
4. **Finitions** — justification après coup, indice d'absence en lecture seule
   dans la grille d'évaluations, points/cotes rapides.

## Hors périmètre (à ajouter quand le besoin sera réel)

Export administratif (attendre le format légal exact), statistiques d'assiduité,
minutes de retard, mode hors ligne / PWA, notification aux parents, recalcul de
`comp`/`part`, cloisonnement multi-professeurs, `ScheduleSlot.subjectId`.
