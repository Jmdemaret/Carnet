// Correction DÉTERMINISTE d'une réponse fermée (vocabulaire, conjugaison,
// texte à trous, traduction courte…). Aucun LLM : normalisation + exact + flou
// sur les variantes acceptées. Fiable et reproductible.
import { normalize } from "./answer-normalize.js";
import { levenshtein } from "./name-match.js";

const round2 = (x) => Math.round(x * 100) / 100;

// Similarité [0,1] basée sur la distance de Levenshtein.
function ratio(a, b) {
  const maxLen = Math.max(a.length, b.length);
  if (!maxLen) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

// gradeClosed(studentAnswer, question) → { points, max, method, confidence }.
// method ∈ "exact" | "fuzzy" | "none".
export function gradeClosed(studentAnswer, question = {}) {
  const max = Number(question.points) || 0;
  const tolerance = question.tolerance ?? 0.85;
  const ans = normalize(studentAnswer);
  const accepted = (question.accepted || []).map((a) => normalize(a)).filter(Boolean);

  if (!ans) return { points: 0, max, method: "none", confidence: 1 };
  if (accepted.includes(ans)) return { points: max, max, method: "exact", confidence: 1 };

  let best = 0;
  for (const a of accepted) best = Math.max(best, ratio(ans, a));
  if (best >= tolerance) return { points: max, max, method: "fuzzy", confidence: round2(best) };

  return { points: 0, max, method: "none", confidence: 1 };
}
