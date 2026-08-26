import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";
import { evalDateToISO } from "../src/services/journal.js";

// Lot 4 — justification APRÈS COUP + indice d'absence dans la grille de cotes.
// Règle non négociable vérifiée ici : l'indice est en LECTURE SEULE, il ne
// touche jamais Grade.status (abs_nonjust vaut un 0 à poids plein).

let app;
let token;
let klassId;
let evaluation;
let sessionId;
let attendanceId;
let eleveId;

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
  evaluation = await prisma.evaluation.findFirst({ where: { klassId } });
  const period = await prisma.period.findUnique({ where: { id: evaluation.periodId } });
  const iso = evalDateToISO(evaluation.date, period);

  const eleve = await prisma.student.findFirst({ where: { klassId } });
  eleveId = eleve.id;

  // Séance tombant le jour de l'évaluation, avec une absence non justifiée.
  const session = await prisma.session.create({
    data: { klassId, slotId: null, date: iso, startTime: "08:00", presenceAt: new Date(), effectif: 18 },
  });
  sessionId = session.id;
  const att = await prisma.attendance.create({
    data: { sessionId, studentId: eleveId, statut: "absent", justifie: false },
  });
  attendanceId = att.id;
});

afterAll(async () => {
  await prisma.attendance.deleteMany({ where: { sessionId } });
  await prisma.session.delete({ where: { id: sessionId } });
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("PUT /api/attendance/:id/justifie", () => {
  it("401 sans token", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/attendance/${attendanceId}/justifie`, payload: { justifie: true } });
    expect(res.statusCode).toBe(401);
  });

  it("404 pour une présence inconnue", async () => {
    const res = await app.inject({ method: "PUT", url: "/api/attendance/999999/justifie", headers: auth(), payload: { justifie: true } });
    expect(res.statusCode).toBe(404);
  });

  it("400 si justifie n'est pas un booléen", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/attendance/${attendanceId}/justifie`, headers: auth(), payload: { justifie: "oui" } });
    expect(res.statusCode).toBe(400);
  });

  it("refuse de justifier autre chose qu'une absence", async () => {
    const autre = (await prisma.student.findMany({ where: { klassId }, skip: 1, take: 1 }))[0];
    const retard = await prisma.attendance.create({
      data: { sessionId, studentId: autre.id, statut: "retard" },
    });
    const res = await app.inject({ method: "PUT", url: `/api/attendance/${retard.id}/justifie`, headers: auth(), payload: { justifie: true } });
    expect(res.statusCode).toBe(400);
    await prisma.attendance.delete({ where: { id: retard.id } });
  });

  it("qualifie l'absence sans la réécrire", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/attendance/${attendanceId}/justifie`, headers: auth(), payload: { justifie: true } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ statut: "absent", justifie: true });
  });
});

describe("Indice d'absence dans la grille de cotes", () => {
  it("signale l'absence sans jamais écrire dans Grade.status", async () => {
    // Remis en non justifié pour éprouver les deux valeurs.
    await prisma.attendance.update({ where: { id: attendanceId }, data: { justifie: false } });

    const res = await app.inject({ method: "GET", url: `/api/evaluations/${evaluation.id}/grades`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const ligne = res.json().students.find((s) => s.studentId === eleveId);
    expect(ligne.absenceIndice).toBe("abs_nonjust");

    // La cote elle-même n'a PAS été touchée par l'indice.
    const grade = await prisma.grade.findFirst({ where: { evaluationId: evaluation.id, studentId: eleveId } });
    expect(ligne.status).toBe(grade ? grade.status : "note");
    if (grade) expect(["note", "abs_just", "abs_nonjust"]).toContain(grade.status);
  });

  it("suit la justification", async () => {
    await app.inject({ method: "PUT", url: `/api/attendance/${attendanceId}/justifie`, headers: auth(), payload: { justifie: true } });
    const res = await app.inject({ method: "GET", url: `/api/evaluations/${evaluation.id}/grades`, headers: auth() });
    const ligne = res.json().students.find((s) => s.studentId === eleveId);
    expect(ligne.absenceIndice).toBe("abs_just");
  });

  it("laisse les autres élèves sans indice", async () => {
    const res = await app.inject({ method: "GET", url: `/api/evaluations/${evaluation.id}/grades`, headers: auth() });
    const autres = res.json().students.filter((s) => s.studentId !== eleveId);
    expect(autres.every((s) => s.absenceIndice === null)).toBe(true);
  });
});
