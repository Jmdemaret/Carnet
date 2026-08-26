import { describe, it, expect } from "vitest";
import { normalize } from "../src/services/answer-normalize.js";

describe("normalize", () => {
  it("met en minuscules et retire les accents (NFD)", () => {
    expect(normalize("Eén twééd")).toBe("een tweed");
  });
  it("compacte les espaces", () => {
    expect(normalize("  het   antwoord ")).toBe("het antwoord");
  });
  it("retire la ponctuation par défaut", () => {
    expect(normalize("ja, natuurlijk!")).toBe("ja natuurlijk");
  });
  it("garde une ponctuation légère avec keepPunct", () => {
    expect(normalize("ja, natuurlijk!", { keepPunct: true })).toBe("ja, natuurlijk!");
  });
  it("gère null / undefined", () => {
    expect(normalize(null)).toBe("");
    expect(normalize(undefined)).toBe("");
  });
});
