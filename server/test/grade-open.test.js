import { describe, it, expect } from "vitest";
import { gradeOpen, parseScoreJson } from "../src/services/grade-open.js";

const q = (over = {}) => ({
  type: "open", points: 4, prompt: "Beschrijf je weekend.",
  modelAnswer: "Ik ging naar zee.", keywords: ["zee", "weekend"], ...over,
});

describe("parseScoreJson", () => {
  it("parse et clampe les points dans [0, max]", () => {
    expect(parseScoreJson('{"points": 9, "confidence": 0.8, "justification":"ok"}', 4))
      .toMatchObject({ points: 4, confidence: 0.8 });
  });
  it("tolère un bloc ```json", () => {
    expect(parseScoreJson('```json\n{"points":2,"confidence":0.5}\n```', 4).points).toBe(2);
  });
});

describe("gradeOpen", () => {
  it("utilise le LLM injecté", async () => {
    const llmFn = async () => '{"points": 3, "confidence": 0.7, "justification": "Bien"}';
    const r = await gradeOpen("Ik ging naar zee in het weekend.", q(), { llmFn });
    expect(r).toMatchObject({ points: 3, method: "llm", needsReview: true });
  });
  it("repli mots-clés quand le LLM échoue", async () => {
    const llmFn = async () => { throw new Error("boom"); };
    const r = await gradeOpen("Ik ging naar de zee.", q(), { llmFn }); // 'zee' oui, 'weekend' non → 1/2
    expect(r.method).toBe("keywords");
    expect(r.points).toBe(2);
    expect(r.needsReview).toBe(true);
  });
  it("llmFn=null → repli direct sans réseau", async () => {
    const r = await gradeOpen("zee weekend", q(), { llmFn: null }); // 2/2 → 4
    expect(r).toMatchObject({ method: "keywords", points: 4 });
  });
  it("réponse vide → 0 + à revoir", async () => {
    expect(await gradeOpen("", q(), { llmFn: null })).toMatchObject({ points: 0, method: "none", needsReview: true });
  });
});
