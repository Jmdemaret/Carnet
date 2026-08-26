import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { serializeQuestion, deserializeQuestion, saveAnswerKey, loadAnswerKey } from "../src/services/answer-key.js";
import { prisma } from "../src/prisma.js";

describe("serializeQuestion / deserializeQuestion (pur)", () => {
  it("round-trip d'une question fermée", () => {
    const row = { id: 1, ...serializeQuestion({ type: "closed", prompt: "Vertaal", points: 2, accepted: ["huis", "het huis"], tolerance: 0.9 }) };
    const q = deserializeQuestion(row);
    expect(q).toMatchObject({ id: 1, type: "closed", points: 2, tolerance: 0.9 });
    expect(q.accepted).toEqual(["huis", "het huis"]);
  });
  it("round-trip d'une question ouverte", () => {
    const row = { id: 2, ...serializeQuestion({ type: "open", prompt: "Beschrijf", points: 4, modelAnswer: "Ik ging naar zee", keywords: ["zee"] }) };
    const q = deserializeQuestion(row);
    expect(q).toMatchObject({ id: 2, type: "open", points: 4, modelAnswer: "Ik ging naar zee" });
    expect(q.keywords).toEqual(["zee"]);
  });
  it("nettoie les champs hors-type", () => {
    const closed = serializeQuestion({ type: "closed", points: 1, accepted: ["x"], keywords: ["ne-pas-garder"] });
    expect(closed.keywords).toBe("[]");
    expect(closed.modelAnswer).toBeNull();
  });
});

describe("saveAnswerKey / loadAnswerKey (intégration test.db)", () => {
  let evalId;
  beforeAll(async () => {
    const ev = await prisma.evaluation.findFirst();
    evalId = ev.id;
  });
  afterAll(async () => {
    await prisma.evaluationQuestion.deleteMany({ where: { evaluationId: evalId } });
  });

  it("persiste puis recharge le corrigé, trié par ordre", async () => {
    const saved = await saveAnswerKey(evalId, [
      { type: "closed", prompt: "Q1", points: 2, accepted: ["huis"], tolerance: 0.85, ordre: 0 },
      { type: "open", prompt: "Q2", points: 4, keywords: ["zee", "weekend"], ordre: 1 },
    ]);
    expect(saved).toHaveLength(2);
    const loaded = await loadAnswerKey(evalId);
    expect(loaded.map((q) => q.type)).toEqual(["closed", "open"]);
    expect(loaded[0].accepted).toEqual(["huis"]);
    expect(loaded[1].keywords).toEqual(["zee", "weekend"]);
  });

  it("remplace le corrigé existant", async () => {
    await saveAnswerKey(evalId, [{ type: "closed", prompt: "seule", points: 1, accepted: ["a"] }]);
    expect(await loadAnswerKey(evalId)).toHaveLength(1);
  });
});
