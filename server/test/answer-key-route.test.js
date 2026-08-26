import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";

let app;
let token;
let evalId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token; // titulaire (écriture autorisée)
  const ev = await prisma.evaluation.findFirst();
  evalId = ev.id;
});
afterAll(async () => {
  await prisma.evaluationQuestion.deleteMany({ where: { evaluationId: evalId } });
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("PUT/GET /api/evaluations/:id/answer-key", () => {
  it("401 sans token", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/evaluations/${evalId}/answer-key`, payload: { questions: [] } });
    expect(res.statusCode).toBe(401);
  });

  it("404 pour une évaluation inexistante", async () => {
    const res = await app.inject({ method: "GET", url: `/api/evaluations/999999/answer-key`, headers: auth() });
    expect(res.statusCode).toBe(404);
  });

  it("400 si type invalide", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/evaluations/${evalId}/answer-key`, headers: auth(), payload: { questions: [{ type: "xxx", points: 1 }] } });
    expect(res.statusCode).toBe(400);
  });

  it("400 si question fermée sans réponse acceptée", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/evaluations/${evalId}/answer-key`, headers: auth(), payload: { questions: [{ type: "closed", points: 1, accepted: [] }] } });
    expect(res.statusCode).toBe(400);
  });

  it("PUT puis GET : round-trip du corrigé", async () => {
    const put = await app.inject({
      method: "PUT", url: `/api/evaluations/${evalId}/answer-key`, headers: auth(),
      payload: { questions: [
        { type: "closed", prompt: "Q1", points: 2, accepted: ["huis"], tolerance: 0.85 },
        { type: "open", prompt: "Q2", points: 4, keywords: ["zee"] },
      ] },
    });
    expect(put.statusCode).toBe(200);
    expect(put.json().saved).toBe(2);

    const get = await app.inject({ method: "GET", url: `/api/evaluations/${evalId}/answer-key`, headers: auth() });
    expect(get.statusCode).toBe(200);
    const qs = get.json();
    expect(qs).toHaveLength(2);
    expect(qs[0]).toMatchObject({ type: "closed", points: 2 });
    expect(qs[0].accepted).toEqual(["huis"]);
    expect(qs[1].keywords).toEqual(["zee"]);
  });
});
