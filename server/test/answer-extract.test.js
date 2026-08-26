import { describe, it, expect } from "vitest";
import {
  buildAnswerPrompt, normalizeAnswers, parseAnswersJson, extractAnswers, answersToMap,
} from "../src/services/answer-extract.js";
import { gradeEvaluation } from "../src/services/grade-evaluation.js";

const questions = [
  { id: "q1", prompt: "Vertaal: het huis" },
  { id: "q2", prompt: "Beschrijf je weekend." },
];

describe("buildAnswerPrompt", () => {
  it("numérote et inclut les id de question", () => {
    const p = buildAnswerPrompt(questions);
    expect(p).toContain("id=q1");
    expect(p).toContain("Beschrijf je weekend.");
  });
});

describe("normalizeAnswers", () => {
  it("aligne sur les questions et met null si absente", () => {
    const r = normalizeAnswers({ antwoorden: [{ id: "q1", tekst: "the house", zekerheid: 0.9 }] }, questions);
    expect(r.answers).toHaveLength(2);
    expect(r.answers[0]).toMatchObject({ questionId: "q1", text: "the house" });
    expect(r.answers[1]).toMatchObject({ questionId: "q2", text: null, confidence: 0 });
  });
  it("traite vide/espaces comme null", () => {
    const r = normalizeAnswers({ antwoorden: [{ id: "q1", tekst: "   ", zekerheid: 0.5 }] }, questions);
    expect(r.answers[0].text).toBeNull();
  });
  it("clampe la confiance", () => {
    const r = normalizeAnswers({ antwoorden: [{ id: "q1", tekst: "x", zekerheid: 5 }] }, questions);
    expect(r.answers[0].confidence).toBe(1);
  });
});

describe("parseAnswersJson", () => {
  it("tolère un bloc ```json", () => {
    const r = parseAnswersJson('```json\n{"antwoorden":[{"id":"q1","tekst":"huis","zekerheid":0.8}]}\n```', questions);
    expect(r.answers[0].text).toBe("huis");
  });
  it("lève une erreur sur JSON invalide", () => {
    expect(() => parseAnswersJson("pas du json", questions)).toThrow();
  });
});

describe("extractAnswers", () => {
  it("appelle Ollama (fetch injecté) et renvoie les réponses", async () => {
    const fetchFn = async (url, init) => {
      const body = JSON.parse(init.body);
      expect(body.messages[0].images).toHaveLength(1); // image transmise
      return { ok: true, json: async () => ({ message: { content:
        '{"antwoorden":[{"id":"q1","tekst":"huis","zekerheid":0.7},{"id":"q2","tekst":null,"zekerheid":0.2}]}' } }) };
    };
    const r = await extractAnswers("data:image/png;base64,AAAA", questions, { fetch: fetchFn });
    expect(r.answers[0]).toMatchObject({ questionId: "q1", text: "huis" });
    expect(r.answers[1].text).toBeNull();
  });
  it("erreur réseau → message clair", async () => {
    const fetchFn = async () => { throw new Error("ECONNREFUSED"); };
    await expect(extractAnswers("AAAA", questions, { fetch: fetchFn })).rejects.toThrow(/Ollama injoignable/);
  });
});

describe("answersToMap", () => {
  it("produit une map questionId -> texte", () => {
    const map = answersToMap({ answers: [{ questionId: "q1", text: "huis" }, { questionId: "q2", text: null }] });
    expect(map).toEqual({ q1: "huis", q2: "" });
  });
});

describe("seam extraction → correction", () => {
  it("se branche sur gradeEvaluation (LLM désactivé)", async () => {
    const answerKey = [
      { id: "q1", type: "closed", points: 2, accepted: ["huis"], tolerance: 0.85 },
      { id: "q2", type: "open", points: 4, keywords: ["zee"] },
    ];
    const extracted = normalizeAnswers(
      { antwoorden: [
        { id: "q1", tekst: "huis", zekerheid: 0.9 },
        { id: "q2", tekst: "ik ging naar zee", zekerheid: 0.6 },
      ] },
      answerKey
    );
    const graded = await gradeEvaluation(answerKey, answersToMap(extracted), { llmFn: null });
    expect(graded.total).toBe(6); // q1 exact=2 ; q2 mots-clés 'zee' 1/1 → 4
    expect(graded.needsReview).toContain("q2");
  });
});
