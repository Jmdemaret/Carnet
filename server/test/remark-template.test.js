import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { buildTemplateRemark } from "../src/services/remark.js";

// ── Unit tests — pure function ───────────────────────────────────────────────

describe("buildTemplateRemark (pure)", () => {
  const ctxLow = {
    prenom: "Nora",
    moy: 5.2,
    tend: -0.5,
    best: "Sciences",
    weakest: "Mathématiques",
    hasAmen: true,
    comportementPos: 1,
    comportementNeg: 2,
  };

  const ctxHigh = {
    prenom: "Lucas",
    moy: 8.5,
    tend: 0.6,
    best: "Histoire",
    weakest: "Éducation physique",
    hasAmen: false,
    comportementPos: 3,
    comportementNeg: 0,
  };

  it("retourne une chaîne non vide", () => {
    expect(buildTemplateRemark(ctxLow)).toBeTruthy();
    expect(typeof buildTemplateRemark(ctxLow)).toBe("string");
  });

  it("contient le prénom de l'élève", () => {
    expect(buildTemplateRemark(ctxLow)).toContain("Nora");
  });

  it("contient la matière forte (best)", () => {
    expect(buildTemplateRemark(ctxLow)).toContain("sciences");
  });

  it("moy faible → mentionne un soutien ou période difficile", () => {
    const remark = buildTemplateRemark(ctxLow);
    expect(remark.toLowerCase()).toMatch(/irrégulier|difficile|soutien/);
  });

  it("moy haute → phrase positive (très bonne période)", () => {
    const remark = buildTemplateRemark(ctxHigh);
    expect(remark.toLowerCase()).toMatch(/très bonne|régulier et solide|satisfaisant/);
  });

  it("moy haute → phrase différente de la phrase moy faible", () => {
    const remarkLow = buildTemplateRemark(ctxLow);
    const remarkHigh = buildTemplateRemark(ctxHigh);
    expect(remarkLow).not.toBe(remarkHigh);
  });

  it("tend négatif → mentionne recul ou précédente", () => {
    const remark = buildTemplateRemark(ctxLow);
    expect(remark).toMatch(/recul|précédente/);
  });

  it("tend positif → mentionne progression", () => {
    const remark = buildTemplateRemark(ctxHigh);
    expect(remark).toContain("progression");
  });

  it("hasAmen → mentionne aménagements", () => {
    const remark = buildTemplateRemark(ctxLow);
    expect(remark.toLowerCase()).toContain("aménagements");
  });

  it("comportementNeg > comportementPos → rappel attitude", () => {
    const remark = buildTemplateRemark(ctxLow);
    expect(remark.toLowerCase()).toContain("attitude");
  });

  it("comportementPos > 0 et neg=0 → attitude positive", () => {
    const remark = buildTemplateRemark(ctxHigh);
    expect(remark.toLowerCase()).toContain("positive");
  });

  it("retourne 2 à 3 phrases (séparées par '. ')", () => {
    const remark = buildTemplateRemark(ctxLow);
    // Split on ". " and count non-empty fragments; the last sentence may not
    // end with ". " so we count full stops instead.
    const sentenceCount = (remark.match(/\./g) || []).length;
    expect(sentenceCount).toBeGreaterThanOrEqual(2);
    expect(sentenceCount).toBeLessThanOrEqual(5); // 2-3 sentences, each may have 1-2 dots
  });

  it("pas de double espace dans la sortie", () => {
    expect(buildTemplateRemark(ctxLow)).not.toMatch(/  /);
    expect(buildTemplateRemark(ctxHigh)).not.toMatch(/  /);
  });

  it("cas sans best ni weakest — retourne quand même une chaîne valide", () => {
    const remark = buildTemplateRemark({ ...ctxLow, best: null, weakest: null });
    expect(remark).toBeTruthy();
    expect(remark).toContain("Nora");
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

describe("POST /api/students/:id/bulletin/remark — engine=template (défaut)", () => {
  it("sans token → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/students/${studentId}/bulletin/remark?period=P2`,
    });
    expect(res.statusCode).toBe(401);
  });

  it("sans paramètre engine → 200 avec engine:'template', même sans ANTHROPIC_API_KEY", async () => {
    const savedKey = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/students/${studentId}/bulletin/remark?period=P2`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.engine).toBe("template");
      expect(typeof body.remark).toBe("string");
      expect(body.remark.length).toBeGreaterThan(0);
    } finally {
      if (savedKey !== undefined) {
        process.env.ANTHROPIC_API_KEY = savedKey;
      }
    }
  });

  it("engine=template explicite → 200 avec engine:'template'", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/students/${studentId}/bulletin/remark?period=P2&engine=template`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().engine).toBe("template");
  });

  it("engine=ia sans ANTHROPIC_API_KEY → 503", async () => {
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
      if (savedKey !== undefined) {
        process.env.ANTHROPIC_API_KEY = savedKey;
      }
    }
  });
});
