import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let klassId;
let subjectId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();

  // Login as Camille Lambert (titulaire + isAdmin)
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  });
  token = res.json().token;

  // Get 3e B class id
  const classes = (
    await app.inject({
      method: "GET",
      url: "/api/classes",
      headers: auth(),
    })
  ).json();
  const klasseB = classes.find((c) => c.nom === "3e B");
  klassId = klasseB.id;

  // Get a subject id (Mathématiques)
  const subjects = (
    await app.inject({
      method: "GET",
      url: "/api/subjects",
      headers: auth(),
    })
  ).json();
  const maths = subjects.find((s) => s.nom === "Mathématiques");
  subjectId = maths.id;
});

afterAll(async () => {
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

// ──────────────────────────────────────────────────────────────────────────────
// 1. Create eval with sections → bareme = sum(pointsMax)
// ──────────────────────────────────────────────────────────────────────────────

describe("lot2 — create eval with sections", () => {
  let createdEvalId;

  it("POST /api/classes/:id/evaluations with 2 sections → bareme = 10, 2 sections returned", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/evaluations`,
      headers: auth(),
      payload: {
        subjectId,
        periodCode: "P2",
        titre: "Test sections Lot2",
        type: "form",
        date: "10/06",
        ponderation: 10,
        sections: [
          { titre: "Partie A", pointsMax: 6 },
          { titre: "Partie B", pointsMax: 4 },
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.bareme).toBe(10);
    expect(Array.isArray(body.sections)).toBe(true);
    expect(body.sections.length).toBe(2);
    expect(body.sections[0].titre).toBe("Partie A");
    expect(body.sections[0].pointsMax).toBe(6);
    expect(body.sections[1].titre).toBe("Partie B");
    expect(body.sections[1].pointsMax).toBe(4);
    createdEvalId = body.id;
  });

  it("GET /api/evaluations/:id/grades lists the 2 sections in the response", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/evaluations/${createdEvalId}/grades`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.sections)).toBe(true);
    expect(body.sections.length).toBe(2);
    // Sections ordered by ordre
    expect(body.sections[0].ordre).toBe(0);
    expect(body.sections[1].ordre).toBe(1);
    // Each student row has sectionPoints dict (empty for now)
    for (const row of body.students) {
      expect(typeof row.sectionPoints).toBe("object");
    }
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. PUT grades with sections → note = sum(points)
  // ──────────────────────────────────────────────────────────────────────────

  it("PUT /api/evaluations/:id/grades with section points → note = 7", async () => {
    const grid = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${createdEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const student = grid.students[0];
    const [sec1, sec2] = grid.sections;

    const res = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${createdEvalId}/grades`,
      headers: auth(),
      payload: {
        grades: [
          {
            studentId: student.studentId,
            sections: [
              { sectionId: sec1.id, points: 4 },
              { sectionId: sec2.id, points: 3 },
            ],
          },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.saved).toBe(1);
    expect(body.encoded).toBe(true);
    expect(typeof body.moyenne).toBe("number");

    // GET and verify per-student note and sectionPoints
    const after = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${createdEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const updated = after.students.find((s) => s.studentId === student.studentId);
    expect(updated.note).toBe(7);
    expect(updated.sectionPoints[sec1.id]).toBe(4);
    expect(updated.sectionPoints[sec2.id]).toBe(3);
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 3. Section score above pointsMax → 400
  // ──────────────────────────────────────────────────────────────────────────

  it("PUT grades with points above pointsMax → 400", async () => {
    const grid = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${createdEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const student = grid.students[1];
    const [sec1, sec2] = grid.sections;

    const res = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${createdEvalId}/grades`,
      headers: auth(),
      payload: {
        grades: [
          {
            studentId: student.studentId,
            sections: [
              { sectionId: sec1.id, points: 99 }, // pointsMax is 6
              { sectionId: sec2.id, points: 2 },
            ],
          },
        ],
      },
    });
    expect(res.statusCode).toBe(400);
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 4. sectionsCount in class eval list
  // ──────────────────────────────────────────────────────────────────────────

  it("GET /api/classes/:id/evaluations includes sectionsCount", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/evaluations?period=P2`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const evals = res.json();
    const created = evals.find((e) => e.id === createdEvalId);
    expect(created).toBeTruthy();
    expect(created.sectionsCount).toBe(2);
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 5. DELETE the created eval → 200, gone from class list
  // ──────────────────────────────────────────────────────────────────────────

  it("DELETE /api/evaluations/:id → 200, { deleted: id }", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: `/api/evaluations/${createdEvalId}`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().deleted).toBe(createdEvalId);
  });

  it("deleted eval no longer appears in class eval list", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classes/${klassId}/evaluations?period=P2`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const evals = res.json();
    expect(evals.some((e) => e.id === createdEvalId)).toBe(false);
  });
});

// ──────────────────────────────────────────────────────────────────────────────
// 6. Flat eval (no sections) grade PUT regression
// ──────────────────────────────────────────────────────────────────────────────

describe("lot2 — flat eval grade PUT regression", () => {
  let flatEvalId;

  beforeAll(async () => {
    // Create a flat eval (no sections, explicit bareme)
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/evaluations`,
      headers: auth(),
      payload: {
        subjectId,
        periodCode: "P2",
        titre: "Flat eval Lot2",
        type: "cert",
        date: "11/06",
        ponderation: 30,
        bareme: 20,
      },
    });
    flatEvalId = res.json().id;
  });

  afterAll(async () => {
    // cleanup
    if (flatEvalId) {
      await app.inject({
        method: "DELETE",
        url: `/api/evaluations/${flatEvalId}`,
        headers: auth(),
      });
    }
  });

  it("PUT grades with flat note still works", async () => {
    const grid = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${flatEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const student = grid.students[0];

    const res = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${flatEvalId}/grades`,
      headers: auth(),
      payload: {
        grades: [{ studentId: student.studentId, note: 15 }],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().saved).toBe(1);

    const after = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${flatEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const updated = after.students.find((s) => s.studentId === student.studentId);
    expect(updated.note).toBe(15);
  });
});

// ──────────────────────────────────────────────────────────────────────────────
// 7. Auth guards
// ──────────────────────────────────────────────────────────────────────────────

describe("lot2 — auth guards", () => {
  it("no token on POST /api/classes/:id/evaluations → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/evaluations`,
      payload: {
        subjectId,
        periodCode: "P2",
        titre: "Anon eval",
        type: "form",
        date: "11/06",
        ponderation: 10,
        bareme: 10,
      },
    });
    expect(res.statusCode).toBe(401);
  });

  it("forged educateur token on POST /api/classes/:id/evaluations → 403", async () => {
    const educateurToken = app.jwt.sign({
      id: 999,
      role: "educateur",
      isAdmin: false,
      scope: "x",
      nom: "E",
      email: "e@e",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/classes/${klassId}/evaluations`,
      headers: auth(educateurToken),
      payload: {
        subjectId,
        periodCode: "P2",
        titre: "Forbidden eval",
        type: "form",
        date: "11/06",
        ponderation: 10,
        bareme: 10,
      },
    });
    expect(res.statusCode).toBe(403);
  });

  it("no token on DELETE /api/evaluations/:id → 401", async () => {
    // Use a real eval id from the seed (any existing one)
    const evals = (
      await app.inject({
        method: "GET",
        url: `/api/classes/${klassId}/evaluations?period=P2`,
        headers: auth(),
      })
    ).json();
    const someId = evals[0].id;
    const res = await app.inject({
      method: "DELETE",
      url: `/api/evaluations/${someId}`,
    });
    expect(res.statusCode).toBe(401);
  });

  it("forged educateur token on PUT /api/evaluations/:id/grades → 403", async () => {
    const educateurToken = app.jwt.sign({
      id: 999,
      role: "educateur",
      isAdmin: false,
      scope: "x",
      nom: "E",
      email: "e@e",
    });
    const evals = (
      await app.inject({
        method: "GET",
        url: `/api/classes/${klassId}/evaluations?period=P2`,
        headers: auth(),
      })
    ).json();
    const someId = evals[0].id;
    const res = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${someId}/grades`,
      headers: auth(educateurToken),
      payload: { grades: [] },
    });
    expect(res.statusCode).toBe(403);
  });
});
