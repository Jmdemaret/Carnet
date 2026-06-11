# Carnet — Suivi & bulletins FW-B

Application de suivi d'élèves et de génération de bulletins pour l'enseignement
en Fédération Wallonie-Bruxelles (FW-B). Implémentation du design validé dans
Claude Design (projet « Suivi Élève Belgique », direction visuelle « Atelier »).

## Modules

- **Tableau de bord** — stats de classe, liste d'élèves triable, détection IA des élèves à suivre, liste « À faire ».
- **Élèves / Fiche élève** — résultats par matière (formatif / certificatif / pondéré, dépliables), journal de comportement, aménagements raisonnables (cadre RGPD), remarque générale assistée par IA (propose → le prof valide).
- **Évaluations** — par matière et période, extraction IA des thèmes d'un sujet, grille d'encodage des cotes.
- **Injection** — import IA en 4 étapes (modèle → copies → traitement → validation) avec niveau de confiance par ligne.
- **Bulletins** — feuille A4 imprimable (`Ctrl+P` / bouton Imprimer), remarques pré-rédigées par l'IA en option, résumé des lacunes.
- **Analyse** — distribution des moyennes, élèves en difficulté, moyenne par matière, synthèse IA.
- **Programme** — couverture du curriculum par matière (donut %), compétences à planifier, rattachement IA.
- **Parents** — fil des communications par canal, composer avec suggestion IA, note RGPD.
- **Administration** — 7 sections éditables (matières & pondérations, classes, référentiel, motifs, profils, utilisateurs & permissions, paramètres).

## Démarrage

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build de production dans dist/
```

## État actuel

Frontend React + Vite avec **données mock** (`src/data.js`) : 18 élèves de 3e B,
8 matières, évaluations et curriculum FW-B plausibles. Les flux IA (remarques,
extraction de thèmes, injection) sont simulés côté client — les brancher sur une
vraie API (LLM + backend) est l'étape suivante de la feuille de route établie
pendant la phase de design (Phase 1 MVP : saisie manuelle ; Phase 2 : IA
assistante ; Phase 3 : extraction par scan).

## Structure

```
src/
  data.js            Données mock + helpers (couleurs matières, résultats générés)
  components.jsx     UI partagés (Icon, Card, Cote, Btn, Drawer, Switch…)
  shell.jsx          Sidebar + barre supérieure (périodes P1/P2/P3)
  App.jsx            Routing, thème (variables CSS), titres
  screens/           Un fichier par module
  styles.css         Styles globaux, responsive tablette, impression A4
```
