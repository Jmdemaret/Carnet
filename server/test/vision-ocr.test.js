import { describe, it, expect } from "vitest";
import {
  parseVisionJson,
  normalizeExtraction,
  buildVisionPrompt,
  extractFromImage,
} from "../src/services/vision-ocr.js";

describe("parseVisionJson", () => {
  it("parse un JSON propre", () => {
    const r = parseVisionJson('{"naam":"Jeroen Van der Berg","totaal":16,"barema":20,"secties":[],"leesbaarheid":0.9}');
    expect(r.rawName).toBe("Jeroen Van der Berg");
    expect(r.total).toBe(16);
    expect(r.bareme).toBe(20);
    expect(r.confidence).toBe(0.9);
  });

  it("tolère un bloc ```json``` et du texte autour", () => {
    const r = parseVisionJson('Voici la lecture :\n```json\n{"naam":"Léa","totaal":15}\n```\nFin.');
    expect(r.rawName).toBe("Léa");
    expect(r.total).toBe(15);
  });

  it("gère la virgule décimale et les sections", () => {
    const r = parseVisionJson('{"naam":"X","totaal":"7,5","secties":[{"titel":"Woordenschat","punten":"3,5","max":5}]}');
    expect(r.total).toBe(7.5);
    expect(r.sections[0]).toEqual({ titre: "Woordenschat", points: 3.5, max: 5 });
  });

  it("met des valeurs par défaut quand des champs manquent", () => {
    const r = parseVisionJson("{}");
    expect(r.rawName).toBeNull();
    expect(r.total).toBeNull();
    expect(r.confidence).toBe(0.5);
    expect(r.sections).toEqual([]);
  });

  it("lève sur JSON irrécupérable", () => {
    expect(() => parseVisionJson("pas de json ici")).toThrow();
  });
});

describe("normalizeExtraction", () => {
  it("borne la confiance dans [0,1]", () => {
    expect(normalizeExtraction({ leesbaarheid: 5 }).confidence).toBe(1);
    expect(normalizeExtraction({ leesbaarheid: -3 }).confidence).toBe(0);
  });
});

describe("buildVisionPrompt", () => {
  it("intègre les sections fournies", () => {
    const p = buildVisionPrompt([{ titre: "Luisteren", pointsMax: 10 }]);
    expect(p).toContain("Luisteren");
    expect(p).toContain("/10");
  });
});

describe("extractFromImage", () => {
  it("appelle Ollama (fetch injecté) et renvoie l'extraction", async () => {
    const fakeFetch = async () => ({
      ok: true,
      json: async () => ({ message: { content: '{"naam":"Noah Maes","totaal":12,"barema":20}' } }),
    });
    const r = await extractFromImage("BASE64", { fetch: fakeFetch });
    expect(r.rawName).toBe("Noah Maes");
    expect(r.total).toBe(12);
  });

  it("message d'erreur clair si Ollama injoignable", async () => {
    const failFetch = async () => { throw new Error("ECONNREFUSED"); };
    await expect(extractFromImage("BASE64", { fetch: failFetch, baseUrl: "http://127.0.0.1:11434" }))
      .rejects.toThrow(/Ollama injoignable/);
  });
});
