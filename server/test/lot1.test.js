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

const auth = (t) => ({ authorization: `Bearer ${t}` });

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

async function loginAs(email, password = "carnet2026") {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email, password },
  });
  return res.json().token;
}

// ──────────────────────────────────────────────
// 1. isAdmin in JWT / GET /api/auth/me
// ──────────────────────────────────────────────

describe("lot1 — isAdmin dans le JWT", () => {
  it("Camille Lambert a isAdmin === true dans /api/auth/me", async () => {
    const token = await loginAs("camille.lambert@carnet.be");
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: auth(token),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.isAdmin).toBe(true);
    expect(body.email).toBe("camille.lambert@carnet.be");
  });

  it("Marc Denis (titulaire non-admin) a isAdmin === false", async () => {
    const token = await loginAs("marc.denis@carnet.be");
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: auth(token),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().isAdmin).toBe(false);
  });
});

// ──────────────────────────────────────────────
// 2. requireAdmin guard
// ──────────────────────────────────────────────

describe("lot1 — requireAdmin guard", () => {
  let camilleToken;
  let klassId;

  beforeAll(async () => {
    camilleToken = await loginAs("camille.lambert@carnet.be");
    // Get the 3e B class id
    const classes = (await app.inject({ method: "GET", url: "/api/admin/classes", headers: auth(camilleToken) })).json();
    const b = classes.find((c) => c.nom === "3e B");
    klassId = b?.id;
  });

  it("Camille (isAdmin) peut POST /api/admin/classes/:id/students", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students`,
      headers: auth(camilleToken),
      payload: { prenom: "Test", nom: "Admin" },
    });
    expect(res.statusCode).toBe(201);
    // cleanup
    const studentId = res.json().id;
    await app.inject({ method: "DELETE", url: `/api/admin/students/${studentId}`, headers: auth(camilleToken) });
  });

  it("jeton de non-admin avec isAdmin:true forgé → 403 (la base fait foi, pas le jeton)", async () => {
    // Marc Denis n'est pas admin en base : forger isAdmin:true ne doit rien donner.
    const users = (await app.inject({ method: "GET", url: "/api/admin/users", headers: auth(camilleToken) })).json();
    const marc = users.find((u) => u.email === "marc.denis@carnet.be");
    const forgedToken = app.jwt.sign({
      id: marc.id,
      role: "titulaire",
      isAdmin: true,
      scope: "x",
      nom: "X",
      email: "x@x",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students`,
      headers: auth(forgedToken),
      payload: { prenom: "Fake", nom: "User" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("jeton pour un id inexistant → 401", async () => {
    const forgedToken = app.jwt.sign({ id: 999999, role: "titulaire", isAdmin: true, scope: "x", nom: "X", email: "x@x" });
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students`,
      headers: auth(forgedToken),
      payload: { prenom: "Fake", nom: "User" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("sans token → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students`,
      payload: { prenom: "Anon", nom: "User" },
    });
    expect(res.statusCode).toBe(401);
  });
});

// ──────────────────────────────────────────────
// 3. Student CRUD
// ──────────────────────────────────────────────

describe("lot1 — student CRUD", () => {
  let camilleToken;
  let klassId;

  beforeAll(async () => {
    camilleToken = await loginAs("camille.lambert@carnet.be");
    const classes = (await app.inject({ method: "GET", url: "/api/admin/classes", headers: auth(camilleToken) })).json();
    const b = classes.find((c) => c.nom === "3e B");
    klassId = b?.id;
  });

  it("POST /bulk parse correctement 'Dupont, Marie' et 'Jean Lemaire'", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students/bulk`,
      headers: auth(camilleToken),
      payload: { text: "Dupont, Marie\nJean Lemaire" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created.length).toBe(2);

    const marie = body.created.find((s) => s.prenom === "Marie");
    expect(marie).toBeTruthy();
    expect(marie.nom).toBe("Dupont");

    const jean = body.created.find((s) => s.prenom === "Jean");
    expect(jean).toBeTruthy();
    expect(jean.nom).toBe("Lemaire");

    // DELETE first student
    const firstId = body.created[0].id;
    const del = await app.inject({
      method: "DELETE",
      url: `/api/admin/students/${firstId}`,
      headers: auth(camilleToken),
    });
    expect(del.statusCode).toBe(200);
    expect(del.json().deleted).toBe(firstId);

    // Verify gone from GET /api/classes/:id/students
    const students = (await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/students`,
      headers: auth(camilleToken),
    })).json();
    expect(students.some((s) => s.id === firstId)).toBe(false);

    // cleanup second student
    const secondId = body.created[1].id;
    await app.inject({ method: "DELETE", url: `/api/admin/students/${secondId}`, headers: auth(camilleToken) });
  });

  it("POST /bulk skips empty lines", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students/bulk`,
      headers: auth(camilleToken),
      payload: { text: "Alice Martin\n\n   \nBob, Test" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created.length).toBe(2);
    expect(body.skipped).toBeGreaterThanOrEqual(2); // 2 empty/whitespace lines

    // cleanup
    for (const s of body.created) {
      await app.inject({ method: "DELETE", url: `/api/admin/students/${s.id}`, headers: auth(camilleToken) });
    }
  });

  it("POST student 400 si prenom manquant", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students`,
      headers: auth(camilleToken),
      payload: { nom: "Durand" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("POST student 404 si classe inexistante", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/classes/999999/students",
      headers: auth(camilleToken),
      payload: { prenom: "Test", nom: "Test" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("PUT student modifie prenom/nom/style", async () => {
    // create a student first
    const created = (await app.inject({
      method: "POST",
      url: `/api/admin/classes/${klassId}/students`,
      headers: auth(camilleToken),
      payload: { prenom: "Ancien", nom: "Prénom" },
    })).json();

    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/students/${created.id}`,
      headers: auth(camilleToken),
      payload: { prenom: "Nouveau", style: "Visuel" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().prenom).toBe("Nouveau");
    expect(res.json().style).toBe("Visuel");

    // cleanup
    await app.inject({ method: "DELETE", url: `/api/admin/students/${created.id}`, headers: auth(camilleToken) });
  });
});

// ──────────────────────────────────────────────
// 4. Roles endpoint
// ──────────────────────────────────────────────

describe("lot1 — roles endpoint", () => {
  let camilleToken;

  beforeAll(async () => {
    camilleToken = await loginAs("camille.lambert@carnet.be");
  });

  it("GET /api/admin/roles renvoie les 4 rôles", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/roles",
      headers: auth(camilleToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBe(4);
    for (const r of body) {
      expect(typeof r.key).toBe("string");
      expect(typeof r.label).toBe("string");
      expect(typeof r.active).toBe("boolean");
    }
  });

  it("PUT /api/admin/roles/:key change active", async () => {
    const res = await app.inject({
      method: "PUT",
      url: "/api/admin/roles/educateur",
      headers: auth(camilleToken),
      payload: { active: false },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().active).toBe(false);

    // restore
    await app.inject({
      method: "PUT",
      url: "/api/admin/roles/educateur",
      headers: auth(camilleToken),
      payload: { active: true },
    });
  });

  it("PUT /api/admin/roles/inexistant → 404", async () => {
    const res = await app.inject({
      method: "PUT",
      url: "/api/admin/roles/inexistant",
      headers: auth(camilleToken),
      payload: { active: false },
    });
    expect(res.statusCode).toBe(404);
  });
});

// ──────────────────────────────────────────────
// 5. Role active enforcement via requireRole
// ──────────────────────────────────────────────

describe("lot1 — role active enforcement", () => {
  let camilleToken;
  let evalId;

  beforeAll(async () => {
    camilleToken = await loginAs("camille.lambert@carnet.be");

    // Find an eval in class 3e B
    const classes = (await app.inject({ method: "GET", url: "/api/admin/classes", headers: auth(camilleToken) })).json();
    const b = classes.find((c) => c.nom === "3e B");
    if (b) {
      const evals = (await app.inject({
        method: "GET",
        url: `/api/classes/${b.id}/evaluations?period=P2`,
        headers: auth(camilleToken),
      })).json();
      evalId = evals[0]?.id;
    }
  });

  it("désactiver le rôle 'titulaire' bloque requireRole, le réactiver le restaure", async () => {
    // Verify a PUT /api/evaluations/:id/grades works initially with Camille's token
    // (she is titulaire which is in the allowed roles)
    const before = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${evalId}/grades`,
      headers: auth(camilleToken),
      payload: { grades: [] },
    });
    // Should succeed (200) before deactivation
    expect(before.statusCode).toBe(200);

    // Disable titulaire role
    const disableRes = await app.inject({
      method: "PUT",
      url: "/api/admin/roles/titulaire",
      headers: auth(camilleToken),
      payload: { active: false },
    });
    expect(disableRes.statusCode).toBe(200);

    try {
      // Now the same call should return 403
      const blocked = await app.inject({
        method: "PUT",
        url: `/api/evaluations/${evalId}/grades`,
        headers: auth(camilleToken),
        payload: { grades: [] },
      });
      expect(blocked.statusCode).toBe(403);
    } finally {
      // Always restore
      await app.inject({
        method: "PUT",
        url: "/api/admin/roles/titulaire",
        headers: auth(camilleToken),
        payload: { active: true },
      });
    }

    // Confirm restored — should work again
    const after = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${evalId}/grades`,
      headers: auth(camilleToken),
      payload: { grades: [] },
    });
    expect(after.statusCode).toBe(200);
  });
});

// ──────────────────────────────────────────────
// 6. PUT /api/admin/users/:id accepts isAdmin
// ──────────────────────────────────────────────

describe("lot1 — user update isAdmin", () => {
  let camilleToken;

  beforeAll(async () => {
    camilleToken = await loginAs("camille.lambert@carnet.be");
  });

  it("PUT /api/admin/users/:id accepte isAdmin sans retourner passwordHash", async () => {
    const users = (await app.inject({ method: "GET", url: "/api/admin/users", headers: auth(camilleToken) })).json();
    const marc = users.find((u) => u.email === "marc.denis@carnet.be");
    expect(marc).toBeTruthy();
    expect(marc.isAdmin).toBe(false);

    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/users/${marc.id}`,
      headers: auth(camilleToken),
      payload: { isAdmin: true },
    });
    expect(res.statusCode).toBe(200);
    const updated = res.json();
    expect(updated.isAdmin).toBe(true);
    expect(updated.passwordHash).toBeUndefined();

    // restore
    await app.inject({
      method: "PUT",
      url: `/api/admin/users/${marc.id}`,
      headers: auth(camilleToken),
      payload: { isAdmin: false },
    });
  });
});
