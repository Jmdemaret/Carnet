import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

// Vision SIMULÉE : le "nom lu" = le contenu base64 transmis (écho). Permet de
// tester tout le câblage de la route (auth, roster, rapprochement, réponse)
// sans dépendre d'Ollama.
vi.mock("../src/services/vision-ocr.js", () => ({
  extractFromImage: async (b64) => ({
    rawName: String(b64),
    total: 16,
    bareme: 20,
    sections: [],
    confidence: 0.9,
  }),
}));

import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";

let app;
let token;
let klassId;
let student;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token; // titulaire (autorisé en écriture)
  const klass = await prisma.klass.findFirst({ where: { nom: "3e B" } });
  klassId = klass.id;
  student = await prisma.student.findFirst({ where: { klassId } });
});
afterAll(async () => {
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("POST /api/classes/:id/injection/scan", () => {
  it("401 sans token", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/injection/scan`,
      payload: { copies: [{ filename: "a", imageBase64: "x" }] },
    });
    expect(res.statusCode).toBe(401);
  });

  it("400 si copies manquant", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/injection/scan`,
      headers: auth(),
      payload: {},
    });
    expect(res.statusCode).toBe(400);
  });

  it("404 pour une classe inexistante", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/999999/injection/scan`,
      headers: auth(),
      payload: { copies: [{ filename: "a", imageBase64: "x" }] },
    });
    expect(res.statusCode).toBe(404);
  });

  it("rapproche une copie au bon élève et signale l'inconnu", async () => {
    const copies = [
      { filename: "ok.jpg", imageBase64: `${student.prenom} ${student.nom}` },
      { filename: "x.jpg", imageBase64: "Zzz Onbekend Persoon" },
    ];
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/injection/scan`,
      headers: auth(),
      payload: { copies },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.summary.total).toBe(2);

    const okRow = body.rows.find((r) => r.filename === "ok.jpg");
    expect(okRow.status).toBe("matched");
    expect(okRow.studentId).toBe(student.id);
    expect(okRow.note).toBe(16);

    const xRow = body.rows.find((r) => r.filename === "x.jpg");
    expect(xRow.status).toBe("unmatched");
    expect(xRow.studentId).toBeNull();
    expect(xRow.candidates.length).toBeGreaterThan(0);
  });
});
