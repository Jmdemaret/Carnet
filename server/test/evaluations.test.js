import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;        // titulaire (autorisé en écriture)
let eduToken;     // educateur (refusé en écriture)
let klassId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "camille.lambert@carnet.be", password: "carnet2026" } });
  token = res.json().token;
  // Jeton educateur forgé (aucun educateur actif n'est seedé) pour tester requireRole.
  eduToken = app.jwt.sign({ id: 999, role: "educateur", scope: "x", nom: "Test Edu", email: "edu@carnet.be" });
  const classes = (await app.inject({ method: "GET", url: "/api/classes", headers: { authorization: `Bearer ${token}` } })).json();
  klassId = classes.find((c) => c.nom === "3e B").id;
});
afterAll(async () => { await app.close(); });

const auth = (t = token) => ({ authorization: `Bearer ${t}` });

describe("évaluations — lecture", () => {
  it("liste les évaluations de la classe pour la période", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const evals = res.json();
    expect(evals.length).toBeGreaterThan(0);
    const e = evals[0];
    expect(e.subject.nom).toBeTruthy();
    expect(e.bareme).toBeGreaterThan(0);
    expect(e.total).toBe(18);
    expect(typeof e.saisies).toBe("number");
  });

  it("exige un token", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2` });
    expect(res.statusCode).toBe(401);
  });

  it("renvoie la grille de cotes d'une évaluation (18 élèves)", async () => {
    const evals = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() })).json();
    const res = await app.inject({ method: "GET", url: `/api/evaluations/${evals[0].id}/grades`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const grid = res.json();
    expect(grid.students.length).toBe(18);
    expect(grid.bareme).toBeGreaterThan(0);
    for (const r of grid.students) {
      expect(typeof r.studentId).toBe("number");
      expect(r.note === null || typeof r.note === "number").toBe(true);
    }
  });
});

describe("évaluations — écriture", () => {
  it("enregistre des cotes et les persiste, recalcule la moyenne", async () => {
    const evals = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() })).json();
    const ev = evals[0];
    const grid = (await app.inject({ method: "GET", url: `/api/evaluations/${ev.id}/grades`, headers: auth() })).json();
    const target = grid.students[0];
    const newNote = Math.min(ev.bareme, 9);

    const put = await app.inject({ method: "PUT", url: `/api/evaluations/${ev.id}/grades`, headers: auth(),
      payload: { grades: [{ studentId: target.studentId, note: newNote }] } });
    expect(put.statusCode).toBe(200);
    expect(put.json().encoded).toBe(true);
    expect(typeof put.json().moyenne).toBe("number");

    const after = (await app.inject({ method: "GET", url: `/api/evaluations/${ev.id}/grades`, headers: auth() })).json();
    const updated = after.students.find((s) => s.studentId === target.studentId);
    expect(updated.note).toBe(newNote);
  });

  it("accepte une cote null (efface)", async () => {
    const evals = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() })).json();
    const ev = evals[0];
    const grid = (await app.inject({ method: "GET", url: `/api/evaluations/${ev.id}/grades`, headers: auth() })).json();
    const target = grid.students[1];
    const put = await app.inject({ method: "PUT", url: `/api/evaluations/${ev.id}/grades`, headers: auth(),
      payload: { grades: [{ studentId: target.studentId, note: null }] } });
    expect(put.statusCode).toBe(200);
    const after = (await app.inject({ method: "GET", url: `/api/evaluations/${ev.id}/grades`, headers: auth() })).json();
    expect(after.students.find((s) => s.studentId === target.studentId).note).toBeNull();
  });

  it("rejette une cote hors barème (400)", async () => {
    const evals = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() })).json();
    const ev = evals[0];
    const grid = (await app.inject({ method: "GET", url: `/api/evaluations/${ev.id}/grades`, headers: auth() })).json();
    const res = await app.inject({ method: "PUT", url: `/api/evaluations/${ev.id}/grades`, headers: auth(),
      payload: { grades: [{ studentId: grid.students[0].studentId, note: ev.bareme + 5 }] } });
    expect(res.statusCode).toBe(400);
  });

  it("refuse l'écriture à un rôle non autorisé (403)", async () => {
    const evals = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() })).json();
    const ev = evals[0];
    const grid = (await app.inject({ method: "GET", url: `/api/evaluations/${ev.id}/grades`, headers: auth() })).json();
    const res = await app.inject({ method: "PUT", url: `/api/evaluations/${ev.id}/grades`, headers: auth(eduToken),
      payload: { grades: [{ studentId: grid.students[0].studentId, note: 5 }] } });
    expect(res.statusCode).toBe(403);
  });

  it("exige un token en écriture (401)", async () => {
    const evals = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() })).json();
    const res = await app.inject({ method: "PUT", url: `/api/evaluations/${evals[0].id}/grades`, payload: { grades: [] } });
    expect(res.statusCode).toBe(401);
  });
});
