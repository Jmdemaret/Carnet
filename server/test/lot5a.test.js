import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let klassId;
const createdIds = [];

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
});

afterAll(async () => {
  // Hard delete des créneaux créés pour ne pas polluer dev.db (convention admin.test.js).
  if (createdIds.length) {
    const { prisma } = await import("../src/prisma.js");
    for (const id of createdIds) {
      await prisma.scheduleSlot.delete({ where: { id } }).catch(() => {});
    }
  }
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

// ─────────────────────────────────────────────────────────────────────────────
// CRUD
// ─────────────────────────────────────────────────────────────────────────────

describe("lot5a — horaire CRUD", () => {
  it("GET schedule (auth) → 200, tableau", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/schedule`, headers: auth() });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json())).toBe(true);
  });

  it("GET schedule sans token → 401", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/schedule` });
    expect(res.statusCode).toBe(401);
  });

  it("POST crée un créneau → 201", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/schedule`,
      headers: auth(),
      payload: { weekday: 1, startTime: "09:00", endTime: "09:50" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.id).toBeTruthy();
    expect(body.weekday).toBe(1);
    expect(body.startTime).toBe("09:00");
    expect(body.endTime).toBe("09:50");
    createdIds.push(body.id);
  });

  it("POST sans token → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/schedule`,
      payload: { weekday: 2, startTime: "10:00" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("le créneau créé apparaît dans GET, trié", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/schedule`, headers: auth() });
    const list = res.json();
    expect(list.some((s) => createdIds.includes(s.id))).toBe(true);
    // tri par weekday croissant
    for (let i = 1; i < list.length; i++) {
      expect(list[i].weekday).toBeGreaterThanOrEqual(list[i - 1].weekday);
    }
  });

  it("PUT modifie un créneau → 200", async () => {
    const id = createdIds[0];
    const res = await app.inject({
      method: "PUT",
      url: `/api/schedule/${id}`,
      headers: auth(),
      payload: { startTime: "08:30", endTime: "09:20" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().startTime).toBe("08:30");
    expect(res.json().endTime).toBe("09:20");
  });

  it("PUT endTime=null vide l'heure de fin", async () => {
    const id = createdIds[0];
    const res = await app.inject({
      method: "PUT",
      url: `/api/schedule/${id}`,
      headers: auth(),
      payload: { endTime: null },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().endTime).toBeNull();
  });

  it("DELETE supprime le créneau → 200 puis absent du GET", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/schedule`,
      headers: auth(),
      payload: { weekday: 3, startTime: "14:00" },
    });
    const id = res.json().id;

    const del = await app.inject({ method: "DELETE", url: `/api/schedule/${id}`, headers: auth() });
    expect(del.statusCode).toBe(200);
    expect(del.json().deleted).toBe(true);

    const list = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/schedule`, headers: auth() })).json();
    expect(list.some((s) => s.id === id)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

describe("lot5a — validation", () => {
  const post = (payload) =>
    app.inject({ method: "POST", url: `/api/classes/${klassId}/schedule`, headers: auth(), payload });

  it("weekday hors 1..7 → 400", async () => {
    expect((await post({ weekday: 0, startTime: "09:00" })).statusCode).toBe(400);
    expect((await post({ weekday: 8, startTime: "09:00" })).statusCode).toBe(400);
  });

  it("startTime mal formé → 400", async () => {
    expect((await post({ weekday: 1, startTime: "9h" })).statusCode).toBe(400);
    expect((await post({ weekday: 1, startTime: "25:00" })).statusCode).toBe(400);
    expect((await post({ weekday: 1, startTime: "09:60" })).statusCode).toBe(400);
  });

  it("champs requis manquants → 400", async () => {
    expect((await post({ startTime: "09:00" })).statusCode).toBe(400);
    expect((await post({ weekday: 1 })).statusCode).toBe(400);
  });

  it("endTime ≤ startTime → 400", async () => {
    expect((await post({ weekday: 1, startTime: "10:00", endTime: "09:00" })).statusCode).toBe(400);
    expect((await post({ weekday: 1, startTime: "10:00", endTime: "10:00" })).statusCode).toBe(400);
  });

  it("classe inexistante → 404", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/999999/schedule`,
      headers: auth(),
      payload: { weekday: 1, startTime: "09:00" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("PUT créneau inexistant → 404", async () => {
    const res = await app.inject({
      method: "PUT",
      url: `/api/schedule/999999`,
      headers: auth(),
      payload: { startTime: "09:00" },
    });
    expect(res.statusCode).toBe(404);
  });
});
