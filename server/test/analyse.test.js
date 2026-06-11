import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let klassId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  // Login
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token;

  // Find 3e B class id
  const classesRes = await app.inject({
    method: "GET",
    url: "/api/classes",
    headers: { authorization: `Bearer ${token}` },
  });
  const classes = classesRes.json();
  klassId = classes.find((c) => c.nom === "3e B").id;
});

afterAll(async () => {
  await app.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

describe("GET /api/classes/:id/analyse", () => {
  it("200 — renvoie une réponse valide pour 3e B / P2", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/analyse?period=P2`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();

    // moyClasse is a number in 0..10
    expect(typeof body.moyClasse).toBe("number");
    expect(body.moyClasse).toBeGreaterThanOrEqual(0);
    expect(body.moyClasse).toBeLessThanOrEqual(10);

    // total === 18
    expect(body.total).toBe(18);
  });

  it("distribution — 6 buckets, sum === 18", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/analyse?period=P2`,
      headers: auth(),
    });
    const body = res.json();
    expect(body.distribution).toHaveLength(6);
    const sum = body.distribution.reduce((acc, b) => acc + b.n, 0);
    expect(sum).toBe(18);
  });

  it("parMatiere — 8 active subjects, each has subject.nom", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/analyse?period=P2`,
      headers: auth(),
    });
    const body = res.json();
    expect(body.parMatiere).toHaveLength(8);
    for (const pm of body.parMatiere) {
      expect(pm.subject.nom).toBeTruthy();
    }
  });

  it("enDiff — every entry has moy < 6", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/analyse?period=P2`,
      headers: auth(),
    });
    const body = res.json();
    expect(Array.isArray(body.enDiff)).toBe(true);
    for (const s of body.enDiff) {
      expect(s.moy).toBeLessThan(6);
    }
  });

  it("lacunesCount >= 1", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/analyse?period=P2`,
      headers: auth(),
    });
    const body = res.json();
    expect(typeof body.lacunesCount).toBe("number");
    expect(body.lacunesCount).toBeGreaterThanOrEqual(1);
  });

  it("sans token → 401", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/analyse?period=P2`,
    });
    expect(res.statusCode).toBe(401);
  });

  it("id non entier → 400", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/classes/abc/analyse?period=P2",
      headers: auth(),
    });
    expect(res.statusCode).toBe(400);
  });
});
