import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { subjectAverages } from "../src/services/grades.js";

let app;
let token;
let klassId;
let subjectId;
let flatEvalId; // a flat eval we create and clean up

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
    await app.inject({ method: "GET", url: "/api/classes", headers: auth() })
  ).json();
  const klasseB = classes.find((c) => c.nom === "3e B");
  klassId = klasseB.id;

  // Get Mathématiques subject id
  const subjects = (
    await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })
  ).json();
  const maths = subjects.find((s) => s.nom === "Mathématiques");
  subjectId = maths.id;

  // Create a flat eval (bareme=10) for our tests
  const createRes = await app.inject({
    method: "POST",
    url: `/api/classes/${klassId}/evaluations`,
    headers: auth(),
    payload: {
      subjectId,
      periodCode: "P2",
      titre: "Lot3 test flat eval",
      type: "form",
      date: "11/06",
      ponderation: 10,
      bareme: 10,
    },
  });
  flatEvalId = createRes.json().id;
});

afterAll(async () => {
  // Clean up the eval we created
  if (flatEvalId) {
    await app.inject({
      method: "DELETE",
      url: `/api/evaluations/${flatEvalId}`,
      headers: auth(),
    });
  }
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

// ─────────────────────────────────────────────────────────────────────────────
// Unit tests for subjectAverages with status
// ─────────────────────────────────────────────────────────────────────────────

describe("lot3 — subjectAverages unit tests", () => {
  const subject = { pondForm: 50, pondCert: 50 };

  it("abs_just grades are excluded from average", () => {
    // Two form grades: one normal (note=8/10 → 8), one abs_just (excluded)
    const grades = [
      { type: "form", note: 8, bareme: 10, status: "note" },
      { type: "form", note: null, bareme: 10, status: "abs_just" },
    ];
    const result = subjectAverages(grades, subject);
    // Only the 8/10 = 8 is in average
    expect(result.form).toBe(8);
  });

  it("abs_nonjust grades count as 0", () => {
    // Two form grades: note=8 + abs_nonjust (→ 0) → avg = (8+0)/2 = 4
    const grades = [
      { type: "form", note: 8, bareme: 10, status: "note" },
      { type: "form", note: null, bareme: 10, status: "abs_nonjust" },
    ];
    const result = subjectAverages(grades, subject);
    expect(result.form).toBe(4);
  });

  it("normal note (no status field) uses note/bareme*10", () => {
    const grades = [
      { type: "form", note: 6, bareme: 10 },
      { type: "form", note: 8, bareme: 10 },
    ];
    const result = subjectAverages(grades, subject);
    expect(result.form).toBe(7);
  });

  it("all abs_just → form avg is null", () => {
    const grades = [
      { type: "form", note: null, bareme: 10, status: "abs_just" },
      { type: "form", note: null, bareme: 10, status: "abs_just" },
    ];
    const result = subjectAverages(grades, subject);
    expect(result.form).toBeNull();
    expect(result.pondere).toBeNull();
  });

  it("mix: abs_just excluded, abs_nonjust=0, normal used", () => {
    // form grades: note=10 (normal), abs_nonjust (0), abs_just (excluded)
    // avg of form = (10 + 0) / 2 = 5
    const grades = [
      { type: "form", note: 10, bareme: 10, status: "note" },
      { type: "form", note: null, bareme: 10, status: "abs_nonjust" },
      { type: "form", note: null, bareme: 10, status: "abs_just" },
    ];
    const result = subjectAverages(grades, subject);
    expect(result.form).toBe(5);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// API: PUT with invalid status → 400
// ─────────────────────────────────────────────────────────────────────────────

describe("lot3 — PUT with invalid status → 400", () => {
  it("invalid status value returns 400", async () => {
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
        grades: [{ studentId: student.studentId, note: 5, status: "invalid_status" }],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/Statut invalide/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// API: flat eval — three statuses, GET shows them, moyenne is correct
// ─────────────────────────────────────────────────────────────────────────────

describe("lot3 — flat eval three-status scenario", () => {
  let studentA, studentB, studentC;

  beforeAll(async () => {
    // Get the students from the eval grid (sorted by nom)
    const grid = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${flatEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    // Need at least 3 students
    expect(grid.students.length).toBeGreaterThanOrEqual(3);
    studentA = grid.students[0]; // will get note=8
    studentB = grid.students[1]; // will get abs_nonjust (→ 0)
    studentC = grid.students[2]; // will get abs_just (excluded)
  });

  it("PUT: studentA note=8, studentB abs_nonjust, studentC abs_just → moyenne=(8+0)/2=4", async () => {
    // bareme=10, so normalized: A=8/10*10=8, B=0, C excluded
    // moyenne = (8 + 0) / 2 = 4
    const res = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${flatEvalId}/grades`,
      headers: auth(),
      payload: {
        grades: [
          { studentId: studentA.studentId, note: 8, status: "note" },
          { studentId: studentB.studentId, status: "abs_nonjust" },
          { studentId: studentC.studentId, status: "abs_just" },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.saved).toBe(3);
    // moyenne: (8/10*10 + 0) / 2 = 4.0 on /10
    expect(body.moyenne).toBe(4);
  });

  it("GET grades shows all three statuses correctly", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/evaluations/${flatEvalId}/grades`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();

    const rowA = body.students.find((s) => s.studentId === studentA.studentId);
    const rowB = body.students.find((s) => s.studentId === studentB.studentId);
    const rowC = body.students.find((s) => s.studentId === studentC.studentId);

    expect(rowA.status).toBe("note");
    expect(rowA.note).toBe(8);

    expect(rowB.status).toBe("abs_nonjust");
    expect(rowB.note).toBeNull();

    expect(rowC.status).toBe("abs_just");
    expect(rowC.note).toBeNull();

    // moyenne in GET should also be 4
    expect(body.moyenne).toBe(4);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Regression: normal note PUT still works
// ─────────────────────────────────────────────────────────────────────────────

describe("lot3 — regression: normal note PUT works", () => {
  it("PUT with status=note and a numeric note works fine", async () => {
    const grid = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${flatEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const student = grid.students[3]; // use a 4th student not touched above

    const res = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${flatEvalId}/grades`,
      headers: auth(),
      payload: {
        grades: [{ studentId: student.studentId, note: 7.5, status: "note" }],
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
    expect(updated.note).toBe(7.5);
    expect(updated.status).toBe("note");
  });

  it("PUT without status field (implicit note) works fine", async () => {
    const grid = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${flatEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const student = grid.students[4];

    const res = await app.inject({
      method: "PUT",
      url: `/api/evaluations/${flatEvalId}/grades`,
      headers: auth(),
      payload: {
        grades: [{ studentId: student.studentId, note: 6 }],
      },
    });
    expect(res.statusCode).toBe(200);
    const after = (
      await app.inject({
        method: "GET",
        url: `/api/evaluations/${flatEvalId}/grades`,
        headers: auth(),
      })
    ).json();
    const updated = after.students.find((s) => s.studentId === student.studentId);
    expect(updated.note).toBe(6);
    expect(updated.status).toBe("note");
  });
});
