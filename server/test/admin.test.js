import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let dirToken;     // admin (Luis Garcia) — all mutations allowed
let titToken;     // admin (Camille Lambert) — reads + mutations (isAdmin)
let nonAdminToken; // titulaire non-admin (Marc Denis) — reads allowed, mutations 403

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  const dirRes = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "luis.garcia@carnet.be", password: "carnet2026" },
  });
  dirToken = dirRes.json().token;

  const titRes = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  titToken = titRes.json().token;

  const nonAdminRes = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "marc.denis@carnet.be", password: "carnet2026" },
  });
  nonAdminToken = nonAdminRes.json().token;
});

afterAll(async () => {
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t}` });

// ──────────────────────────────────────────────
// SUBJECTS
// ──────────────────────────────────────────────
describe("admin — subjects", () => {
  let createdId;

  afterAll(async () => {
    // Cleanup: ensure the created subject is deleted so other test files see 8 subjects
    if (createdId) {
      const { prisma } = await import("../src/prisma.js");
      await prisma.subject.delete({ where: { id: createdId } }).catch(() => {});
    }
  });

  it("titulaire peut lire les matières (GET 200)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/subjects",
      headers: auth(titToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    const s = body[0];
    expect(typeof s.active).toBe("boolean");
    expect(typeof s.pondForm).toBe("number");
    expect(typeof s.pondCert).toBe("number");
  });

  it("GET sans token → 401", async () => {
    const res = await app.inject({ method: "GET", url: "/api/admin/subjects" });
    expect(res.statusCode).toBe(401);
  });

  it("POST subject → créé, apparaît dans GET", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      headers: auth(dirToken),
      payload: { nom: "Éducation physique", abbr: "EP2", hue: 120, pondForm: 60, pondCert: 40 },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.id).toBeTruthy();
    expect(body.active).toBe(true);
    createdId = body.id;

    const list = (await app.inject({ method: "GET", url: "/api/admin/subjects", headers: auth(dirToken) })).json();
    expect(list.some((s) => s.id === createdId)).toBe(true);
  });

  it("POST subject pondForm+pondCert≠100 → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      headers: auth(dirToken),
      payload: { nom: "Test", abbr: "TT", hue: 0, pondForm: 50, pondCert: 60 },
    });
    expect(res.statusCode).toBe(400);
  });

  it("POST subject nom vide → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      headers: auth(dirToken),
      payload: { nom: "", abbr: "XX", hue: 0, pondForm: 50, pondCert: 50 },
    });
    expect(res.statusCode).toBe(400);
  });

  it("POST subject hue hors 0..360 → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      headers: auth(dirToken),
      payload: { nom: "Test", abbr: "TX", hue: 400, pondForm: 50, pondCert: 50 },
    });
    expect(res.statusCode).toBe(400);
  });

  it("PUT subject bascule active=false", async () => {
    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/subjects/${createdId}`,
      headers: auth(dirToken),
      payload: { active: false },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().active).toBe(false);

    // Vérifie que GET toujours retourne le sujet (incl inactive)
    const list = (await app.inject({ method: "GET", url: "/api/admin/subjects", headers: auth(dirToken) })).json();
    const found = list.find((s) => s.id === createdId);
    expect(found).toBeTruthy();
    expect(found.active).toBe(false);
  });

  it("DELETE subject créé (cleanup)", async () => {
    // import prisma directly to clean up since no DELETE route exists for subjects
    const { prisma } = await import("../src/prisma.js");
    await prisma.subject.delete({ where: { id: createdId } });
    const list = (await app.inject({ method: "GET", url: "/api/admin/subjects", headers: auth(dirToken) })).json();
    expect(list.some((s) => s.id === createdId)).toBe(false);
  });

  it("mutation par non-admin → 403", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      headers: auth(nonAdminToken),
      payload: { nom: "Test", abbr: "TX", hue: 0, pondForm: 50, pondCert: 50 },
    });
    expect(res.statusCode).toBe(403);
  });

  it("mutation sans token → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/subjects",
      payload: { nom: "Test", abbr: "TX", hue: 0, pondForm: 50, pondCert: 50 },
    });
    expect(res.statusCode).toBe(401);
  });
});

// ──────────────────────────────────────────────
// CLASSES
// ──────────────────────────────────────────────
describe("admin — classes", () => {
  let createdId;

  it("GET classes retourne id, nom, niveau, effectif, subjects[]", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/classes",
      headers: auth(titToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    const c = body[0];
    expect(typeof c.id).toBe("number");
    expect(typeof c.nom).toBe("string");
    expect(typeof c.effectif).toBe("number");
    expect(Array.isArray(c.subjects)).toBe(true);
    expect(typeof c.active).toBe("boolean");
  });

  it("POST classe → créée", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/classes",
      headers: auth(dirToken),
      payload: { nom: "4e A", niveau: "4e", anneeScolaire: "2025-2026" },
    });
    expect(res.statusCode).toBe(201);
    createdId = res.json().id;
    expect(createdId).toBeTruthy();
  });

  it("PUT classe bascule active", async () => {
    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/classes/${createdId}`,
      headers: auth(dirToken),
      payload: { active: false },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().active).toBe(false);
  });

  it("mutation classe par non-admin → 403", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/classes",
      headers: auth(nonAdminToken),
      payload: { nom: "5e A", niveau: "5e", anneeScolaire: "2025-2026" },
    });
    expect(res.statusCode).toBe(403);
  });
});

// ──────────────────────────────────────────────
// COMPETENCIES
// ──────────────────────────────────────────────
describe("admin — compétences", () => {
  let subjectId;
  let compId;

  beforeAll(async () => {
    const subjects = (await app.inject({ method: "GET", url: "/api/admin/subjects", headers: auth(dirToken) })).json();
    subjectId = subjects.find((s) => s.nom === "Mathématiques")?.id;
  });

  it("GET competencies (filtrées par matière)", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/admin/competencies?subjectId=${subjectId}`,
      headers: auth(titToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.every((c) => c.subjectId === subjectId)).toBe(true);
  });

  it("POST compétence → créée", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/competencies",
      headers: auth(dirToken),
      payload: { subjectId, theme: "Algèbre", comp: "Factoriser une expression" },
    });
    expect(res.statusCode).toBe(201);
    compId = res.json().id;
    expect(compId).toBeTruthy();
  });

  it("PUT compétence", async () => {
    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/competencies/${compId}`,
      headers: auth(dirToken),
      payload: { comp: "Factoriser une expression du second degré" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().comp).toBe("Factoriser une expression du second degré");
  });

  it("DELETE compétence → disparaît du GET", async () => {
    const del = await app.inject({
      method: "DELETE",
      url: `/api/admin/competencies/${compId}`,
      headers: auth(dirToken),
    });
    expect(del.statusCode).toBe(200);

    const list = (await app.inject({
      method: "GET",
      url: `/api/admin/competencies?subjectId=${subjectId}`,
      headers: auth(dirToken),
    })).json();
    expect(list.some((c) => c.id === compId)).toBe(false);
  });
});

// ──────────────────────────────────────────────
// BEHAVIOR MOTIFS
// ──────────────────────────────────────────────
describe("admin — motifs", () => {
  let motifId;

  it("GET motifs renvoie tableau avec category et label", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/motifs",
      headers: auth(titToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    expect(body[0].category).toBeTruthy();
    expect(body[0].label).toBeTruthy();
  });

  it("POST motif → créé", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/motifs",
      headers: auth(dirToken),
      payload: { category: "pos", label: "Créativité exemplaire" },
    });
    expect(res.statusCode).toBe(201);
    motifId = res.json().id;
    expect(motifId).toBeTruthy();
  });

  it("POST motif catégorie invalide → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/motifs",
      headers: auth(dirToken),
      payload: { category: "mauvais", label: "Test" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("PUT motif", async () => {
    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/motifs/${motifId}`,
      headers: auth(dirToken),
      payload: { label: "Créativité remarquable" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().label).toBe("Créativité remarquable");
  });

  it("DELETE motif → disparaît du GET", async () => {
    const del = await app.inject({
      method: "DELETE",
      url: `/api/admin/motifs/${motifId}`,
      headers: auth(dirToken),
    });
    expect(del.statusCode).toBe(200);

    const list = (await app.inject({ method: "GET", url: "/api/admin/motifs", headers: auth(dirToken) })).json();
    expect(list.some((m) => m.id === motifId)).toBe(false);
  });

  it("POST motif par non-admin → 403", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/motifs",
      headers: auth(nonAdminToken),
      payload: { category: "pos", label: "Test" },
    });
    expect(res.statusCode).toBe(403);
  });
});

// ──────────────────────────────────────────────
// STYLES
// ──────────────────────────────────────────────
describe("admin — styles", () => {
  let styleId;

  it("GET styles renvoie tableau {id, label}", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/styles",
      headers: auth(titToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    expect(typeof body[0].label).toBe("string");
  });

  it("POST style → créé", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/styles",
      headers: auth(dirToken),
      payload: { label: "Social/collaboratif" },
    });
    expect(res.statusCode).toBe(201);
    styleId = res.json().id;
    expect(styleId).toBeTruthy();
  });

  it("DELETE style", async () => {
    const del = await app.inject({
      method: "DELETE",
      url: `/api/admin/styles/${styleId}`,
      headers: auth(dirToken),
    });
    expect(del.statusCode).toBe(200);
  });
});

// ──────────────────────────────────────────────
// TROUBLES (read-only)
// ──────────────────────────────────────────────
describe("admin — troubles", () => {
  it("GET troubles renvoie catalogue {code, label}", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/troubles",
      headers: auth(titToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    expect(typeof body[0].code).toBe("string");
    expect(typeof body[0].label).toBe("string");
  });
});

// ──────────────────────────────────────────────
// USERS
// ──────────────────────────────────────────────
describe("admin — users", () => {
  let newUserEmail;

  it("GET users renvoie liste sans passwordHash", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: auth(dirToken),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    for (const u of body) {
      expect(u.passwordHash).toBeUndefined();
      expect(typeof u.role).toBe("string");
    }
  });

  it("POST user (invite) → peut se connecter avec carnet2026", async () => {
    const ts = Date.now();
    newUserEmail = `nouveau.enseignant.${ts}@carnet.be`;
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: auth(dirToken),
      payload: { nom: "Nouveau Enseignant", email: newUserEmail, role: "enseignant", scope: "Anglais" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.passwordHash).toBeUndefined();
    expect(body.email).toBe(newUserEmail);

    // Doit pouvoir se connecter
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: newUserEmail, password: "carnet2026" },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().token).toBeTruthy();
  });

  it("POST user email en doublon → 409", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: auth(dirToken),
      payload: { nom: "Double", email: newUserEmail, role: "enseignant", scope: "Test" },
    });
    expect([400, 409]).toContain(res.statusCode);
  });

  it("POST user rôle invalide → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: auth(dirToken),
      payload: { nom: "Mauvais Rôle", email: "bad.role@carnet.be", role: "inconnu", scope: "Test" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("PUT user change role/scope/actif (pas mot de passe)", async () => {
    const users = (await app.inject({ method: "GET", url: "/api/admin/users", headers: auth(dirToken) })).json();
    const target = users.find((u) => u.email === newUserEmail);
    expect(target).toBeTruthy();

    const res = await app.inject({
      method: "PUT",
      url: `/api/admin/users/${target.id}`,
      headers: auth(dirToken),
      payload: { role: "titulaire", scope: "4e A", actif: false },
    });
    expect(res.statusCode).toBe(200);
    const updated = res.json();
    expect(updated.role).toBe("titulaire");
    expect(updated.actif).toBe(false);
    expect(updated.passwordHash).toBeUndefined();
  });

  it("GET users par titulaire → 200 (lecture autorisée)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: auth(titToken),
    });
    expect(res.statusCode).toBe(200);
  });

  it("POST user par non-admin → 403", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: auth(nonAdminToken),
      payload: { nom: "Test", email: "tit.test@carnet.be", role: "enseignant", scope: "Test" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("mutation users sans token → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      payload: { nom: "Test", email: "anon@carnet.be", role: "enseignant", scope: "Test" },
    });
    expect(res.statusCode).toBe(401);
  });
});
