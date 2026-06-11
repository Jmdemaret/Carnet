import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { buildRemarkPrompt, SYSTEM_PROMPT } from "../src/services/remark.js";

// ── Unit tests (pure functions) ──────────────────────────────────────────────

describe("buildRemarkPrompt (pure)", () => {
  const sampleCtx = {
    prenom: "Alice",
    nom: "Dupont",
    klass: "3e B",
    period: "P2",
    moy: 6.8,
    results: [
      { subject: "Mathématiques", form: 6.0, cert: 7.0, pondere: 6.5 },
      { subject: "Français",      form: 7.5, cert: 8.0, pondere: 7.8 },
    ],
    best: "Français",
    weakest: "Mathématiques",
    amenagements: [],
    comportement: [],
  };

  it("contient le prénom de l'élève", () => {
    const prompt = buildRemarkPrompt(sampleCtx);
    expect(prompt).toContain("Alice");
  });

  it("contient la moyenne", () => {
    const prompt = buildRemarkPrompt(sampleCtx);
    expect(prompt).toContain("6.8");
  });

  it("contient au moins un nom de matière", () => {
    const prompt = buildRemarkPrompt(sampleCtx);
    expect(prompt).toContain("Mathématiques");
  });

  it("contient le point fort", () => {
    const prompt = buildRemarkPrompt(sampleCtx);
    expect(prompt).toContain("Français");
  });

  it("inclut les aménagements quand présents", () => {
    const ctx = { ...sampleCtx, amenagements: ["Tiers-temps", "Usage calculatrice"] };
    const prompt = buildRemarkPrompt(ctx);
    expect(prompt).toContain("Tiers-temps");
  });

  it("inclut le comportement quand présent", () => {
    const ctx = {
      ...sampleCtx,
      comportement: [{ type: "retard", motif: "arrivée tardive", matiere: "Physique" }],
    };
    const prompt = buildRemarkPrompt(ctx);
    expect(prompt).toContain("retard");
  });
});

describe("SYSTEM_PROMPT", () => {
  it("est une chaîne non vide", () => {
    expect(typeof SYSTEM_PROMPT).toBe("string");
    expect(SYSTEM_PROMPT.length).toBeGreaterThan(0);
  });

  it("mentionne la validation (proposition à relire)", () => {
    // The system prompt states the remark is a proposal the teacher will validate.
    // We check loosely for a word root related to "valid".
    expect(SYSTEM_PROMPT.toLowerCase()).toMatch(/valid/);
  });
});

// ── Endpoint tests ───────────────────────────────────────────────────────────

let app;
let token;
let studentId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  // Login as camille.lambert (titulaire)
  const loginRes = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = loginRes.json().token;

  // Find a real student id via /api/classes → /api/classes/:id/students
  const classesRes = await app.inject({
    method: "GET",
    url: "/api/classes",
    headers: { authorization: `Bearer ${token}` },
  });
  const classes = classesRes.json();
  const klass = classes.find((c) => c.nom === "3e B");

  const studentsRes = await app.inject({
    method: "GET",
    url: `/api/classes/${klass.id}/students?period=P2`,
    headers: { authorization: `Bearer ${token}` },
  });
  studentId = studentsRes.json()[0].id;
});

afterAll(async () => {
  await app.close();
});

describe("POST /api/students/:id/bulletin/remark", () => {
  it("sans token → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/students/${studentId}/bulletin/remark?period=P2`,
    });
    expect(res.statusCode).toBe(401);
  });

  it("token educateur (rôle non autorisé) → 403", async () => {
    const educToken = app.jwt.sign({
      id: 999,
      role: "educateur",
      scope: "x",
      nom: "E",
      email: "e@e",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/students/${studentId}/bulletin/remark?period=P2`,
      headers: { authorization: `Bearer ${educToken}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it("id non entier → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/students/abc/bulletin/remark?period=P2",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(400);
  });

  it("engine=ia sans ANTHROPIC_API_KEY → 503", async () => {
    // With engine=ia the key guard applies; without key → 503
    const savedKey = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/students/${studentId}/bulletin/remark?period=P2&engine=ia`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(503);
      expect(res.json().error).toMatch(/ANTHROPIC_API_KEY/);
    } finally {
      // Always restore
      if (savedKey !== undefined) {
        process.env.ANTHROPIC_API_KEY = savedKey;
      }
    }
  });

  it("élève inconnu (id=999999) → 404", async () => {
    // 404 is now checked before the AI path regardless of engine,
    // so no key manipulation is needed.
    const res = await app.inject({
      method: "POST",
      url: "/api/students/999999/bulletin/remark?period=P2",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
  });
});
