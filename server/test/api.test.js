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

describe("lecture", () => {
  let token;
  let klassId;
  beforeAll(async () => {
    token = (await login()).json().token;
  });
  const auth = () => ({ authorization: `Bearer ${token}` });

  it("GET /api/classes renvoie la classe 3e B avec effectif", async () => {
    const res = await app.inject({ method: "GET", url: "/api/classes", headers: auth() });
    expect(res.statusCode).toBe(200);
    const classes = res.json();
    const b = classes.find((c) => c.nom === "3e B");
    expect(b).toBeTruthy();
    expect(b.effectif).toBe(18);
    expect(b.subjects.length).toBeGreaterThan(0);
    klassId = b.id;
  });

  it("GET /api/classes/:id/students renvoie 18 élèves avec moyenne calculée", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/students?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const students = res.json();
    expect(students.length).toBe(18);
    for (const s of students) {
      expect(typeof s.moy).toBe("number");
      expect(s.moy).toBeGreaterThanOrEqual(0);
      expect(s.moy).toBeLessThanOrEqual(10);
      expect(Array.isArray(s.amenagements)).toBe(true);
    }
  });

  it("GET /api/students/:id renvoie résultats par matière et comportement", async () => {
    const list = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/students?period=P2`, headers: auth() })).json();
    const focus = list.find((s) => s.focus) || list[0];
    const res = await app.inject({ method: "GET", url: `/api/students/${focus.id}?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.results.length).toBe(8); // 8 matières
    expect(typeof body.moy).toBe("number");
    for (const r of body.results) {
      expect(r.subject.nom).toBeTruthy();
    }
  });

  it("GET /api/students/:id/bulletin renvoie lacunes et moyenne", async () => {
    const list = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/students?period=P2`, headers: auth() })).json();
    const res = await app.inject({ method: "GET", url: `/api/students/${list[0].id}/bulletin?period=P2`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.results)).toBe(true);
    expect(Array.isArray(body.lacunes)).toBe(true);
    expect(body.lacunes.length).toBeGreaterThan(0); // Pythagore + stats non couverts
  });

  it("GET /api/subjects exige un token", async () => {
    const res = await app.inject({ method: "GET", url: "/api/subjects" });
    expect(res.statusCode).toBe(401);
  });
});
