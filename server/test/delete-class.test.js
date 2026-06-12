import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let subjectId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  token = (await app.inject({
    method: "POST", url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  })).json().token;
  const subjects = (await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })).json();
  subjectId = subjects[0].id;
});

afterAll(async () => { await app.close(); });
const auth = (t) => ({ authorization: `Bearer ${t || token}` });

describe("suppression définitive d'une classe", () => {
  it("DELETE efface la classe et toutes ses données", async () => {
    // classe + élève + éval + cote
    const klass = (await app.inject({ method: "POST", url: "/api/admin/classes", headers: auth(), payload: { nom: "TEST-Suppr", niveau: "4e", anneeScolaire: "2025-2026" } })).json();
    const student = (await app.inject({ method: "POST", url: `/api/admin/classes/${klass.id}/students`, headers: auth(), payload: { prenom: "Test", nom: "Élève" } })).json();
    const ev = (await app.inject({ method: "POST", url: `/api/classes/${klass.id}/evaluations`, headers: auth(), payload: { subjectId, periodCode: "P2", titre: "X", type: "cert", date: "10/12", ponderation: 10, bareme: 10 } })).json();
    await app.inject({ method: "PUT", url: `/api/evaluations/${ev.id}/grades`, headers: auth(), payload: { grades: [{ studentId: student.id, note: 8 }] } });

    const del = await app.inject({ method: "DELETE", url: `/api/admin/classes/${klass.id}`, headers: auth() });
    expect(del.statusCode).toBe(200);
    expect(del.json().nom).toBe("TEST-Suppr");

    // tout est parti
    const { prisma } = await import("../src/prisma.js");
    expect(await prisma.klass.count({ where: { id: klass.id } })).toBe(0);
    expect(await prisma.student.count({ where: { id: student.id } })).toBe(0);
    expect(await prisma.evaluation.count({ where: { id: ev.id } })).toBe(0);
    expect(await prisma.grade.count({ where: { studentId: student.id } })).toBe(0);
    expect(await prisma.classSubject.count({ where: { klassId: klass.id } })).toBe(0);
  });

  it("DELETE classe inexistante → 404", async () => {
    const res = await app.inject({ method: "DELETE", url: "/api/admin/classes/999999", headers: auth() });
    expect(res.statusCode).toBe(404);
  });

  it("DELETE par un non-admin → 403", async () => {
    const marc = (await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "marc.denis@carnet.be", password: "carnet2026" } })).json().token;
    const classes = (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json();
    const res = await app.inject({ method: "DELETE", url: `/api/admin/classes/${classes[0].id}`, headers: auth(marc) });
    expect(res.statusCode).toBe(403);
  });
});
