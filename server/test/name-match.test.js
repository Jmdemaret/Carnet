import { describe, it, expect } from "vitest";
import { nameSimilarity, matchStudent, normTokens, levenshtein } from "../src/services/name-match.js";

const roster = [
  { id: 1, prenom: "Jeroen", nom: "Van der Berg" },
  { id: 2, prenom: "Léa", nom: "Devos" },
  { id: 3, prenom: "Noah", nom: "Maes" },
];

describe("normTokens", () => {
  it("normalise accents, casse et séparateurs", () => {
    expect(normTokens("Léa  Devos")).toEqual(["lea", "devos"]);
    expect(normTokens("Van der Berg, Jeroen")).toEqual(["van", "der", "berg", "jeroen"]);
  });
});

describe("levenshtein", () => {
  it("distance d'édition", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("abc", "abc")).toBe(0);
  });
});

describe("nameSimilarity", () => {
  it("ordre nom/prénom indifférent", () => {
    expect(nameSimilarity("Jeroen Van der Berg", roster[0])).toBe(1);
    expect(nameSimilarity("Van der Berg Jeroen", roster[0])).toBe(1);
  });
  it("tolère accents perdus et petites fautes", () => {
    expect(nameSimilarity("Lea Devos", roster[1])).toBe(1);
    expect(nameSimilarity("Jeroan Vander Berg", roster[0])).toBeGreaterThan(0.7);
  });
  it("faible pour un élève différent", () => {
    expect(nameSimilarity("Noah Maes", roster[1])).toBeLessThan(0.5);
  });
});

describe("matchStudent", () => {
  it("rapproche le bon élève (nom inversé + accent perdu)", () => {
    const m = matchStudent("Devos, Lea", roster);
    expect(m.status).toBe("matched");
    expect(m.studentId).toBe(2);
    expect(m.score).toBeGreaterThan(0.9);
  });

  it("non rapproché sous le seuil", () => {
    const m = matchStudent("Tom Onbekend", roster, { threshold: 0.6 });
    expect(m.status).toBe("unmatched");
    expect(m.studentId).toBeNull();
    expect(m.candidates.length).toBeGreaterThan(0);
  });

  it("ambiguïté entre deux noms très proches", () => {
    const r2 = [
      { id: 10, prenom: "Jan", nom: "Janssen" },
      { id: 11, prenom: "Jan", nom: "Janssens" },
    ];
    const m = matchStudent("Jan Janssen", r2);
    expect(m.status).toBe("ambiguous");
    expect(m.studentId).toBeNull();
  });
});
