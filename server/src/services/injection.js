// Orchestration de l'injection « scan » : copies manuscrites -> propositions
// à valider. RIEN n'est persisté ici (humain dans la boucle) — la validation
// finale réutilisera les endpoints d'évaluation/cotes existants.
//
// La fonction de vision est INJECTÉE (`visionFn`), ce qui rend l'orchestration
// testable sans Ollama.

import { matchStudent } from "./name-match.js";

// copies : [{ filename, imageBase64 }]
// roster : [{ id, prenom, nom }]
// opts   : { visionFn: async (imageBase64) => extraction, matchThreshold }
// Renvoie une liste de lignes-propositions (une par copie).
export async function processCopies(copies, roster, opts = {}) {
  const { visionFn, matchThreshold = 0.6 } = opts;
  if (typeof visionFn !== "function") throw new Error("visionFn requis");

  const rows = [];
  for (const copy of copies) {
    const base = {
      filename: copy.filename ?? null,
      rawName: null,
      studentId: null,
      matchScore: 0,
      candidates: [],
      note: null,
      bareme: null,
      sections: [],
      visionConfidence: 0,
      status: "unmatched",
      notes: [],
    };

    let extraction;
    try {
      extraction = await visionFn(copy.imageBase64);
    } catch (e) {
      rows.push({ ...base, status: "error", notes: [`Lecture échouée : ${e.message}`] });
      continue;
    }

    base.rawName = extraction.rawName;
    base.note = extraction.total;
    base.bareme = extraction.bareme;
    base.sections = extraction.sections || [];
    base.visionConfidence = extraction.confidence ?? 0;

    const noScore =
      extraction.total == null && base.sections.every((s) => s.points == null);
    if (noScore) base.notes.push("Aucune note lue.");

    if (!extraction.rawName) {
      base.notes.push("Nom illisible.");
      rows.push({ ...base, status: "unmatched" });
      continue;
    }

    const m = matchStudent(extraction.rawName, roster, { threshold: matchThreshold });
    base.studentId = m.studentId;
    base.matchScore = m.score;
    base.candidates = m.candidates;
    base.status = m.status;
    if (m.status === "ambiguous") base.notes.push("Plusieurs élèves proches — à choisir.");
    else if (m.status === "unmatched") base.notes.push("Élève non rapproché — à corriger.");

    rows.push(base);
  }
  return rows;
}

// Confiance globale d'une ligne (pour trier la file de validation) :
// produit lecture × rapprochement. Une ligne non rapprochée vaut 0.
export function rowConfidence(row) {
  const v = row.visionConfidence ?? 0;
  const m = row.status === "matched" ? row.matchScore ?? 0 : 0;
  return Math.round(v * m * 100) / 100;
}

// Compteurs pour l'écran de validation (étape 4 du module Injection).
export function summarize(rows) {
  const by = (st) => rows.filter((r) => r.status === st).length;
  return {
    total: rows.length,
    matched: by("matched"),
    ambiguous: by("ambiguous"),
    unmatched: by("unmatched"),
    errors: by("error"),
  };
}
