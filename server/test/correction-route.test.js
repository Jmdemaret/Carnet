import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

// Vision SIMULÉE : extractFromImage renvoie le nom = base64 (écho) ;
// extractAnswers renvoie "huis" pour chaque question. Aucune dépendance Ollama.
vi.mock("../src/services/vision-ocr.js", () => ({
  extractFromImage: async (b64) => ({ rawName: String(b64), total: null, bareme: null, sections: [], confidence: 0.9 }),
}));
vi.mock("../src/services/answer-extract.js", async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    extractAnswers: async (_b64, questions) => ({
      answers: questions.map((q) => ({ questionId: q.id, text: "huis", confidence: 0.8 })),
      confidence: 0.8,
    }),
  };
});

import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";
import { saveAnswerKey } from "../src/services/answer-key.js";

let app, token, evalId, evalNoKeyId, student;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "camille.lambert@carnet.be", password: "carnet2026" } });
  token = res.json().token;

  const evals = await prisma.evaluation.findMany({ take: 2, orderBy: { id: "asc" } });
  evalId = evals[0].id;
  evalNoKeyId = evals[1].id;
  student = await prisma.student.findFirst({ where: { klassId: evals[0].klassId } });

  // Corrigé : 2 questions fermées (pas de LLM nécessaire).
  await saveAnswerKey(evalId, [
    { type: "closed", prompt: "Q1", points: 2, accepted: ["huis"], tolerance: 0.85 },
    { type: "closed", prompt: "Q2", points: 3, accepted: ["huis"], tolerance: 0.85 },
  ]);
});
afterAll(async () => {
  await prisma.evaluationQuestion.deleteMany({ where: { evaluationId: evalId } });
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("POST /api/evaluations/:id/correction/scan", () => {
  it("401 sans token", async () => {
    const res = await app.inject({ method: "POST", url: `/api/evaluations/${evalId}/correction/scan`, payload: { copies: [{ filename: "a", imageBase64: "x" }] } });
    expect(res.statusCode).toBe(401);
  });

  it("400 sans copies", async () => {
    const res = await app.inject({ method: "POST", url: `/api/evaluations/${evalId}/correction/scan`, headers: auth(), payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it("400 si l'évaluation n'a pas de corrigé", async () => {
    const res = await app.inject({ method: "POST", url: `/api/evaluations/${evalNoKeyId}/correction/scan`, headers: auth(), payload: { copies: [{ filename: "a", imageBase64: "x" }] } });
    expect(res.statusCode).toBe(400);
  });

  it("corrige une copie : rapproche l'élève + cote proposée par question", async () => {
    const copies = [
      { filename: "ok.jpg", imageBase64: `${student.prenom} ${student.nom}` },
      { filename: "x.jpg", imageBase64: "Zzz Onbekend" },
    ];
    const res = await app.inject({ method: "POST", url: `/api/evaluations/${evalId}/correction/scan`, headers: auth(), payload: { copies } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.max).toBe(5);
    expect(body.summary.total).toBe(2);

    const okRow = body.rows.find((r) => r.filename === "ok.jpg");
    expect(okRow.status).toBe("matched");
    expect(okRow.studentId).toBe(student.id);
    expect(okRow.total).toBe(5); // "huis" = exact sur les 2 questions (2+3)
    expect(okRow.questions).toHaveLength(2);
    expect(okRow.questions[0]).toMatchObject({ method: "exact", text: "huis" });

    const xRow = body.rows.find((r) => r.filename === "x.jpg");
    expect(xRow.status).toBe("unmatched");
    expect(xRow.studentId).toBeNull();
  });
});
