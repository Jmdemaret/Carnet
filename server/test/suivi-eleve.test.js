import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let studentId;
let troubleCode;
let origTroubles = [];
let origStyle = "";
const createdBehaviorIds = [];

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  token = (await app.inject({
    method: "POST", url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  })).json().token;

  const classes = (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json();
  const klassId = classes.find((c) => c.nom === "3e B").id;
  const students = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/students`, headers: auth() })).json();
  studentId = students[0].id;

  const troubles = (await app.inject({ method: "GET", url: "/api/admin/troubles", headers: auth() })).json();
  troubleCode = troubles[0].code;

  const detail = (await app.inject({ method: "GET", url: `/api/students/${studentId}`, headers: auth() })).json();
  origTroubles = detail.amenagements.map((a) => a.code);
  origStyle = detail.style;
});

afterAll(async () => {
  for (const id of createdBehaviorIds) await app.inject({ method: "DELETE", url: `/api/behavior/${id}`, headers: auth() });
  // Restaure l'élève dans son état initial
  await app.inject({ method: "PUT", url: `/api/admin/students/${studentId}`, headers: auth(), payload: { troubles: origTroubles, style: origStyle } });
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

// ─────────────────────────────────────────────────────────────────────────────
// Comportement : CRUD
// ─────────────────────────────────────────────────────────────────────────────

describe("suivi élève — comportement CRUD", () => {
  it("POST une note → 201 et apparaît dans la fiche élève", async () => {
    const res = await app.inject({
      method: "POST", url: `/api/students/${studentId}/behavior`, headers: auth(),
      payload: { date: "2026-01-15", type: "pos", motif: "Participation active", note: "Très impliqué en classe" },
    });
    expect(res.statusCode).toBe(201);
    const entry = res.json();
    createdBehaviorIds.push(entry.id);

    const detail = (await app.inject({ method: "GET", url: `/api/students/${studentId}`, headers: auth() })).json();
    const found = detail.comportement.find((c) => c.id === entry.id);
    expect(found).toBeTruthy();
    expect(found.motif).toBe("Participation active");
    expect(found.type).toBe("pos");
  });

  it("PUT modifie la note → 200", async () => {
    const id = createdBehaviorIds[0];
    const res = await app.inject({
      method: "PUT", url: `/api/behavior/${id}`, headers: auth(),
      payload: { motif: "Aide ses camarades", type: "pos" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().motif).toBe("Aide ses camarades");
  });

  it("type invalide → 400", async () => {
    const res = await app.inject({
      method: "POST", url: `/api/students/${studentId}/behavior`, headers: auth(),
      payload: { date: "2026-01-15", type: "super", motif: "X" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("motif manquant → 400", async () => {
    const res = await app.inject({
      method: "POST", url: `/api/students/${studentId}/behavior`, headers: auth(),
      payload: { date: "2026-01-15", type: "neg" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("élève inexistant → 404", async () => {
    const res = await app.inject({
      method: "POST", url: `/api/students/999999/behavior`, headers: auth(),
      payload: { date: "2026-01-15", type: "pos", motif: "X" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("DELETE → 200 puis absente de la fiche", async () => {
    const id = createdBehaviorIds[0];
    const del = await app.inject({ method: "DELETE", url: `/api/behavior/${id}`, headers: auth() });
    expect(del.statusCode).toBe(200);
    createdBehaviorIds.shift();
    const detail = (await app.inject({ method: "GET", url: `/api/students/${studentId}`, headers: auth() })).json();
    expect(detail.comportement.some((c) => c.id === id)).toBe(false);
  });

  it("DELETE inexistante → 404", async () => {
    const res = await app.inject({ method: "DELETE", url: `/api/behavior/999999`, headers: auth() });
    expect(res.statusCode).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Profil & aménagements par élève
// ─────────────────────────────────────────────────────────────────────────────

describe("suivi élève — profil & aménagements", () => {
  it("PUT troubles → l'élève reçoit l'aménagement", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/admin/students/${studentId}`, headers: auth(),
      payload: { troubles: [troubleCode] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().amenagements.map((a) => a.code)).toContain(troubleCode);

    const detail = (await app.inject({ method: "GET", url: `/api/students/${studentId}`, headers: auth() })).json();
    expect(detail.amenagements.map((a) => a.code)).toContain(troubleCode);
  });

  it("PUT troubles=[] → vide les aménagements", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/admin/students/${studentId}`, headers: auth(),
      payload: { troubles: [] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().amenagements.length).toBe(0);
  });

  it("PUT troubles avec code inconnu → ignoré (aucun aménagement)", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/admin/students/${studentId}`, headers: auth(),
      payload: { troubles: ["___inexistant___"] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().amenagements.length).toBe(0);
  });

  it("PUT style → met à jour le profil", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/admin/students/${studentId}`, headers: auth(),
      payload: { style: "Visuel" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().style).toBe("Visuel");
  });

  it("PUT élève inexistant → 404", async () => {
    const res = await app.inject({
      method: "PUT", url: `/api/admin/students/999999`, headers: auth(),
      payload: { style: "X" },
    });
    expect(res.statusCode).toBe(404);
  });
});
