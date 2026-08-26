import { describe, it, expect } from "vitest";
import { gradeClosed } from "../src/services/grade-closed.js";

const q = (over = {}) => ({ type: "closed", points: 2, accepted: ["het huis", "huis"], tolerance: 0.85, ...over });

describe("gradeClosed", () => {
  it("match exact (insensible casse/accents) → plein points", () => {
    expect(gradeClosed("Het Huis", q())).toMatchObject({ points: 2, method: "exact", confidence: 1 });
  });
  it("tolère une petite faute de frappe (fuzzy)", () => {
    const r = gradeClosed("het huus", q()); // 1 lettre / 8 ≈ 0.875 ≥ 0.85
    expect(r.method).toBe("fuzzy");
    expect(r.points).toBe(2);
  });
  it("rejette une réponse trop éloignée", () => {
    expect(gradeClosed("kat", q())).toMatchObject({ points: 0, method: "none" });
  });
  it("réponse vide → 0", () => {
    expect(gradeClosed("", q())).toMatchObject({ points: 0, method: "none" });
  });
  it("accepte plusieurs variantes", () => {
    expect(gradeClosed("huis", q()).points).toBe(2);
  });
});
