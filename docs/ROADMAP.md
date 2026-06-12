# Carnet — Feuille de route

_Mise à jour : 2026-06-12. Document vivant : cocher les lots au fur et à mesure._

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
- [x] **Lot 4 — Import d'évaluations (Excel)** (fait) : script ré-exécutable
  `server/scripts/import-bulletins.mjs` (lecture `Documents/Bullettin Excel/*.xlsx`,
  P2/P3/P4, barème/titre/date extraits, dates manquantes = lendemain du 1er jour de
  période, absents justifiés, rapprochement flou des noms). ~1574 cotes importées.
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

## Retour utilisateur — lots livrés (juin 2026)

- [x] **Suivi élève** : comportement (CRUD, motifs du référentiel) + profil &
  aménagements éditables par élève (fiche + Administration → gérer les élèves).
- [x] **Réglages** : admin via Utilisateurs, retrait de l'« échelle de cotation »
  mock, **périodes éditables** (dates/libellé/courante).
- [x] **Programme** : compétences `domaine`/`niveau`, **import par collage**,
  **liaison aux évaluations** (cases à cocher), écran **couverture** (donut, lacunes).
- [x] **IA configurable** : carte Assistant IA (Anthropic **ou Gemini** + clé,
  stockée localement, jamais réaffichée).
- [ ] **Lot E — Étiquettes des remarques** : PDF d'étiquettes par élève.
  **EN ATTENTE des mesures de l'encart du bulletin** (dimensions + format de planche).

## Gestion des données & bulletin (livré 2026-06-12, « Avant le P4 »)

- [x] **Suppression d'une classe** : Administration → Classes & cours, bouton
  **Supprimer** par classe → confirmation par **saisie du nom exact** ; cascade
  complète (élèves, cotes, évals, séances, créneaux, comportements, aménagements).
- [x] **Sauvegardes complètes** (backup / restauration / retour arrière) :
  Administration → Paramètres → **Sauvegardes & restauration**. Bouton
  d'enregistrement (instantané JSON complet de la base), liste avec
  **Restaurer** (crée d'abord une sauvegarde auto « Avant restauration »),
  **Télécharger** (fichier `.json` ré-importable) et **Importer un fichier**.
  Modèle `Snapshot` exclu des dumps → l'historique survit aux restaurations.
- [x] **Bulletin en pourcentage** : « Savoir faire » = **somme des points obtenus /
  somme des pondérations × 100** (`periodPercent`). Endpoint `bulletin-annuel`.
- [x] **Design du bulletin papier recréé** : grille `NEERLANDAIS × Périodes`
  (Savoir faire %, Savoir être → Comportement/Matériel), puis
  **Observations — Remarques** par période + colonne **Signature des parents**.
- [x] **Comportement / Matériel éditables + repris de l'Excel** : modèle
  `BulletinAnnex` (TB/B/S/F, vide = **N/A**) ; cases modifiables au bulletin
  (enregistrement auto) ; import des colonnes Comportement/Matériel des fichiers
  Excel (179 appréciations, en P3 ; P2/P4 vides → N/A).
- [x] **PDF serveur au nouveau design** : `GET /bulletin/pdf` génère le bulletin
  annuel en % (PDFKit), bouton **Télécharger le PDF** réactivé.
- [ ] **Journal détaillé des changements + annulation fine** (action par action) :
  option retenue « **les deux, snapshots d'abord** » → snapshots livrés ; le journal
  par champ reste à faire si le besoin se confirme.

## Propositions d'amélioration (backlog)

1. **Sélecteur de classe — rafraîchissement auto** : après création de la 1re
   classe dans Administration, la barre du haut ne se met à jour qu'au refresh →
   recharger la liste au retour de l'Admin.
2. **Gestion du mot de passe** : pas d'écran pour changer/réinitialiser le mot de
   passe (invite = `carnet2026`). Ajouter « changer mon mot de passe » + reset admin.
3. **État vide guidé** : sans classe, afficher « Créez votre première classe »
   sur le tableau de bord / Élèves au lieu d'un écran vide.
4. **Réduire aux matières enseignées** : option mono-prof pour ne garder que ta/tes
   matière(s) (ex. Néerlandais) — bulletins et nouvelles classes épurés (8 matières
   de démo actuellement).
5. **Override de la cote finale** : fixer manuellement la cote finale d'une matière
   au bulletin (au lieu de la moyenne calculée).
6. **Import du référentiel officiel** : aide guidée pour verser les attendus FW-B
   P3–P6 du PDF (le parseur PDF automatique a échoué ici).
7. **Nettoyage des écrans hérités** : Injection / Parents (encore mock) — retirer
   ou repurposer (Injection → futur import Lot 4).
8. ~~**Export / sauvegarde** des données du prof~~ → **fait** (sauvegardes
   complètes JSON, voir section « Gestion des données »). Reste éventuel : export CSV.
9. **Import roster par fichier** (CSV/Excel) en plus du collage.
10. ~~**PDF serveur au nouveau design**~~ → **fait** : `/bulletin/pdf` génère le
    bulletin annuel en % (PDFKit `buildAnnualBulletinPdf`). Reste : retirer
    l'ancien `buildBulletinPdf` (code mort, ~250 lignes).
11. ~~**Comportement / Matériel saisissables**~~ → **fait** : `BulletinAnnex`
    (TB/B/S/F, vide = N/A), éditables au bulletin + **repris de l'Excel** à
    l'import (présents en P3 ; P2/P4 vides → N/A).
12. **Observations par période stockées** : champ de remarque par période et par
    élève en base (au lieu d'une case vierge à remplir à la main), avec pré-remplissage IA optionnel.
13. **Sauvegarde automatique avant opérations risquées** (import, suppression de
    classe, vidage) : créer un snapshot « auto » sans action de l'utilisateur.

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
