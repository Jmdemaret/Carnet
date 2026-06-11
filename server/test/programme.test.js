import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let klassId;
let subjectId;
const createdCompIds = [];
let evalId;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  token = (await app.inject({
    method: "POST", url: "/api/auth/login",
    payload: { email: "camille.lambert@carnet.be", password: "carnet2026" },
  })).json().token;

  const classes = (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json();
  klassId = classes.find((c) => c.nom === "3e B").id;
  const subjects = (await app.inject({ method: "GET", url: "/api/subjects", headers: auth() })).json();
  subjectId = subjects.find((s) => s.nom === "Néerlandais").id;
});

afterAll(async () => {
  if (evalId) await app.inject({ method: "DELETE", url: `/api/evaluations/${evalId}`, headers: auth() });
  for (const id of createdCompIds) await app.inject({ method: "DELETE", url: `/api/admin/competencies/${id}`, headers: auth() });
  await app.close();
});

const auth = (t) => ({ authorization: `Bearer ${t || token}` });

describe("programme — compétences", () => {
  it("POST une compétence avec domaine/niveau → 201", async () => {
    const res = await app.inject({
      method: "POST", url: "/api/admin/competencies", headers: auth(),
      payload: { subjectId, domaine: "Écouter", niveau: "P3", comp: "Comprendre des consignes de classe simples" },
    });
    expect(res.statusCode).toBe(201);
    const c = res.json();
    expect(c.domaine).toBe("Écouter");
    expect(c.niveau).toBe("P3");
    createdCompIds.push(c.id);
  });

  it("POST sans comp → 400", async () => {
    const res = await app.inject({ method: "POST", url: "/api/admin/competencies", headers: auth(), payload: { subjectId, domaine: "Lire", niveau: "P3" } });
    expect(res.statusCode).toBe(400);
  });

  it("import en masse 'Domaine | Niveau | Attendu'", async () => {
    const text = [
      "Lire | P4 | Comprendre un court texte illustré",
      "Parler | P5 | Se présenter et présenter quelqu'un",
      "",
      "Écrire | P6 | Rédiger une carte postale",
    ].join("\n");
    const res = await app.inject({
      method: "POST", url: "/api/admin/competencies/bulk", headers: auth(),
      payload: { subjectId, text },
    });
    expect(res.statusCode).toBe(201);
    const { created, skipped } = res.json();
    expect(created.length).toBe(3);
    expect(skipped).toBe(1);
    expect(created[0].domaine).toBe("Lire");
    expect(created[0].niveau).toBe("P4");
    created.forEach((c) => createdCompIds.push(c.id));
  });
});

describe("programme — interaction avec les évaluations + couverture", () => {
  it("crée une éval qui couvre 2 compétences", async () => {
    const ids = createdCompIds.slice(0, 2);
    const res = await app.inject({
      method: "POST", url: `/api/classes/${klassId}/evaluations`, headers: auth(),
      payload: { subjectId, periodCode: "P2", titre: "Test couverture", type: "form", date: "10/12", ponderation: 10, bareme: 10, competencyIds: ids },
    });
    expect(res.statusCode).toBe(201);
    evalId = res.json().id;

    const evals = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/evaluations?period=P2`, headers: auth() })).json();
    const mine = evals.find((e) => e.id === evalId);
    expect(mine.competencyIds.sort()).toEqual(ids.sort());
  });

  it("la couverture reflète les compétences évaluées et les non couvertes", async () => {
    const res = await app.inject({ method: "GET", url: `/api/classes/${klassId}/coverage?subjectId=${subjectId}`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.subject.nom).toBe("Néerlandais");
    const covered = body.competencies.filter((c) => createdCompIds.slice(0, 2).includes(c.id));
    expect(covered.every((c) => c.evalCount === 1)).toBe(true);
    const others = body.competencies.filter((c) => createdCompIds.slice(2).includes(c.id));
    expect(others.every((c) => c.evalCount === 0)).toBe(true);
  });

  it("PUT remplace les compétences couvertes par l'éval", async () => {
    const onlyFirst = [createdCompIds[0]];
    const put = await app.inject({ method: "PUT", url: `/api/evaluations/${evalId}`, headers: auth(), payload: { competencyIds: onlyFirst } });
    expect(put.statusCode).toBe(200);
    const body = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/coverage?subjectId=${subjectId}`, headers: auth() })).json();
    const c1 = body.competencies.find((c) => c.id === createdCompIds[0]);
    const c2 = body.competencies.find((c) => c.id === createdCompIds[1]);
    expect(c1.evalCount).toBe(1);
    expect(c2.evalCount).toBe(0);
  });

  it("supprimer une compétence retire aussi le lien d'évaluation", async () => {
    const cid = createdCompIds[0];
    const del = await app.inject({ method: "DELETE", url: `/api/admin/competencies/${cid}`, headers: auth() });
    expect(del.statusCode).toBe(200);
    createdCompIds.shift();
    const body = (await app.inject({ method: "GET", url: `/api/classes/${klassId}/coverage?subjectId=${subjectId}`, headers: auth() })).json();
    expect(body.competencies.some((c) => c.id === cid)).toBe(false);
  });
});
