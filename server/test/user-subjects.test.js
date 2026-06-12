import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

describe("Utilisateurs — édition du profil + matières couvertes", () => {
  let app, token, userId, subA, subB;
  beforeAll(async () => {
    app = buildApp();
    await app.ready();
    token = (await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "camille.lambert@carnet.be", password: "carnet2026" } })).json().token;
    const subs = (await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })).json();
    subA = subs[0].id; subB = subs[1].id;
    userId = (await app.inject({ method: "GET", url: "/api/admin/users", headers: auth() })).json()[0].id;
  });
  afterAll(async () => { await app.close(); });
  const auth = () => ({ authorization: `Bearer ${token}` });
  const sorted = (a) => [...a].sort((x, y) => x - y);

  it("assigne plusieurs matières à un profil et les renvoie", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/admin/users/${userId}`, headers: auth(), payload: { subjectIds: [subA, subB] } });
    expect(res.statusCode).toBe(200);
    expect(sorted(res.json().subjectIds)).toEqual(sorted([subA, subB]));
    const list = (await app.inject({ method: "GET", url: "/api/admin/users", headers: auth() })).json();
    expect(sorted(list.find((u) => u.id === userId).subjectIds)).toEqual(sorted([subA, subB]));
  });

  it("remplace l'ensemble (pas d'accumulation)", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/admin/users/${userId}`, headers: auth(), payload: { subjectIds: [subA] } });
    expect(res.json().subjectIds).toEqual([subA]);
  });

  it("ignore les identifiants de matière invalides", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/admin/users/${userId}`, headers: auth(), payload: { subjectIds: [subA, 999999] } });
    expect(res.json().subjectIds).toEqual([subA]);
  });

  it("vide les matières avec un tableau vide", async () => {
    await app.inject({ method: "PUT", url: `/api/admin/users/${userId}`, headers: auth(), payload: { subjectIds: [] } });
    const list = (await app.inject({ method: "GET", url: "/api/admin/users", headers: auth() })).json();
    expect(list.find((u) => u.id === userId).subjectIds).toEqual([]);
  });

  it("édite le nom du profil", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/admin/users/${userId}`, headers: auth(), payload: { nom: "Profil Test" } });
    expect(res.statusCode).toBe(200);
    expect(res.json().nom).toBe("Profil Test");
  });

  it("refuse un nom vide", async () => {
    const res = await app.inject({ method: "PUT", url: `/api/admin/users/${userId}`, headers: auth(), payload: { nom: "  " } });
    expect(res.statusCode).toBe(400);
  });

  it("404 pour un utilisateur inexistant", async () => {
    const res = await app.inject({ method: "PUT", url: "/api/admin/users/999999", headers: auth(), payload: { nom: "X" } });
    expect(res.statusCode).toBe(404);
  });

  it("interdit l'édition à un non-admin", async () => {
    const marc = (await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "marc.denis@carnet.be", password: "carnet2026" } })).json().token;
    const res = await app.inject({ method: "PUT", url: `/api/admin/users/${userId}`, headers: { authorization: `Bearer ${marc}` }, payload: { nom: "Hack" } });
    expect(res.statusCode).toBe(403);
  });
});
