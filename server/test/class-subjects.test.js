import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let createdKlassId;
let createdEvalId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  token = (await app.inject({
    method: "POST", url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  })).json().token;
});

afterAll(async () => {
  if (createdEvalId) await app.inject({ method: "DELETE", url: `/api/evaluations/${createdEvalId}`, headers: auth() });
  const { prisma } = await import("../src/prisma.js");
  if (createdKlassId) {
    await prisma.classSubject.deleteMany({ where: { klassId: createdKlassId } }).catch(() => {});
    await prisma.klass.delete({ where: { id: createdKlassId } }).catch(() => {});
  }
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

describe("création de classe — rattachement automatique des matières", () => {
  it("une classe créée a les matières actives rattachées", async () => {
    const created = (await app.inject({
      method: "POST", url: "/api/admin/classes", headers: auth(),
      payload: { nom: "TEST-Auto Matières", niveau: "4e", anneeScolaire: "2025-2026" },
    })).json();
    createdKlassId = created.id;

    const classes = (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json();
    const mine = classes.find((c) => c.id === createdKlassId);
    expect(mine).toBeTruthy();
    expect(mine.subjects.length).toBeGreaterThan(0);
  });

  it("on peut créer une évaluation immédiatement sur la nouvelle classe", async () => {
    const subjects = (await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })).json();
    const subjectId = subjects.find((s) => s.active)?.id ?? subjects[0].id;

    const res = await app.inject({
      method: "POST", url: `/api/classes/${createdKlassId}/evaluations`, headers: auth(),
      payload: { subjectId, periodCode: "P2", titre: "Première éval", type: "form", date: "12/12", ponderation: 10, bareme: 10 },
    });
    expect(res.statusCode).toBe(201);
    createdEvalId = res.json().id;
  });
});
