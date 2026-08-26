# Injection « scan » — lecture des copies manuscrites (vision locale)

Module backend qui lit des **copies d'évaluation manuscrites** avec un modèle de
vision **100 % local** (Ollama), rapproche chaque copie d'un élève de la classe,
et renvoie une **proposition de cotes à valider**. Aucune donnée ne quitte la
machine (RGPD), aucun coût de jetons.

> Étape 3 (« traitement ») + amorce de l'étape 4 (« validation ») du module
> **Injection** décrit dans le README. La Phase 2 (correction des réponses
> ouvertes) reste hors périmètre.

## Prérequis : Ollama + un modèle de vision

1. Installer **Ollama** : <https://ollama.com> (Windows/Mac/Linux).
2. Tirer un modèle de vision, p. ex. :
   ```bash
   ollama pull llama3.2-vision      # défaut
   # ou, souvent meilleur sur le manuscrit :
   ollama pull qwen2.5vl
   ```
3. Laisser Ollama tourner (`ollama serve`, démarre tout seul après l'install).

Variables d'environnement (optionnelles, voir `.env.example`) :

| Variable              | Défaut                   | Rôle                          |
|-----------------------|--------------------------|-------------------------------|
| `OLLAMA_BASE_URL`     | `http://127.0.0.1:11434` | URL du serveur Ollama local   |
| `OLLAMA_VISION_MODEL` | `llama3.2-vision`        | modèle de vision à utiliser   |

## API

### `POST /api/classes/:id/injection/scan`
Rôles : `direction` | `titulaire` | `enseignant`.

Corps :
```json
{
  "copies": [{ "filename": "copie01.jpg", "imageBase64": "..." }],
  "sections": [{ "titre": "Woordenschat", "pointsMax": 10 }],
  "matchThreshold": 0.6,
  "model": "qwen2.5vl",
  "baseUrl": "http://127.0.0.1:11434"
}
```
`sections`, `matchThreshold`, `model`, `baseUrl` sont optionnels.

Réponse :
```json
{
  "klassId": 1,
  "summary": { "total": 18, "matched": 15, "ambiguous": 1, "unmatched": 1, "errors": 1 },
  "rows": [
    {
      "filename": "copie01.jpg",
      "rawName": "Jeroen Van der Berg",
      "studentId": 12,
      "matchScore": 1.0,
      "candidates": [{ "id": 12, "name": "Jeroen Van der Berg", "score": 1.0 }],
      "note": 16, "bareme": 20, "sections": [],
      "visionConfidence": 0.9,
      "status": "matched",
      "notes": []
    }
  ]
}
```

`status` ∈ `matched` | `ambiguous` | `unmatched` | `error`. **Rien n'est
persisté** : la réponse est une proposition que le prof relit.

## Flux complet (humain dans la boucle)

1. **Traitement** — `POST …/injection/scan` lit les copies et propose les cotes.
2. **Validation** — le prof corrige les lignes `ambiguous` / `unmatched` (choix
   parmi `candidates`) et ajuste les notes douteuses.
3. **Enregistrement** — réutilise l'existant :
   - `POST /api/classes/:id/evaluations` pour créer l'évaluation (+ sections) ;
   - `PUT /api/evaluations/:id/grades` pour écrire les cotes validées.

## Limites (honnêteté)

- La lecture du **manuscrit** est intrinsèquement faillible : on traite les
  cotes comme des **propositions à relire**, jamais comme définitives.
- La précision dépend du **modèle** et de la **qualité du scan** (cadrage,
  contraste, écriture). `qwen2.5vl` est souvent meilleur que `llama3.2-vision`.
- Un bon modèle de vision local demande une machine correcte (idéalement un
  **GPU**) ; sur CPU, la lecture d'un lot peut être lente (traitement par lot,
  à lancer hors temps de classe).
- Les copies sont lues **séquentiellement** ; une copie illisible n'interrompt
  pas le lot (ligne en `status: "error"`).
