# Carnet — Feuille de route

_Mise à jour : 2026-06-11. Document vivant : cocher les lots au fur et à mesure._

## Recadrage produit (2026-06-11)

Carnet est un outil pour **un professeur**, sur **une matière**, de **gestion de
cours et de contenu**. Il cohabite avec **deux autres modules** (création de
contenu) développés séparément.

**Hors périmètre de cette app** (gérés ailleurs) :
- Direction, rôles multiples à l'échelle école, **portail parents**.
- **Cadre RGPD** des données sensibles : géré par la direction, qui autorise la
  divulgation des aménagements aux professeurs. Ici, les aménagements sont une
  **information en lecture seule** transmise au prof — aucune mécanique de
  consentement/chiffrement/journal d'accès dans cette app.

**Principe IA** : si un module peut se faire **sans appeler de tokens**
(déterministe/local), on le fait comme ça. Le LLM reste une **option**.

## Décisions verrouillées

1. **Rôles** : le compte prof reçoit le **droit admin** (débloque la création de
   classe) ; **drapeau « actif » par rôle appliqué côté serveur** ; action
   « rendre administrateur ». RACI entièrement éditable = reporté (si multi-utilisateurs un jour).
2. **Remarques IA** : **gabarit déterministe sans tokens par défaut** ; LLM Haiku
   activable via `ANTHROPIC_API_KEY`.
3. **Structure** : une matière, **plusieurs classes (groupes)** ; les évaluations
   sont rattachées à une classe.
4. **Calcul des absences** : justifié / malade / dispensé = **exclu** de la
   moyenne ; absent non justifié = **0** (réglable) ; option **« moyenne sur le
   certificatif seulement »**.

## État actuel

- **Phase 1 (socle)** terminée et fusionnée : backend Fastify+Prisma/SQLite, auth
  JWT, lecture (tableau de bord/élève/bulletin), encodage des cotes, admin CRUD,
  bulletin PDF, analyse. 82 tests backend.
- **2.A remarques IA (LLM Haiku)** fusionnée, **complétée par le Lot 6** : la
  remarque est désormais générée **sans tokens par défaut** (gabarit), le LLM
  restant une option (décision #2).
- À recentrer/compléter selon les lots ci-dessous.

## Lots (ordre conseillé) & estimations

> Estimations en jours-dev, à affiner. Chaque lot = un cycle court design → implémentation → vérif.

- [x] **Lot 0 — Recentrage mono-prof** (fait) : masquer **Parents** du menu ;
  aménagements = « communiqués par la direction (lecture seule) » (retirer le
  langage RGPD/consentement) ; l'**Administration** devient l'espace du prof.
- [x] **Lot 1 — Classes & élèves + admin** (fait) : prof = admin
  (`isAdmin` sur l'utilisateur, garde `requireAdmin`) ; **activation/désactivation
  par rôle** appliquée côté serveur ; action « rendre administrateur » ; **CRUD
  élèves** (ajout/édition/suppression + **collage d'une liste** de classe) ;
  création de classe accessible au prof.
- [x] **Lot 2 — Évaluations structurées** (fait) : sections/titres avec
  points (barème par section) ; encodage adapté.
- [x] **Lot 3 — Statut d'absence (cotation)** (fait) : statut par cote
  (noté / absent justifié = exclu / absent non justifié = 0), posé à
  l'encodage, appliqué partout dans le calcul des moyennes.
- [x] **Lot 3b — Option formatif exclu** (fait) : drapeau `Subject.certOnly` ;
  quand actif, la **moyenne pondérée se calcule sur le certificatif seul** (le
  formatif reste affiché mais n'entre pas dans le calcul) ; réglable par matière
  dans l'écran Administration (interrupteur + badge « Cert. seul »).
- [ ] **Lot 4 — Import d'évaluations sans tokens** (~2–3 j, après exemples) :
  parseur du format tableur ; **rapprochement flou** des noms avec la liste de
  classe ; total + points par section ; écran de validation.
- [x] **Lot 6 — IA sans tokens** (fait) : remarques par **gabarit déterministe
  sans tokens par défaut** (aucune clé requise) ; bascule **« Rédaction par IA »**
  optionnelle (Haiku via `ANTHROPIC_API_KEY`, dégrade en 503 propre si absente).
- [x] **Lot 5 — Journal / agenda** (fait) : module neuf, **basé sur un horaire
  hebdomadaire**. Spec : `docs/superpowers/specs/2026-06-11-lot5-journal-agenda-design.md`.
  Trois sous-lots livrés :
  - [x] **5.A — Horaire** (fait) : `ScheduleSlot` (jour 1–7, heure début/fin) +
    CRUD (lecture auth / écriture admin) + écran **Journal** (sélecteur de classe,
    grille Lun–Ven, éditeur de créneaux). 161 tests backend.
  - [x] **5.B — Journal / séances** (fait) : `Session` (occurrences **virtuelles**
    calculées sur la période depuis l'horaire) + `GET journal` / `PUT sessions`
    (upsert par créneau+date) / `DELETE` ; onglet **Séances** (liste à compléter +
    tiroir titre / ce qui a été vu / devoirs / échéance). 178 tests backend.
  - [x] **5.C — Agenda** (fait) : `GET agenda?month=AAAA-MM` agrège par jour
    séances + échéances de devoirs + évaluations (dates `JJ/MM` parsées avec
    l'année de la période via `evalDateToISO`) ; onglet **Agenda** = grille
    calendrier mensuelle (nav mois, puces séances cliquables, évals colorées,
    marqueur devoirs, légende). 187 tests backend.
- [ ] **Lot 7 — Intégration** avec les 2 modules de contenu (à définir).

**Cœur utilisable (0→4 + 6)** ≈ 6,5–11,5 j. **+ Journal (5)** ≈ 3–5 j.
→ v1 mono-prof utilisable : **~2–3 semaines** de dev (hors journal & intégration).

## Format d'évaluation recommandé (pour l'import sans tokens, Lot 4)

Standardiser chaque éval en **tableur (CSV/Excel)** :
- **Une ligne par élève** : `Nom | Prénom | <Section A> | <Section B> | … | Total`.
- L'en-tête encode **titres de sections + points max** : `Compréhension (/20)`,
  `Application (/30)`, `Total (/50)`.
- Rapprochement des noms par **correspondance floue** avec la liste de classe
  (tolère accents/fautes) ; les cas ambigus sont validés à la main.

Avantage : **zéro token**, import fiable, points par section automatiques. Les
scans/manuscrits (qui exigeraient OCR/IA) sont à éviter. Un **modèle de fichier**
sera fourni au démarrage du Lot 4.
