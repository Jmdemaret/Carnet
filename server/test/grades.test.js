import { describe, it, expect } from "vitest";
import { round1, subjectAverages, studentAverage } from "../src/services/grades.js";

const subject = { pondForm: 30, pondCert: 70 };

describe("round1", () => {
  it("arrondit à une décimale", () => {
    expect(round1(7.26)).toBe(7.3);
    expect(round1(5)).toBe(5);
  });
});

describe("subjectAverages", () => {
  it("calcule form, cert et pondérée en ramenant /10", () => {
    const grades = [
      { type: "form", note: 8, bareme: 10 },
      { type: "form", note: 6, bareme: 10 },
      { type: "cert", note: 14, bareme: 20 }, // = 7/10
    ];
    const r = subjectAverages(grades, subject);
    expect(r.form).toBe(7); // (8+6)/2
    expect(r.cert).toBe(7); // 14/20*10
    expect(r.pondere).toBe(7); // (7*30 + 7*70)/100
  });

  it("renvoie null quand aucune note (pas 0)", () => {
    const r = subjectAverages([], subject);
    expect(r.form).toBeNull();
    expect(r.cert).toBeNull();
    expect(r.pondere).toBeNull();
  });

  it("ignore les notes nulles et gère un seul type présent", () => {
    const grades = [
      { type: "form", note: 9, bareme: 10 },
      { type: "form", note: null, bareme: 10 },
    ];
    const r = subjectAverages(grades, subject);
    expect(r.form).toBe(9);
    expect(r.cert).toBeNull();
    expect(r.pondere).toBe(9); // un seul type → pondérée = ce type
  });
});

describe("studentAverage", () => {
  it("moyenne des pondérées non nulles", () => {
    expect(studentAverage([7, 8, null, 6])).toBe(7); // (7+8+6)/3
  });
  it("null si aucune pondérée", () => {
    expect(studentAverage([null, null])).toBeNull();
  });
});
