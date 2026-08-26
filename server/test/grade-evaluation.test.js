import { describe, it, expect } from "vitest";
import { gradeEvaluation } from "../src/services/grade-evaluation.js";

const answerKey = [
  { id: "q1", type: "closed", points: 2, accepted: ["huis"], tolerance: 0.85 },
  { id: "q2", type: "closed", points: 2, accepted: ["kat"], tolerance: 0.85 },
  { id: "q3", type: "open", points: 4, keywords: ["zee", "weekend"] },
];

describe("gradeEvaluation", () => {
  it("agrège fermées + ouvertes (LLM désactivé)", async () => {
    const answers = { q1: "huis", q2: "hond", q3: "zee weekend" };
    const res = await gradeEvaluation(answerKey, answers, { llmFn: null });
    expect(res.max).toBe(8);
    expect(res.total).toBe(6); // q1=2, q2=0, q3=4 (2/2 mots-clés)
    expect(res.needsReview).toContain("q3"); // ouverte → toujours à revoir
    expect(res.needsReview).not.toContain("q2"); // faux mais confiant
  });

  it("utilise le LLM injecté pour les questions ouvertes", async () => {
    const llmFn = async () => '{"points": 3, "confidence": 0.6}';
    const res = await gradeEvaluation(answerKey, { q1: "huis", q3: "iets" }, { llmFn });
    expect(res.questions.find((q) => q.questionId === "q3")).toMatchObject({ method: "llm", points: 3 });
  });

  it("flag une correspondance floue en à-revoir", async () => {
    const res = await gradeEvaluation(
      [{ id: "q1", type: "closed", points: 2, accepted: ["huis"], tolerance: 0.7 }],
      { q1: "huus" }, { llmFn: null }
    );
    expect(res.questions[0].method).toBe("fuzzy");
    expect(res.needsReview).toContain("q1");
  });
});
