// Orchestrateur de correction Phase 2 : route chaque question vers le bon
// correcteur (fermé déterministe / ouvert assisté), agrège le résultat.
// PUR — le LLM est injecté via opts (testable sans Ollama).
import { gradeClosed } from "./grade-closed.js";
import { gradeOpen } from "./grade-open.js";

const round2 = (x) => Math.round(x * 100) / 100;

// gradeEvaluation(answerKey, studentAnswers, opts) →
//   { questions:[…], total, max, needsReview:[ids], confidence }.
// answerKey : liste de questions ; studentAnswers : map questionId -> texte.
export async function gradeEvaluation(answerKey = [], studentAnswers = {}, opts = {}) {
  const questions = [];
  for (const q of answerKey) {
    const ans = studentAnswers ? studentAnswers[q.id] : undefined;
    const r = q.type === "open" ? await gradeOpen(ans, q, opts) : gradeClosed(ans, q);
    // À revoir : ouvertes (toujours) + correspondances floues (incertaines).
    const needsReview = r.needsReview === true || q.type === "open" || r.method === "fuzzy";
    questions.push({
      questionId: q.id,
      type: q.type,
      points: r.points,
      max: r.max,
      method: r.method,
      confidence: r.confidence,
      justification: r.justification ?? null,
      needsReview,
    });
  }
  const total = round2(questions.reduce((s, q) => s + (q.points || 0), 0));
  const max = round2(questions.reduce((s, q) => s + (q.max || 0), 0));
  const needsReview = questions.filter((q) => q.needsReview).map((q) => q.questionId);
  const confidence = questions.length
    ? round2(questions.reduce((s, q) => s + (q.confidence ?? 0), 0) / questions.length)
    : 1;
  return { questions, total, max, needsReview, confidence };
}
