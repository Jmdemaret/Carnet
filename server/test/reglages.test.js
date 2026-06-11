import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let originals = [];

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  token = (await app.inject({
    method: "POST", url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  })).json().token;
  originals = (await app.inject({ method: "GET", url: "/api/admin/periods", headers: auth() })).json();
});

afterAll(async () => {
  // Restaure toutes les périodes dans leur état initial.
  for (const p of originals) {
    await app.inject({
      method: "PUT", url: `/api/admin/periods/${p.code}`, headers: auth(),
      payload: { label: p.label, debut: p.debut, fin: p.fin, anneeScolaire: p.anneeScolaire, courante: false },
    });
  }
  const cur = originals.find((p) => p.courante);
  if (cur) await app.inject({ method: "PUT", url: `/api/admin/periods/${cur.code}`, headers: auth(), payload: { courante: true } });
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

describe("réglages — périodes éditables", () => {
  it("GET /admin/periods renvoie les périodes complètes", async () => {
    const res = await app.inject({ method: "GET", url: "/api/admin/periods", headers: auth() });
    expect(res.statusCode).toBe(200);
    const periods = res.json();
    expect(periods.length).toBeGreaterThanOrEqual(3);
    const p = periods[0];
    expect(p).toHaveProperty("code");
    expect(p).toHaveProperty("debut");
    expect(p).toHaveProperty("fin");
    expect(p).toHaveProperty("anneeScolaire");
  });

  it("PUT modifie le libellé d'une période", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/admin/periods/P3", headers: auth(),
      payload: { label: "Troisième période" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().label).toBe("Troisième période");
  });

  it("PUT modifie les dates", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/admin/periods/P3", headers: auth(),
      payload: { debut: "2026-03-20", fin: "2026-06-30" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().debut.slice(0, 10)).toBe("2026-03-20");
  });

  it("début ≥ fin → 400", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/admin/periods/P3", headers: auth(),
      payload: { debut: "2026-06-30", fin: "2026-03-20" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("courante=true → une seule période courante", async () => {
    const res = await app.inject({
      method: "PUT", url: "/api/admin/periods/P3", headers: auth(),
      payload: { courante: true },
    });
    expect(res.statusCode).toBe(200);
    const periods = (await app.inject({ method: "GET", url: "/api/admin/periods", headers: auth() })).json();
    const courantes = periods.filter((p) => p.courante);
    expect(courantes.length).toBe(1);
    expect(courantes[0].code).toBe("P3");
  });

  it("période inexistante → 404", async () => {
    const res = await app.inject({ method: "PUT", url: "/api/admin/periods/ZZ", headers: auth(), payload: { label: "X" } });
    expect(res.statusCode).toBe(404);
  });

  it("label vide → 400", async () => {
    const res = await app.inject({ method: "PUT", url: "/api/admin/periods/P3", headers: auth(), payload: { label: "  " } });
    expect(res.statusCode).toBe(400);
  });
});
