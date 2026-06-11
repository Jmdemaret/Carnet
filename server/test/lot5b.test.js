import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { parseISO, isoDate, isoWeekday, computeOccurrences } from "../src/services/journal.js";

let app;
let token;
let klassId;
let testSlotId;
let testDate;
const createdSessionIds = [];

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token;

  const classes = (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json();
  klassId = classes.find((c) => c.nom === "3e B").id;

  // créneau de test le mardi (weekday 2) à 11:00
  const slot = (await app.inject({
    method: "POST", url: `/api/classes/${klassId}/schedule`, headers: auth(),
    payload: { weekday: 2, startTime: "11:00", endTime: "11:50" },
  })).json();
  testSlotId = slot.id;

  // une occurrence réelle de ce créneau sur P2
  const journal = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/journal?period=P2`, headers: auth() })).json();
  testDate = journal.items.find((i) => i.slotId === testSlotId).date;
});

afterAll(async () => {
  const { prisma } = await import("../src/prisma.js");
  for (const id of createdSessionIds) await prisma.session.delete({ where: { id } }).catch(() => {});
  if (testSlotId) await prisma.scheduleSlot.delete({ where: { id: testSlotId } }).catch(() => {});
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

// ─────────────────────────────────────────────────────────────────────────────
// Unité : service journal (occurrences déterministes, ancré sur l'époque)
// ─────────────────────────────────────────────────────────────────────────────

describe("lot5b — service journal (unité)", () => {
  it("parseISO rejette les dates invalides", () => {
    expect(parseISO("2026-02-30")).toBeNull();
    expect(parseISO("2026-13-01")).toBeNull();
    expect(parseISO("pas une date")).toBeNull();
    expect(parseISO("2026-06-11")).not.toBeNull();
  });

  it("isoWeekday : 1970-01-01 = jeudi (4), 1970-01-05 = lundi (1)", () => {
    expect(isoWeekday(parseISO("1970-01-01"))).toBe(4);
    expect(isoWeekday(parseISO("1970-01-05"))).toBe(1);
  });

  it("computeOccurrences : lundis du 1970-01-01 au 1970-01-14", () => {
    const slots = [{ id: 7, weekday: 1, startTime: "09:00", endTime: "09:50" }];
    const occ = computeOccurrences(slots, parseISO("1970-01-01"), parseISO("1970-01-14"));
    expect(occ.map((o) => o.date)).toEqual(["1970-01-05", "1970-01-12"]);
    expect(occ.every((o) => o.weekday === 1)).toBe(true);
  });

  it("computeOccurrences : tri par date puis heure de début", () => {
    const slots = [
      { id: 1, weekday: 1, startTime: "10:00", endTime: null },
      { id: 2, weekday: 1, startTime: "08:00", endTime: null },
    ];
    const occ = computeOccurrences(slots, parseISO("1970-01-05"), parseISO("1970-01-05"));
    expect(occ.map((o) => o.startTime)).toEqual(["08:00", "10:00"]);
  });

  it("computeOccurrences : aucun créneau → tableau vide", () => {
    expect(computeOccurrences([], parseISO("1970-01-01"), parseISO("1970-12-31"))).toEqual([]);
  });

  it("isoDate est stable (UTC)", () => {
    expect(isoDate(parseISO("2026-06-11"))).toBe("2026-06-11");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// API : GET journal / PUT upsert / DELETE
// ─────────────────────────────────────────────────────────────────────────────

describe("lot5b — journal API", () => {
  it("GET journal → 200 avec occurrences structurées", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/journal?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.count).toBeGreaterThan(0);
    const item = body.items.find((i) => i.slotId === testSlotId);
    expect(item).toBeTruthy();
    expect(isoWeekday(parseISO(item.date))).toBe(2); // mardi
    expect(item.filled).toBe(false);
  });

  it("GET journal sans token → 401", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/journal?period=P2` });
    expect(res.statusCode).toBe(401);
  });

  it("GET journal période inconnue → 404", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/journal?period=ZZ`, headers: auth() });
    expect(res.statusCode).toBe(404);
  });

  it("PUT crée la séance (upsert) → 200, filled dans le GET", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/sessions`, headers: auth(),
      payload: { slotId: testSlotId, date: testDate, titre: "Théorème de Pythagore", contenu: "Démonstration + exercices", devoirs: "Ex. 12 à 15 p. 84", devoirEcheance: testDate },
    });
    expect(res.statusCode).toBe(200);
    const s = res.json();
    expect(s.titre).toBe("Théorème de Pythagore");
    createdSessionIds.push(s.id);

    const journal = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/journal?period=P2`, headers: auth() })).json();
    const item = journal.items.find((i) => i.slotId === testSlotId && i.date === testDate);
    expect(item.filled).toBe(true);
    expect(item.titre).toBe("Théorème de Pythagore");
    expect(item.devoirs).toBe("Ex. 12 à 15 p. 84");
  });

  it("PUT à nouveau (même slot+date) → upsert idempotent (même id)", async () => {
    const first = createdSessionIds[0];
    const res = await app.inject({
      method: "PUT", url: `/api/sessions`, headers: auth(),
      payload: { slotId: testSlotId, date: testDate, titre: "Pythagore (révision)", contenu: "Correction", devoirs: "" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().id).toBe(first);
    expect(res.json().devoirs).toBeNull(); // "" → null
  });

  it("PUT date qui ne tombe pas le bon jour → 400", async () => {
    const d = new Date(testDate + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1); // jour suivant = autre weekday
    const wrongDate = d.toISOString().slice(0, 10);
    const res = await app.inject({
      method: "PUT", url: `/api/sessions`, headers: auth(),
      payload: { slotId: testSlotId, date: wrongDate, titre: "X" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("PUT date mal formée → 400", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/sessions`, headers: auth(),
      payload: { slotId: testSlotId, date: "11/06/2026", titre: "X" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("PUT devoirEcheance mal formée → 400", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/sessions`, headers: auth(),
      payload: { slotId: testSlotId, date: testDate, devoirEcheance: "31-12-2026" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("PUT créneau inexistant → 404", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/sessions`, headers: auth(),
      payload: { slotId: 999999, date: testDate, titre: "X" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("DELETE séance → 200 puis filled=false", async () => {
    const id = createdSessionIds[0];
    const del = await app.inject({ method: "DELETE", url: `/api/sessions/${id}`, headers: auth() });
    expect(del.statusCode).toBe(200);
    expect(del.json().deleted).toBe(true);
    createdSessionIds.shift();

    const journal = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/journal?period=P2`, headers: auth() })).json();
    const item = journal.items.find((i) => i.slotId === testSlotId && i.date === testDate);
    expect(item.filled).toBe(false);
    expect(item.sessionId).toBeNull();
  });

  it("DELETE séance inexistante → 404", async () => {
    const res = await app.inject({ method: "DELETE", url: `/api/sessions/999999`, headers: auth() });
    expect(res.statusCode).toBe(404);
  });
});
