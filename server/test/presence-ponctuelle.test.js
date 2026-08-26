import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";

// Séances ponctuelles (hors horaire) : remédiation, retenue, sortie,
// remplacement. Contrairement aux cours de l'horaire, la liste des participants
// n'est déductible de rien et peut mélanger plusieurs classes → on écrit une
// ligne par participant, `present` compris.
const DATE = "2026-09-07";

let app;
let token;
let klassId;
let autreKlassId;
let autreEleveId;
let eleves;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token;

  const klass = await prisma.klass.findFirst({ where: { nom: "3e B" } });
  klassId = klass.id;
  eleves = await prisma.student.findMany({ where: { klassId }, select: { id: true }, take: 2 });

  // Seconde classe : le seed n'en contient qu'une, or c'est le multi-classes
  // qui est en jeu ici.
  const autre = await prisma.klass.create({
    data: { nom: "ZZ Test", niveau: "3e", anneeScolaire: "2025-2026", active: true },
  });
  autreKlassId = autre.id;
  const autreEleve = await prisma.student.create({
    data: { prenom: "Test", nom: "Eleve", klassId: autreKlassId, style: "Visuel", comp: 0, part: 0 },
  });
  autreEleveId = autreEleve.id;
});

afterAll(async () => {
  const sessions = await prisma.session.findMany({ where: { klassId, date: DATE }, select: { id: true } });
  await prisma.attendance.deleteMany({ where: { sessionId: { in: sessions.map((s) => s.id) } } });
  await prisma.session.deleteMany({ where: { klassId, date: DATE } });
  await prisma.attendance.deleteMany({ where: { studentId: autreEleveId } });
  await prisma.student.delete({ where: { id: autreEleveId } });
  await prisma.klass.delete({ where: { id: autreKlassId } });
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("GET /api/roster", () => {
  it("401 sans token", async () => {
    const res = await app.inject({ method: "GET", url: "/api/roster" });
    expect(res.statusCode).toBe(401);
  });

  it("renvoie toutes les classes actives avec leurs élèves", async () => {
    const res = await app.inject({ method: "GET", url: "/api/roster", headers: auth() });
    expect(res.statusCode).toBe(200);
    const classes = res.json();
    const cible = classes.find((c) => c.id === autreKlassId);
    expect(cible).toBeTruthy();
    expect(cible.students.some((s) => s.id === autreEleveId)).toBe(true);
  });
});

describe("PUT /api/presence/ponctuelle", () => {
  it("400 si aucun participant", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence/ponctuelle", headers: auth(),
      payload: { klassId, date: DATE, startTime: "14:00", titre: "Retenue", participants: [] },
    });
    expect(res.statusCode).toBe(400);
  });

  it("400 si l'heure n'est pas au format HH:MM", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence/ponctuelle", headers: auth(),
      payload: { klassId, date: DATE, startTime: "14h", titre: "Retenue", participants: [{ studentId: eleves[0].id, statut: "present" }] },
    });
    expect(res.statusCode).toBe(400);
  });

  it("accepte des participants de PLUSIEURS classes et stocke aussi les présents", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence/ponctuelle", headers: auth(),
      payload: {
        klassId, date: DATE, startTime: "14:00", titre: "Sortie musée",
        participants: [
          { studentId: eleves[0].id, statut: "present" },
          { studentId: eleves[1].id, statut: "absent" },
          { studentId: autreEleveId, statut: "present" }, // autre classe
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.participants).toBe(3);
    expect(body.effectif).toBe(3);
    expect(body.presenceAt).toBeTruthy();

    // Les présents sont bien matérialisés (contrairement aux cours de l'horaire).
    const lignes = await prisma.attendance.findMany({ where: { sessionId: body.sessionId } });
    expect(lignes).toHaveLength(3);
    expect(lignes.filter((l) => l.statut === "present")).toHaveLength(2);
    expect(lignes.some((l) => l.studentId === autreEleveId)).toBe(true);
  });

  it("un second envoi au même créneau REMPLACE, sans créer de doublon", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/presence/ponctuelle", headers: auth(),
      payload: {
        klassId, date: DATE, startTime: "14:00", titre: "Sortie musée",
        participants: [{ studentId: eleves[0].id, statut: "retard" }],
      },
    });
    expect(res.statusCode).toBe(200);
    const sessions = await prisma.session.findMany({ where: { klassId, date: DATE, startTime: "14:00", slotId: null } });
    expect(sessions).toHaveLength(1);
    const lignes = await prisma.attendance.findMany({ where: { sessionId: sessions[0].id } });
    expect(lignes).toHaveLength(1);
    expect(lignes[0].statut).toBe("retard");
  });

  it("la journée de la classe expose la ponctuelle", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/presence/day?date=${DATE}`, headers: auth() });
    const p = res.json().ponctuelles;
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ titre: "Sortie musée", startTime: "14:00" });
  });
});

describe("DELETE /api/presence/:sessionId", () => {
  it("efface l'appel et retire la séance ponctuelle sans contenu", async () => {
    const creation = await app.inject({
      method: "PUT", url: "/api/presence/ponctuelle", headers: auth(),
      payload: { klassId, date: DATE, startTime: "16:00", titre: "", participants: [{ studentId: eleves[0].id, statut: "present" }] },
    });
    const sessionId = creation.json().sessionId;

    const res = await app.inject({ method: "DELETE", url: `/api/presence/${sessionId}`, headers: auth() });
    expect(res.statusCode).toBe(200);
    expect(res.json().sessionSupprimee).toBe(true);
    expect(await prisma.session.findUnique({ where: { id: sessionId } })).toBeNull();
    expect(await prisma.attendance.count({ where: { sessionId } })).toBe(0);
  });

  it("conserve une séance qui porte un titre, mais efface l'appel", async () => {
    const sessions = await prisma.session.findMany({ where: { klassId, date: DATE, startTime: "14:00", slotId: null } });
    const res = await app.inject({ method: "DELETE", url: `/api/presence/${sessions[0].id}`, headers: auth() });
    expect(res.statusCode).toBe(200);
    expect(res.json().sessionSupprimee).toBe(false);
    const apres = await prisma.session.findUnique({ where: { id: sessions[0].id } });
    expect(apres.presenceAt).toBeNull();
    expect(await prisma.attendance.count({ where: { sessionId: sessions[0].id } })).toBe(0);
  });
});
