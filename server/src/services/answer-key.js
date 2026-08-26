// Persistance du CORRIGÉ (answer key) d'une évaluation : les questions + leurs
// réponses attendues, saisies par le prof. Stocke accepted/keywords en JSON
// (SQLite n'a pas de type tableau). Le format désérialisé est EXACTEMENT celui
// attendu par grade-evaluation.js (id, type, points, accepted/tolerance |
// modelAnswer/keywords).
import { prisma } from "../prisma.js";

function parseJsonArray(s) {
  try {
    const a = JSON.parse(s);
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

// Ligne Prisma -> objet question (consommable par grade-evaluation).
export function deserializeQuestion(row) {
  const q = {
    id: row.id,
    type: row.type === "open" ? "open" : "closed",
    prompt: row.prompt || "",
    points: row.points,
    ordre: row.ordre,
    sectionId: row.sectionId ?? null,
  };
  if (q.type === "open") {
    q.modelAnswer = row.modelAnswer ?? null;
    q.keywords = parseJsonArray(row.keywords);
  } else {
    q.accepted = parseJsonArray(row.accepted);
    q.tolerance = row.tolerance ?? 0.85;
  }
  return q;
}

// Objet question (UI) -> data Prisma. Nettoie les champs hors-type.
export function serializeQuestion(q, i = 0) {
  const type = q.type === "open" ? "open" : "closed";
  return {
    sectionId: q.sectionId ?? null,
    ordre: q.ordre ?? i,
    type,
    prompt: q.prompt ?? "",
    points: Number(q.points) || 0,
    accepted: JSON.stringify(type === "closed" ? q.accepted || [] : []),
    tolerance: type === "closed" ? q.tolerance ?? 0.85 : 0.85,
    modelAnswer: type === "open" ? q.modelAnswer ?? null : null,
    keywords: JSON.stringify(type === "open" ? q.keywords || [] : []),
  };
}

// Remplace intégralement le corrigé d'une évaluation (transaction).
export async function saveAnswerKey(evaluationId, questions = []) {
  const rows = questions.map((q, i) => ({ evaluationId, ...serializeQuestion(q, i) }));
  await prisma.$transaction([
    prisma.evaluationQuestion.deleteMany({ where: { evaluationId } }),
    ...rows.map((data) => prisma.evaluationQuestion.create({ data })),
  ]);
  return loadAnswerKey(evaluationId);
}

// Charge le corrigé (questions désérialisées, triées par ordre).
export async function loadAnswerKey(evaluationId) {
  const rows = await prisma.evaluationQuestion.findMany({
    where: { evaluationId },
    orderBy: { ordre: "asc" },
  });
  return rows.map(deserializeQuestion);
}
