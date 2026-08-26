import { describe, it, expect } from "vitest";
import { processCopies, summarize, rowConfidence } from "../src/services/injection.js";

const roster = [
  { id: 1, prenom: "Jeroen", nom: "Van der Berg" },
  { id: 2, prenom: "Léa", nom: "Devos" },
  { id: 3, prenom: "Noah", nom: "Maes" },
];

// Fausse vision : renvoie une extraction selon le contenu (clé = imageBase64).
function fakeVision(map) {
  return async (b64) => map[b64];
}

describe("processCopies", () => {
  it("rapproche, lit les notes et marque les statuts", async () => {
    const vision = fakeVision({
      c1: { rawName: "Van der Berg, Jeroen", total: 16, bareme: 20, sections: [], confidence: 0.9 },
      c2: { rawName: "Lea Devos", total: 15, bareme: 20, sections: [], confidence: 0.8 },
      c3: { rawName: "Tom Onbekend", total: 12, bareme: 20, sections: [], confidence: 0.7 },
    });
    const copies = [
      { filename: "c1.jpg", imageBase64: "c1" },
      { filename: "c2.jpg", imageBase64: "c2" },
      { filename: "c3.jpg", imageBase64: "c3" },
    ];
    const rows = await processCopies(copies, roster, { visionFn: vision });

    expect(rows[0].status).toBe("matched");
    expect(rows[0].studentId).toBe(1);
    expect(rows[0].note).toBe(16);

    expect(rows[1].status).toBe("matched");
    expect(rows[1].studentId).toBe(2);

    expect(rows[2].status).toBe("unmatched");
    expect(rows[2].studentId).toBeNull();
    expect(rows[2].candidates.length).toBeGreaterThan(0);
  });

  it("signale un nom illisible", async () => {
    const vision = fakeVision({ x: { rawName: null, total: 10, bareme: 20, sections: [], confidence: 0.3 } });
    const rows = await processCopies([{ filename: "x.jpg", imageBase64: "x" }], roster, { visionFn: vision });
    expect(rows[0].status).toBe("unmatched");
    expect(rows[0].notes.join(" ")).toMatch(/illisible/i);
  });

  it("capture les erreurs de lecture sans tout interrompre", async () => {
    const vision = async () => { throw new Error("Ollama injoignable"); };
    const rows = await processCopies([{ filename: "k.jpg", imageBase64: "k" }], roster, { visionFn: vision });
    expect(rows[0].status).toBe("error");
    expect(rows[0].notes.join(" ")).toMatch(/échouée/i);
  });

  it("exige visionFn", async () => {
    await expect(processCopies([], roster, {})).rejects.toThrow(/visionFn/);
  });
});

describe("summarize / rowConfidence", () => {
  it("compte par statut", () => {
    const rows = [
      { status: "matched" }, { status: "matched" },
      { status: "unmatched" }, { status: "error" },
    ];
    expect(summarize(rows)).toEqual({ total: 4, matched: 2, ambiguous: 0, unmatched: 1, errors: 1 });
  });

  it("confiance = lecture × rapprochement, 0 si non rapproché", () => {
    expect(rowConfidence({ status: "matched", visionConfidence: 0.9, matchScore: 1 })).toBe(0.9);
    expect(rowConfidence({ status: "unmatched", visionConfidence: 0.9, matchScore: 0.5 })).toBe(0);
  });
});
