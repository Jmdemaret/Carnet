import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { periodPercent } from "../src/services/grades.js";

describe("periodPercent — résultat en pourcentage (points / pondérations)", () => {
  it("une évaluation : note ramenée à sa pondération", () => {
    expect(periodPercent([{ note: 18, bareme: 20, ponderation: 10 }])).toBe(90);
  });
  it("plusieurs évaluations pondérées", () => {
    // 18/20*10 = 9 pts ; 6/10*5 = 3 pts → 12 / 15 pond → 80 %
    expect(periodPercent([
      { note: 18, bareme: 20, ponderation: 10 },
      { note: 6, bareme: 10, ponderation: 5 },
    ])).toBe(80);
  });
  it("absence justifiée exclue, non justifiée comptée 0", () => {
    expect(periodPercent([
      { note: 20, bareme: 20, ponderation: 10 },
      { status: "abs_just", ponderation: 10 },
    ])).toBe(100);
    expect(periodPercent([
      { note: 20, bareme: 20, ponderation: 10 },
      { status: "abs_nonjust", ponderation: 10 },
    ])).toBe(50);
  });
  it("note non saisie ignorée ; aucune cote → null", () => {
    expect(periodPercent([{ note: null, bareme: 20, ponderation: 10 }])).toBeNull();
    expect(periodPercent([])).toBeNull();
  });
});

describe("GET /students/:id/bulletin-annuel", () => {
  let app, token, subjectId;
  beforeAll(async () => {
    app = buildApp();
    await app.ready();
    token = (await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "camille.lambert@carnet.be", password: "carnet2026" } })).json().token;
    subjectId = (await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })).json()[0].id;
  });
  afterAll(async () => { await app.close(); });
  const auth = () => ({ authorization: `Bearer ${token}` });

  it("renvoie le % par période et null (N/A) pour une période sans cote", async () => {
    const klass = (await app.inject({ method: "POST", url: "/api/admin/classes", headers: auth(), payload: { nom: "TEST-BULL", niveau: "4e", anneeScolaire: "2025-2026" } })).json();
    const student = (await app.inject({ method: "POST", url: `/api/admin/classes/${klass.id}/students`, headers: auth(), payload: { prenom: "B", nom: "Test" } })).json();
    const ev = (await app.inject({ method: "POST", url: `/api/classes/${klass.id}/evaluations`, headers: auth(), payload: { subjectId, periodCode: "P2", titre: "T", type: "cert", date: "10/12", ponderation: 10, bareme: 20 } })).json();
    await app.inject({ method: "PUT", url: `/api/evaluations/${ev.id}/grades`, headers: auth(), payload: { grades: [{ studentId: student.id, note: 15 }] } });

    const res = await app.inject({ method: "GET", url: `/api/students/${student.id}/bulletin-annuel`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const b = res.json();
    expect(b.student.nom).toBe("Test");
    const ned = b.subjects.find((s) => s.subject.id === subjectId);
    expect(ned).toBeTruthy();
    expect(ned.pct.P2).toBe(75); // 15/20 = 75 %
    expect(ned.pct.P1).toBeNull(); // aucune cote → N/A côté affichage

    await app.inject({ method: "DELETE", url: `/api/admin/classes/${klass.id}`, headers: auth() });
  });

  it("404 pour un élève inexistant", async () => {
    const res = await app.inject({ method: "GET", url: "/api/students/999999/bulletin-annuel", headers: auth() });
    expect(res.statusCode).toBe(404);
  });

  it("génère un PDF (nouveau design annuel)", async () => {
    const klass = (await app.inject({ method: "POST", url: "/api/admin/classes", headers: auth(), payload: { nom: "TEST-PDF", niveau: "4e", anneeScolaire: "2025-2026" } })).json();
    const student = (await app.inject({ method: "POST", url: `/api/admin/classes/${klass.id}/students`, headers: auth(), payload: { prenom: "P", nom: "Df" } })).json();
    const res = await app.inject({ method: "GET", url: `/api/students/${student.id}/bulletin/pdf`, headers: auth() });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    expect(res.rawPayload.slice(0, 4).toString()).toBe("%PDF");
    await app.inject({ method: "DELETE", url: `/api/admin/classes/${klass.id}`, headers: auth() });
  });

  it("PDF — 404 pour un élève inexistant", async () => {
    const res = await app.inject({ method: "GET", url: "/api/students/999999/bulletin/pdf", headers: auth() });
    expect(res.statusCode).toBe(404);
  });
});
