import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});

async function login(email = "camille.lambert@carnet.be", password = "carnet2026") {
  const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password } });
  return res;
}

describe("auth", () => {
  it("login réussi renvoie un token et l'utilisateur", async () => {
    const res = await login();
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.token).toBeTruthy();
    expect(body.user.email).toBe("camille.lambert@carnet.be");
    expect(body.user.passwordHash).toBeUndefined();
  });

  it("login échoué renvoie 401", async () => {
    const res = await login("camille.lambert@carnet.be", "mauvais");
    expect(res.statusCode).toBe(401);
  });

  it("GET /api/auth/me sans token renvoie 401", async () => {
    const res = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(res.statusCode).toBe(401);
  });

  it("GET /api/auth/me avec token renvoie l'utilisateur", async () => {
    const token = (await login()).json().token;
    const res = await app.inject({ method: "GET", url: "/api/auth/me", headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json().email).toBe("camille.lambert@carnet.be");
  });
});
