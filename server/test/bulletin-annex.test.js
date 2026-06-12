import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

describe("Bulletin — appréciations Savoir être (Comportement / Matériel)", () => {
  let app, token, subjectId, klassId, studentId;
  beforeAll(async () => {
    app = buildApp();
    await app.ready();
    token = (await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "camille.lambert@carnet.be", password: "carnet2026" } })).json().token;
    subjectId = (await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })).json()[0].id;
    klassId = (await app.inject({ method: "POST", url: "/api/admin/classes", headers: auth(), payload: { nom: "TEST-ANNEX", niveau: "4e", anneeScolaire: "2025-2026" } })).json().id;
    studentId = (await app.inject({ method: "POST", url: `/api/admin/classes/${klassId}/students`, headers: auth(), payload: { prenom: "A", nom: "Nnex" } })).json().id;
    // une éval pour que la matière soit "enseignée" et apparaisse au bulletin
    const ev = (await app.inject({ method: "POST", url: `/api/classes/${klassId}/evaluations`, headers: auth(), payload: { subjectId, periodCode: "P3", titre: "T", type: "cert", date: "10/02", ponderation: 10, bareme: 20 } })).json();
    await app.inject({ method: "PUT", url: `/api/evaluations/${ev.id}/grades`, headers: auth(), payload: { grades: [{ studentId, note: 14 }] } });
  });
  afterAll(async () => {
    await app.inject({ method: "DELETE", url: `/api/admin/classes/${klassId}`, headers: auth() });
    await app.close();
  });
  const auth = () => ({ authorization: `Bearer ${token}` });

  it("enregistre Comportement/Matériel et les renvoie au bulletin", async () => {
    const put = await app.inject({ method: "PUT", url: `/api/students/${studentId}/bulletin-annex`, headers: auth(), payload: { periodCode: "P3", subjectId, comportement: "TB", materiel: "B" } });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toMatchObject({ comportement: "TB", materiel: "B" });

    const b = (await app.inject({ method: "GET", url: `/api/students/${studentId}/bulletin-annuel`, headers: auth() })).json();
    const ned = b.subjects.find((s) => s.subject.id === subjectId);
    expect(ned.comportement.P3).toBe("TB");
    expect(ned.materiel.P3).toBe("B");
    expect(ned.comportement.P2).toBeNull(); // période sans donnée → N/A à l'affichage
  });

  it("chaîne vide → null (N/A) et upsert (remplace la valeur précédente)", async () => {
    await app.inject({ method: "PUT", url: `/api/students/${studentId}/bulletin-annex`, headers: auth(), payload: { periodCode: "P3", subjectId, comportement: "", materiel: "S" } });
    const b = (await app.inject({ method: "GET", url: `/api/students/${studentId}/bulletin-annuel`, headers: auth() })).json();
    const ned = b.subjects.find((s) => s.subject.id === subjectId);
    expect(ned.comportement.P3).toBeNull();
    expect(ned.materiel.P3).toBe("S");
  });

  it("404 si la période n'existe pas", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/students/${studentId}/bulletin-annex`, headers: auth(), payload: { periodCode: "P9", subjectId, comportement: "TB" } });
    expect(res.statusCode).toBe(404);
  });

  it("400 si periodCode ou subjectId manquant", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/students/${studentId}/bulletin-annex`, headers: auth(), payload: { comportement: "TB" } });
    expect(res.statusCode).toBe(400);
  });
});
