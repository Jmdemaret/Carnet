import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { subjectAverages } from "../src/services/grades.js";

let app;
let token;
let createdSubjectId;       // matière mutée par les tests PUT
const createdIds = [];      // toutes les matières créées, à supprimer en fin de suite

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token;
});

afterAll(async () => {
  // Hard delete des matières créées pour que les autres fichiers de test voient 8 matières
  // (même convention que admin.test.js — pas de route DELETE pour les matières).
  if (createdIds.length) {
    const { prisma } = await import("../src/prisma.js");
    for (const id of createdIds) {
      await prisma.subject.delete({ where: { id } }).catch(() => {});
    }
  }
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

// ─────────────────────────────────────────────────────────────────────────────
// Unit tests : subjectAverages avec certOnly
// ─────────────────────────────────────────────────────────────────────────────

describe("lot3b — subjectAverages certOnly (unité)", () => {
  it("certOnly=true → la pondérée vaut le certificatif seul (formatif ignoré)", () => {
    const grades = [
      { type: "form", note: 2, bareme: 10 }, // 2/10 → ignoré si certOnly
      { type: "cert", note: 8, bareme: 10 }, // 8/10
    ];
    const subject = { pondForm: 50, pondCert: 50, certOnly: true };
    const r = subjectAverages(grades, subject);
    expect(r.form).toBe(2); // toujours calculé pour l'affichage
    expect(r.cert).toBe(8);
    expect(r.pondere).toBe(8); // = cert, pas (2*50+8*50)/100 = 5
  });

  it("certOnly=false (défaut) → pondérée = moyenne pondérée classique", () => {
    const grades = [
      { type: "form", note: 2, bareme: 10 },
      { type: "cert", note: 8, bareme: 10 },
    ];
    const subject = { pondForm: 50, pondCert: 50, certOnly: false };
    const r = subjectAverages(grades, subject);
    expect(r.pondere).toBe(5); // (2*50 + 8*50)/100
  });

  it("certOnly=true sans aucune cote certificative → pondérée null (même si formatif présent)", () => {
    const grades = [
      { type: "form", note: 9, bareme: 10 },
    ];
    const subject = { pondForm: 50, pondCert: 50, certOnly: true };
    const r = subjectAverages(grades, subject);
    expect(r.form).toBe(9);
    expect(r.cert).toBeNull();
    expect(r.pondere).toBeNull();
  });

  it("certOnly=true honore les statuts d'absence sur le certificatif", () => {
    const grades = [
      { type: "cert", note: 10, bareme: 10, status: "note" },
      { type: "cert", note: null, bareme: 10, status: "abs_nonjust" }, // → 0
      { type: "cert", note: null, bareme: 10, status: "abs_just" },    // exclu
    ];
    const subject = { pondForm: 50, pondCert: 50, certOnly: true };
    const r = subjectAverages(grades, subject);
    expect(r.cert).toBe(5);    // (10 + 0) / 2
    expect(r.pondere).toBe(5);
  });

  it("certOnly absent du subject se comporte comme false (rétro-compat)", () => {
    const grades = [
      { type: "form", note: 4, bareme: 10 },
      { type: "cert", note: 8, bareme: 10 },
    ];
    const subject = { pondForm: 50, pondCert: 50 }; // pas de certOnly
    const r = subjectAverages(grades, subject);
    expect(r.pondere).toBe(6); // (4+8)/2 pondéré 50/50
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// API : admin POST / PUT certOnly
// ─────────────────────────────────────────────────────────────────────────────

describe("lot3b — admin matières certOnly (API)", () => {
  it("POST sans certOnly → matière créée avec certOnly=false", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      headers: auth(),
      payload: { nom: "Lot3b Test Matière", abbr: "L3B", hue: 200, pondForm: 40, pondCert: 60 },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    createdSubjectId = body.id;
    createdIds.push(body.id);
    expect(body.certOnly).toBe(false);
  });

  it("PUT certOnly=true → la matière passe en certificatif seulement", async () => {
    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/subjects/${createdSubjectId}`,
      headers: auth(),
      payload: { certOnly: true },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().certOnly).toBe(true);
  });

  it("PUT certOnly=false → retour au calcul pondéré", async () => {
    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/subjects/${createdSubjectId}`,
      headers: auth(),
      payload: { certOnly: false },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().certOnly).toBe(false);
  });

  it("POST avec certOnly=true → créée directement en certificatif seulement", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      headers: auth(),
      payload: { nom: "Lot3b Cert Only", abbr: "L3C", hue: 120, pondForm: 30, pondCert: 70, certOnly: true },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.certOnly).toBe(true);
    createdIds.push(body.id); // supprimée en fin de suite
  });
});
