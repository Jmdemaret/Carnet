import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { evalDateToISO } from "../src/services/journal.js";

let app;
let token;
let klassId;
let subjectId;
const cleanup = { evalIds: [], sessionIds: [], slotIds: [] };

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  token = (await app.inject({
    method: "POST", url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  })).json().token;

  const classes = (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json();
  klassId = classes.find((c) => c.nom === "3e B").id;
  const subjects = (await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })).json();
  subjectId = subjects.find((s) => s.nom === "Mathématiques").id;

  // Crée un créneau (lundi) pour que l'agenda ait des séances à agréger
  // (la base de test est vierge : pas d'horaire de démo).
  const slot = (await app.inject({
    method: "POST", url: `/api/classes/${klassId}/schedule`, headers: auth(),
    payload: { weekday: 1, startTime: "09:00", endTime: "09:50" },
  })).json();
  cleanup.slotIds.push(slot.id);
});

afterAll(async () => {
  for (const id of cleanup.evalIds) await app.inject({ method: "DELETE", url: `/api/evaluations/${id}`, headers: auth() });
  const { prisma } = await import("../src/prisma.js");
  for (const id of cleanup.sessionIds) await prisma.session.delete({ where: { id } }).catch(() => {});
  for (const id of cleanup.slotIds) await prisma.scheduleSlot.delete({ where: { id } }).catch(() => {});
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

// ─────────────────────────────────────────────────────────────────────────────
// Unité : evalDateToISO ("JJ/MM" + période → ISO)
// ─────────────────────────────────────────────────────────────────────────────

describe("lot5c — evalDateToISO (unité)", () => {
  const p2 = { debut: new Date("2025-12-01"), fin: new Date("2026-03-15") }; // chevauche 2 années
  const p1 = { debut: new Date("2025-09-01"), fin: new Date("2025-11-30") };

  it("choisit l'année de début quand le mois est en fin d'année", () => {
    expect(evalDateToISO("11/12", p2)).toBe("2025-12-11");
  });
  it("choisit l'année de fin quand le mois est en début d'année", () => {
    expect(evalDateToISO("10/01", p2)).toBe("2026-01-10");
  });
  it("période sur une seule année", () => {
    expect(evalDateToISO("15/09", p1)).toBe("2025-09-15");
  });
  it("format invalide → null", () => {
    expect(evalDateToISO("pas une date", p2)).toBeNull();
    expect(evalDateToISO("2025-12-11", p2)).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// API : agenda mensuel
// ─────────────────────────────────────────────────────────────────────────────

describe("lot5c — agenda API", () => {
  it("GET agenda → 200, séances agrégées par jour (horaire démo Lun/Mer)", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/agenda?month=2025-12`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.month).toBe("2025-12");
    const datesAvecSeances = Object.values(body.byDate).filter((d) => d.seances.length > 0);
    expect(datesAvecSeances.length).toBeGreaterThan(0);
  });

  it("GET agenda sans token → 401", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/agenda?month=2025-12` });
    expect(res.statusCode).toBe(401);
  });

  it("month mal formé → 400", async () => {
    expect((await app.inject({ method: "GET", url: `/api/classes/${klassId}/agenda?month=2025`, headers: auth() })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: `/api/classes/${klassId}/agenda?month=2025-13`, headers: auth() })).statusCode).toBe(400);
  });

  it("une évaluation datée JJ/MM apparaît sur le bon jour", async () => {
    const created = (await app.inject({
      method: "POST", url: `/api/classes/${klassId}/evaluations`, headers: auth(),
      payload: { subjectId, periodCode: "P2", titre: "Contrôle agenda test", type: "cert", date: "15/12", ponderation: 20, bareme: 20 },
    })).json();
    cleanup.evalIds.push(created.id);

    const body = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/agenda?month=2025-12`, headers: auth() })).json();
    const day = body.byDate["2025-12-15"];
    expect(day).toBeTruthy();
    expect(day.evaluations.some((e) => e.id === created.id)).toBe(true);
  });

  it("une échéance de devoirs apparaît sur le jour d'échéance", async () => {
    // créneau jeudi + une séance avec devoirEcheance fixée
    const slot = (await app.inject({
      method: "POST", url: `/api/classes/${klassId}/schedule`, headers: auth(),
      payload: { weekday: 4, startTime: "13:00" },
    })).json();
    cleanup.slotIds.push(slot.id);

    const journal = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/journal?period=P2`, headers: auth() })).json();
    const occ = journal.items.find((i) => i.slotId === slot.id && i.date.startsWith("2025-12"));
    expect(occ).toBeTruthy();

    const session = (await app.inject({
      method: "PUT", url: `/api/sessions`, headers: auth(),
      payload: { slotId: slot.id, date: occ.date, titre: "Cours", devoirs: "Étudier", devoirEcheance: "2025-12-22" },
    })).json();
    cleanup.sessionIds.push(session.id);

    const body = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/agenda?month=2025-12`, headers: auth() })).json();
    const day = body.byDate["2025-12-22"];
    expect(day).toBeTruthy();
    expect(day.devoirs.some((d) => d.sessionId === session.id)).toBe(true);
  });
});
