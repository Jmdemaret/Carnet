# Phase 2 — Cœur de correction des réponses (tranche 1)

> Statut : **conçu et approuvé** (2026-06-21). Tranche 1 = cœur pur et testé.
> Tranches suivantes (hors périmètre ici) : persistance Prisma, formulaire de
> corrigé, extraction des réponses manuscrites par question (vision), UI de
> validation.

## Objectif

Corriger les **réponses des élèves** par rapport à un **corrigé défini par le
prof**, en **local** (aucune donnée ne quitte la machine, aucun coût de jetons).
Deux familles de questions, traitées différemment :

- **Fermées** (vocabulaire, conjugaison, texte à trous, traduction courte,
  vrai/faux) → correction **déterministe** fiable (normalisation + flou +
  variantes acceptées). Pas de LLM.
- **Ouvertes** (compréhension, expression écrite) → **assistance** par LLM
  **local** (Ollama texte), avec repli déterministe par mots-clés. Toujours une
  **proposition à valider**, jamais une note ferme.

Contrainte dure (rappel) : 100 % local, RGPD, zéro coût de jetons.

## Décisions

- Approche **hybride** (déterministe + LLM local), confirmée par l'utilisateur.
- Corrigé **saisi dans l'app** (questions + réponses attendues / mots-clés /
  points), pas extrait d'une copie modèle.
- Première tranche = **cœur testable** : services purs, I/O et LLM **injectés**
  (comme la Phase 1). Aucune dépendance Ollama/DB dans les tests, aucun risque
  de migration sur `dev.db`.

## Contrat de données (objets simples, persistés plus tard)

```js
// Une question du corrigé
question = {
  id,                         // identifiant stable
  type: "closed" | "open",
  prompt,                     // énoncé (affichage / contexte LLM)
  points,                     // points max de la question
  // --- type "closed" ---
  accepted: ["antwoord", "het antwoord"], // variantes acceptées (≥ 1)
  tolerance: 0.85,            // seuil de similarité (1 = exact strict)
  caseSensitive: false,       // défaut : insensible à la casse/accents
  // --- type "open" ---
  modelAnswer: "…",           // réponse de référence (optionnelle)
  keywords: ["…", "…"],       // mots-clés attendus (repli déterministe)
}

// Réponses d'un élève : map questionId -> texte
studentAnswers = { "q1": "het antwoord", "q2": "…" }
```

Résultat d'une question :
```js
{
  questionId, type, points,            // points obtenus
  max,                                  // points max
  method,                               // "exact" | "fuzzy" | "none" | "llm" | "keywords"
  confidence,                           // 0..1
  justification,                        // texte (questions ouvertes)
  needsReview,                          // bool (toujours true pour "open")
}
```

## Composants (`Bulletin/server/src/services/`)

1. **`answer-normalize.js`** — `normalize(text, {keepPunct})` : minuscules,
   NFD sans diacritiques, espaces compactés, ponctuation retirée par défaut.
   Réutilise l'esprit de `name-match.js`.

2. **`grade-closed.js`** — `gradeClosed(studentAnswer, question)` :
   - vide → `{points:0, method:"none", confidence:1}` ;
   - match exact (après normalisation) sur une variante → plein points,
     `method:"exact"`, `confidence:1` ;
   - sinon similarité (ratio Levenshtein) max sur les variantes ; si
     `≥ tolerance` → plein points, `method:"fuzzy"`, `confidence = ratio` ;
   - sinon `{points:0, method:"none", confidence:1}`.
   - Pas de demi-points en tranche 1 (tout ou rien par question ; un texte à
     trous = N questions).

3. **`grade-open.js`** — `gradeOpen(studentAnswer, question, {llmFn})` :
   - construit un prompt demandant au modèle **local** de noter `0..points`
     contre `modelAnswer`/énoncé, sortie JSON `{points, justification,
     confidence}` (temperature 0) ;
   - `llmFn` injectable (défaut : client Ollama texte calqué sur
     `vision-ocr.js`) ; parsing tolérant (fences ```json, texte parasite) ;
   - **repli** si `llmFn` absent / erreur / JSON invalide : score par
     **couverture de mots-clés** (`keywords`), `method:"keywords"`,
     `confidence` basse ;
   - points hors borne → **clampés** `[0, points]` ;
   - `needsReview` **toujours true**.

4. **`grade-evaluation.js`** — `gradeEvaluation(answerKey, studentAnswers,
   {llmFn})` : route chaque question (closed/open), agrège
   `{questions:[…], total, max, needsReview:[…ids], confidence}`. Pur.

## Gestion d'erreurs

- Réponse manquante/vide → 0 point + flag.
- LLM indisponible ou JSON invalide → repli mots-clés + confiance basse + flag.
- Note LLM hors borne → clamp `[0, max]`.
- Une question qui échoue n'interrompt pas l'évaluation (résultat dégradé +
  flag).

## Tests (vitest, sans infra)

- `answer-normalize` : casse, accents (NFD), espaces, ponctuation.
- `grade-closed` : exact, faute de frappe sous/au-dessus du seuil, variantes
  multiples, vide, faux.
- `grade-open` : LLM **simulé** déterministe, tolérance de parsing, clamp,
  chemin de repli mots-clés (sans LLM).
- `grade-evaluation` : mélange fermé/ouvert, agrégation, liste `needsReview`.

Même pattern d'injection (`llmFn`/`fetch`) que les tests Phase 1, donc exécution
sans Ollama ni base de données.

## Hors périmètre (tranches suivantes)

1. Modèles Prisma (`EvaluationQuestion` + variantes/mots-clés) + migration.
2. Formulaire de saisie du corrigé dans l'UI.
3. Extraction des réponses manuscrites **par question** (vision locale) —
   partie la plus risquée, honnêteté requise sur les limites du manuscrit.
4. UI de validation par question (réutilise l'esprit de l'écran Injection).
