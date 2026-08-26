import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";

// Remise à zéro : efface les données de l'année, CONSERVE la configuration.
// Ce test détruit puis RESTAURE le contenu de test.db — la suite partage une
// seule base, on ne peut pas la laisser vide derrière soi.

let app;
let token;
let avant;
let snapshotId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token; // Camille Lambert est administratrice dans le seed
  avant = {
    classes: await prisma.klass.count(),
    eleves: await prisma.student.count(),
    evaluations: await prisma.evaluation.count(),
    cotes: await prisma.grade.count(),
    users: await prisma.user.count(),
    matieres: await prisma.subject.count(),
    periodes: await prisma.period.count(),
  };
});

afterAll(async () => {
  // Remise en état pour les autres fichiers de test.
  if (snapshotId) {
    await app.inject({
      method: "POST", url: `/api/admin/snapshots/${snapshotId}/restore`,
      headers: { authorization: `Bearer ${token}` },
    });
    await prisma.snapshot.deleteMany({ where: { kind: "auto" } });
  }
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("POST /api/admin/reset", () => {
  it("401 sans token", async () => {
    const res = await app.inject({ method: "POST", url: "/api/admin/reset", payload: { confirm: "EFFACER" } });
    expect(res.statusCode).toBe(401);
  });

  it("400 sans la confirmation exacte", async () => {
    for (const confirm of [undefined, "", "effacer", "OUI"]) {
      const res = await app.inject({ method: "POST", url: "/api/admin/reset", headers: auth(), payload: { confirm } });
      expect(res.statusCode).toBe(400);
    }
    // Rien n'a bougé.
    expect(await prisma.student.count()).toBe(avant.eleves);
  });

  it("efface l'année scolaire, conserve la configuration, et sauvegarde avant", async () => {
    expect(avant.eleves).toBeGreaterThan(0);

    const res = await app.inject({ method: "POST", url: "/api/admin/reset", headers: auth(), payload: { confirm: "EFFACER" } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.reset).toBe(true);
    snapshotId = body.snapshotId;
    expect(snapshotId).toBeTruthy();

    // EFFACÉ : les données de l'année.
    expect(await prisma.klass.count()).toBe(0);
    expect(await prisma.student.count()).toBe(0);
    expect(await prisma.evaluation.count()).toBe(0);
    expect(await prisma.grade.count()).toBe(0);
    expect(await prisma.attendance.count()).toBe(0);
    expect(await prisma.session.count()).toBe(0);
    expect(await prisma.scheduleSlot.count()).toBe(0);
    expect(await prisma.evaluationQuestion.count()).toBe(0);

    // CONSERVÉ : de quoi se reconnecter et reconfigurer.
    expect(await prisma.user.count()).toBe(avant.users);
    expect(await prisma.subject.count()).toBe(avant.matieres);
    expect(await prisma.period.count()).toBe(avant.periodes);
    expect(await prisma.role.count()).toBeGreaterThan(0);
  });

  it("la sauvegarde automatique permet de tout retrouver", async () => {
    const res = await app.inject({
      method: "POST", url: `/api/admin/snapshots/${snapshotId}/restore`, headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    expect(await prisma.klass.count()).toBe(avant.classes);
    expect(await prisma.student.count()).toBe(avant.eleves);
    expect(await prisma.evaluation.count()).toBe(avant.evaluations);
    expect(await prisma.grade.count()).toBe(avant.cotes);
  });
});
