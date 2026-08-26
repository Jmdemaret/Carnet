import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";

// Le seed ne crée AUCUN créneau : le test pose le sien.
const DATE = "2026-09-07";
const WEEKDAY = (() => {
  const g = new Date(Date.UTC(2026, 8, 7)).getUTCDay();
  return g === 0 ? 7 : g;
})();

let app;
let token;
let klassId;
let slotId;
let eleves;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token; // titulaire
  const klass = await prisma.klass.findFirst({ where: { nom: "3e B" } });
  klassId = klass.id;
  const slot = await prisma.scheduleSlot.create({
    data: { klassId, weekday: WEEKDAY, startTime: "09:00", endTime: "09:50" },
  });
  slotId = slot.id;
  eleves = await prisma.student.findMany({ where: { klassId }, select: { id: true }, take: 3 });
});

afterAll(async () => {
  const sessions = await prisma.session.findMany({ where: { slotId }, select: { id: true } });
  await prisma.behaviorEntry.deleteMany({ where: { sessionId: { in: sessions.map((s) => s.id) } } });
  await prisma.attendance.deleteMany({ where: { sessionId: { in: sessions.map((s) => s.id) } } });
  await prisma.session.deleteMany({ where: { slotId } });
  await prisma.scheduleSlot.delete({ where: { id: slotId } });
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("GET /api/classes/:id/presence/day", () => {
  it("401 sans token", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}` });
    expect(res.statusCode).toBe(401);
  });

  it("400 si la date est mal formée", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=07-09-2026`, headers: auth() });
    expect(res.statusCode).toBe(400);
  });

  it("renvoie la liste d'élèves et les cours du jour, appel non fait", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.roster.length).toBeGreaterThan(0);
    expect(body.roster[0]).toHaveProperty("prenom");
    const cours = body.courses.find((c) => c.slotId === slotId);
    expect(cours).toMatchObject({ startTime: "09:00", sessionId: null, presenceAt: null });
    expect(cours.exceptions).toEqual([]);
  });
});

describe("PUT /api/presence", () => {
  it("400 si la date ne tombe pas le jour du créneau", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence", headers: auth(),
      payload: { slotId, date: "2026-09-08", exceptions: [] },
    });
    expect(res.statusCode).toBe(400);
  });

  it("400 sur un statut invalide (jamais abs_nonjust ici)", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence", headers: auth(),
      payload: { slotId, date: DATE, exceptions: [{ studentId: eleves[0].id, statut: "abs_nonjust" }] },
    });
    expect(res.statusCode).toBe(400);
  });

  it("400 pour un élève hors de la classe", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence", headers: auth(),
      payload: { slotId, date: DATE, exceptions: [{ studentId: 999999, statut: "absent" }] },
    });
    expect(res.statusCode).toBe(400);
  });

  it("enregistre les exceptions, horodate et fige l'effectif", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence", headers: auth(),
      payload: { slotId, date: DATE, exceptions: [
        { studentId: eleves[0].id, statut: "absent" },
        { studentId: eleves[1].id, statut: "retard" },
      ] },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.exceptions).toBe(2);
    expect(body.presenceAt).toBeTruthy();
    expect(body.effectif).toBeGreaterThanOrEqual(2);

    const day = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}`, headers: auth() });
    const cours = day.json().courses.find((c) => c.slotId === slotId);
    expect(cours.presenceAt).toBeTruthy();
    expect(cours.exceptions).toHaveLength(2);
    expect(cours.exceptions.every((e) => e.justifie === false)).toBe(true);
  });

  it("un second appel REMPLACE le premier (pas de doublon)", async () => {
    await app.inject({
      method: "PUT", url: "/api/presence", headers: auth(),
      payload: { slotId, date: DATE, exceptions: [{ studentId: eleves[2].id, statut: "absent" }] },
    });
    const day = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}`, headers: auth() });
    const cours = day.json().courses.find((c) => c.slotId === slotId);
    expect(cours.exceptions).toHaveLength(1);
    expect(cours.exceptions[0].studentId).toBe(eleves[2].id);
  });
});

describe("POST /api/presence/:sessionId/participation", () => {
  const MOTIF = "Participation active";
  let sessionId;

  beforeAll(async () => {
    const s = await prisma.session.findFirst({ where: { slotId, date: DATE } });
    sessionId = s.id;
  });

  it("404 pour une séance inconnue", async () => {
    const res = await app.inject({
      method: "POST", url: "/api/presence/999999/participation", headers: auth(),
      payload: { studentId: eleves[0].id, type: "pos", motif: MOTIF },
    });
    expect(res.statusCode).toBe(404);
  });

  it("400 sur un type hors pos|neg|neutre", async () => {
    const res = await app.inject({
      method: "POST", url: `/api/presence/${sessionId}/participation`, headers: auth(),
      payload: { studentId: eleves[0].id, type: "excellent", motif: MOTIF },
    });
    expect(res.statusCode).toBe(400);
  });

  it("marque la participation d'un élève PRÉSENT (la fonctionnalité demandée)", async () => {
    // eleves[0] n'est pas dans les exceptions : il est présent.
    const res = await app.inject({
      method: "POST", url: `/api/presence/${sessionId}/participation`, headers: auth(),
      payload: { studentId: eleves[0].id, type: "pos", motif: MOTIF },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().marked).toBe(true);

    const day = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}`, headers: auth() });
    const cours = day.json().courses.find((c) => c.slotId === slotId);
    expect(cours.participations).toHaveLength(1);
    expect(cours.participations[0]).toMatchObject({ studentId: eleves[0].id, motif: MOTIF, type: "pos" });
  });

  it("un second appui retire la note (bascule)", async () => {
    const res = await app.inject({
      method: "POST", url: `/api/presence/${sessionId}/participation`, headers: auth(),
      payload: { studentId: eleves[0].id, type: "pos", motif: MOTIF },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().marked).toBe(false);

    const day = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}`, headers: auth() });
    const cours = day.json().courses.find((c) => c.slotId === slotId);
    expect(cours.participations).toHaveLength(0);
  });

  it("la note porte la date de la séance", async () => {
    await app.inject({
      method: "POST", url: `/api/presence/${sessionId}/participation`, headers: auth(),
      payload: { studentId: eleves[1].id, type: "neg", motif: "Bavardage" },
    });
    const entry = await prisma.behaviorEntry.findFirst({ where: { sessionId, studentId: eleves[1].id } });
    expect(entry.date).toBe(DATE);
    expect(entry.note).toBe("");
  });
});

describe("DELETE /api/sessions/:id", () => {
  it("409 si des présences sont encodées (le bouton « Effacer » est à un tap)", async () => {
    const session = await prisma.session.findFirst({ where: { slotId, date: DATE } });
    const res = await app.inject({ method: "DELETE", url: `/api/sessions/${session.id}`, headers: auth() });
    expect(res.statusCode).toBe(409);
  });
});
