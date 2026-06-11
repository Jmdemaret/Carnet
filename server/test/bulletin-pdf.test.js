import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let studentId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  // Login
  const loginRes = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = loginRes.json().token;

  // Find a real student via /api/classes → /api/classes/:id/students
  const classesRes = await app.inject({
    method: "GET",
    url: "/api/classes",
    headers: { authorization: `Bearer ${token}` },
  });
  const classes = classesRes.json();
  const klass = classes[0];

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

const auth = () => ({ authorization: `Bearer ${token}` });

describe("GET /api/students/:id/bulletin/pdf", () => {
  it("renvoie 200 et un PDF valide", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/students/${studentId}/bulletin/pdf?period=P2`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    expect(res.headers["content-disposition"]).toContain("attachment");
    expect(res.headers["content-disposition"]).toContain(".pdf");
    expect(res.rawPayload.slice(0, 4).toString()).toBe("%PDF");
  });

  it("?remarks=1 renvoie aussi 200 et un PDF valide", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/students/${studentId}/bulletin/pdf?period=P2&remarks=1`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    expect(res.rawPayload.slice(0, 4).toString()).toBe("%PDF");
  });

  it("sans token renvoie 401", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/students/${studentId}/bulletin/pdf?period=P2`,
    });
    expect(res.statusCode).toBe(401);
  });

  it("élève inconnu (id=999999) renvoie 404", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/students/999999/bulletin/pdf?period=P2",
      headers: auth(),
    });
    expect(res.statusCode).toBe(404);
  });
});
