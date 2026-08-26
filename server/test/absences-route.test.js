import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";

const DATE = "2026-09-07"; // lundi
const WEEKDAY = (() => {
  const g = new Date(Date.UTC(2026, 8, 7)).getUTCDay();
  return g === 0 ? 7 : g;
})();

let app;
let tokenAdmin;   // Camille Lambert — titulaire ET administratrice
let tokenSimple;  // Marc Denis — titulaire, PAS administrateur
let klassId;
let slotA;
let slotB;
let eleves;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const login = async (email) => (await app.inject({
    method: "POST", url: "/api/auth/login", payload: { email, password: "carnet2026" },
  })).json().token;
  tokenAdmin = await login("camille.lambert@carnet.be");
  tokenSimple = await login("marc.denis@carnet.be");

  const klass = await prisma.klass.findFirst({ where: { nom: "3e B" } });
  klassId = klass.id;
  slotA = await prisma.scheduleSlot.create({ data: { klassId, weekday: WEEKDAY, startTime: "08:30", endTime: "09:20" } });
  slotB = await prisma.scheduleSlot.create({ data: { klassId, weekday: WEEKDAY, startTime: "09:25", endTime: "10:15" } });
  eleves = await prisma.student.findMany({ where: { klassId }, select: { id: true }, take: 2 });
});

afterAll(async () => {
  const ids = [slotA.id, slotB.id];
  const sessions = await prisma.session.findMany({ where: { slotId: { in: ids } }, select: { id: true } });
  await prisma.attendance.deleteMany({ where: { sessionId: { in: sessions.map((s) => s.id) } } });
  await prisma.session.deleteMany({ where: { slotId: { in: ids } } });
  await prisma.scheduleSlot.deleteMany({ where: { id: { in: ids } } });
  await app.close();
});

const admin = () => ({ authorization: `Bearer ${tokenAdmin}` });
const simple = () => ({ authorization: `Bearer ${tokenSimple}` });

describe("POST /api/absences/central", () => {
  it("400 sans élève ou sans heure", async () => {
    const a = await app.inject({ method: "POST", url: "/api/absences/central", headers: admin(), payload: { klassId, date: DATE, studentIds: [], slotIds: [slotA.id] } });
    expect(a.statusCode).toBe(400);
    const b = await app.inject({ method: "POST", url: "/api/absences/central", headers: admin(), payload: { klassId, date: DATE, studentIds: [eleves[0].id], slotIds: [] } });
    expect(b.statusCode).toBe(400);
  });

  it("400 si le créneau ne tombe pas ce jour-là", async () => {
    const res = await app.inject({
      method: "POST", url: "/api/absences/central", headers: admin(),
      payload: { klassId, date: "2026-09-08", studentIds: [eleves[0].id], slotIds: [slotA.id] },
    });
    expect(res.statusCode).toBe(400);
  });

  it("marque l'élève absent SANS déclarer l'appel fait", async () => {
    const res = await app.inject({
      method: "POST", url: "/api/absences/central", headers: admin(),
      payload: { klassId, date: DATE, studentIds: [eleves[0].id, eleves[1].id], slotIds: [slotA.id, slotB.id] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ecrites: 4, heures: 2, eleves: 2 });

    // Les séances existent mais l'appel reste À FAIRE pour le professeur.
    const sessions = await prisma.session.findMany({ where: { slotId: { in: [slotA.id, slotB.id] }, date: DATE } });
    expect(sessions).toHaveLength(2);
    expect(sessions.every((s) => s.presenceAt === null)).toBe(true);

    // Et le professeur retrouve l'élève déjà absent dans son tiroir.
    const day = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}`, headers: admin() });
    const cours = day.json().courses.find((c) => c.slotId === slotA.id);
    expect(cours.presenceAt).toBeNull();
    expect(cours.exceptions).toHaveLength(2);
  });

  it("ne réécrit pas une observation du professeur et signale le conflit", async () => {
    // Le professeur fait l'appel : il CONFIRME l'absence de eleves[1] et
    // constate que eleves[0] est bien là. Son appel remplace intégralement les
    // exceptions de cette heure — y compris ce que le secrétariat avait annoncé.
    await app.inject({
      method: "PUT", url: "/api/presence", headers: admin(),
      payload: { slotId: slotA.id, date: DATE, exceptions: [{ studentId: eleves[1].id, statut: "absent" }] },
    });

    const res = await app.inject({
      method: "POST", url: "/api/absences/central", headers: admin(),
      payload: { klassId, date: DATE, studentIds: [eleves[0].id], slotIds: [slotA.id] },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ecrites).toBe(0);
    expect(body.conflits).toHaveLength(1);
    expect(body.conflits[0]).toMatchObject({ studentId: eleves[0].id, statutConstate: "present" });
  });
});

describe("GET /api/absences", () => {
  it("400 sur des dates invalides", async () => {
    const res = await app.inject({ method: "GET", url: `/api/absences?klassId=${klassId}&from=07-09-2026&to=${DATE}`, headers: admin() });
    expect(res.statusCode).toBe(400);
  });

  it("403 sur la vue toutes classes pour un non-administrateur", async () => {
    const res = await app.inject({ method: "GET", url: `/api/absences?from=${DATE}&to=${DATE}`, headers: simple() });
    expect(res.statusCode).toBe(403);
  });

  it("agrège par (élève, jour) et joint le contact du responsable", async () => {
    const res = await app.inject({ method: "GET", url: `/api/absences?klassId=${klassId}&from=${DATE}&to=${DATE}&today=2026-09-11`, headers: admin() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const jour = body.jours.find((j) => j.studentId === eleves[1].id);
    expect(jour).toBeTruthy();
    expect(jour.date).toBe(DATE);
    expect(jour).toHaveProperty("contactTel");     // null tant que non renseigné
    expect(jour).toHaveProperty("klassNom");
    expect(jour.heures.length).toBeGreaterThan(0);
    expect(body.seuilAlerte).toBe(2);
  });

  it("déclenche l'alerte au-delà du délai, et l'éteint une fois justifiée", async () => {
    const avant = await app.inject({ method: "GET", url: `/api/absences?klassId=${klassId}&from=${DATE}&to=${DATE}&today=2026-09-11`, headers: admin() });
    expect(avant.json().jours.find((j) => j.studentId === eleves[1].id).alerte).toBe(true);

    await app.inject({
      method: "PUT", url: "/api/absences/justifie", headers: admin(),
      payload: { studentId: eleves[1].id, date: DATE, justifie: true },
    });

    const apres = await app.inject({ method: "GET", url: `/api/absences?klassId=${klassId}&from=${DATE}&to=${DATE}&today=2026-09-11`, headers: admin() });
    const jour = apres.json().jours.find((j) => j.studentId === eleves[1].id);
    expect(jour.justifie).toBe(true);
    expect(jour.alerte).toBe(false);
  });
});

describe("PUT /api/absences/justifie", () => {
  it("couvre TOUTES les heures de la journée en un geste", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/absences/justifie", headers: admin(),
      payload: { studentId: eleves[1].id, date: DATE, justifie: true },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().heures).toBeGreaterThanOrEqual(2); // 2 créneaux d'un coup
  });

  it("404 s'il n'y a aucune absence ce jour-là", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/absences/justifie", headers: admin(),
      payload: { studentId: eleves[0].id, date: "2026-09-21", justifie: true },
    });
    expect(res.statusCode).toBe(404);
  });
});

describe("DELETE /api/absences", () => {
  it("retire les absences annoncées mais conserve celles constatées en classe", async () => {
    const res = await app.inject({
      method: "DELETE", url: "/api/absences", headers: admin(),
      payload: { studentId: eleves[1].id, date: DATE },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    // slotB n'a pas été appelé (annoncée => supprimée) ;
    // slotA a été appelé plus haut (constatée => conservée).
    expect(body.supprimees).toBeGreaterThanOrEqual(1);
    expect(body.conservees).toBeGreaterThanOrEqual(1);
  });
});
