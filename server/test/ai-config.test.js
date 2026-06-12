import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  token = (await app.inject({
    method: "POST", url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  })).json().token;
});

afterAll(async () => {
  // Supprime la config IA pour ne pas affecter les autres tests (remark 503).
  const { prisma } = await import("../src/prisma.js");
  await prisma.aiConfig.deleteMany({});
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

describe("config IA — fournisseur + clé", () => {
  it("GET par défaut : anthropic, sans clé", async () => {
    const res = await app.inject({ method: "GET", url: "/api/admin/ai-config", headers: auth() });
    expect(res.statusCode).toBe(200);
    const c = res.json();
    expect(c.provider).toBe("anthropic");
    expect(c.hasKey).toBe(false);
    expect(c.apiKey).toBeUndefined(); // jamais renvoyée
  });

  it("PUT enregistre fournisseur + clé (masquée) sans la divulguer", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/admin/ai-config", headers: auth(),
      payload: { provider: "gemini", model: "gemini-2.0-flash", enabled: true, apiKey: "SECRET-abcd1234" },
    });
    expect(res.statusCode).toBe(200);
    const c = res.json();
    expect(c.provider).toBe("gemini");
    expect(c.model).toBe("gemini-2.0-flash");
    expect(c.enabled).toBe(true);
    expect(c.hasKey).toBe(true);
    expect(c.keyHint).toBe("••••1234");
    expect(JSON.stringify(c)).not.toContain("SECRET-abcd1234"); // la clé brute ne fuit pas
  });

  it("PUT sans apiKey conserve la clé existante", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/admin/ai-config", headers: auth(),
      payload: { provider: "anthropic", model: "claude-haiku-4-5" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().hasKey).toBe(true);
    expect(res.json().provider).toBe("anthropic");
  });

  it("provider invalide → 400", async () => {
    const res = await app.inject({ method: "PUT", url: "/api/admin/ai-config", headers: auth(), payload: { provider: "openai" } });
    expect(res.statusCode).toBe(400);
  });

  it("clearKey=true retire la clé", async () => {
    const res = await app.inject({ method: "PUT", url: "/api/admin/ai-config", headers: auth(), payload: { clearKey: true } });
    expect(res.statusCode).toBe(200);
    expect(res.json().hasKey).toBe(false);
  });

  it("GET sans admin (titulaire non-admin) → 403", async () => {
    const marcToken = (await app.inject({
      method: "POST", url: "/api/auth/login",
      payload: { email: "marc.denis@carnet.be", password: "carnet2026" },
    })).json().token;
    const res = await app.inject({ method: "GET", url: "/api/admin/ai-config", headers: auth(marcToken) });
    expect(res.statusCode).toBe(403);
  });
});
