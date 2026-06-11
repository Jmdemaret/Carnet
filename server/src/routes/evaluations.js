import { prisma } from "../prisma.js";
import { round1 } from "../services/grades.js";

async function loadEval(id) {
  return prisma.evaluation.findUnique({ where: { id }, include: { subject: true, themes: true } });
}

// Moyenne de classe pour une évaluation, ramenée sur /10.
function evalMoyenne(grades, bareme) {
  const vals = grades.filter((g) => g.note != null).map((g) => (g.note / bareme) * 10);
  if (!vals.length) return null;
  return round1(vals.reduce((a, b) => a + b, 0) / vals.length);
}

export async function evaluationRoutes(app) {
  // Liste des évaluations d'une classe pour une période.
  app.get("/api/classes/:id/evaluations", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    if (!period) return [];

    const total = await prisma.student.count({ where: { klassId } });
    const evals = await prisma.evaluation.findMany({
      where: { klassId, periodId: period.id },
      include: { subject: true, themes: true, grades: { select: { note: true } } },
      orderBy: [{ subjectId: "asc" }, { date: "asc" }],
    });

    return evals.map((e) => ({
      id: e.id,
      titre: e.titre,
      type: e.type,
      date: e.date,
      ponderation: e.ponderation,
      bareme: e.bareme,
      encoded: e.encoded,
      subject: { id: e.subject.id, nom: e.subject.nom, abbr: e.subject.abbr, hue: e.subject.hue },
      themes: e.themes.map((t) => t.label),
      saisies: e.grades.filter((g) => g.note != null).length,
      total,
    }));
  });

  // Grille de cotes d'une évaluation (tous les élèves de la classe).
  app.get("/api/evaluations/:id/grades", { preHandler: app.requireAuth }, async (request, reply) => {
    const evalId = Number(request.params.id);
    if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
    const ev = await loadEval(evalId);
    if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });

    const students = await prisma.student.findMany({ where: { klassId: ev.klassId }, orderBy: { nom: "asc" } });
    const grades = await prisma.grade.findMany({ where: { evaluationId: evalId } });
    const byStudent = new Map(grades.map((g) => [g.studentId, g.note]));
    const rows = students.map((s) => ({
      studentId: s.id, prenom: s.prenom, nom: s.nom,
      note: byStudent.has(s.id) ? byStudent.get(s.id) : null,
    }));

    return {
      id: ev.id, titre: ev.titre, type: ev.type, date: ev.date,
      ponderation: ev.ponderation, bareme: ev.bareme,
      subject: { id: ev.subject.id, nom: ev.subject.nom, abbr: ev.subject.abbr, hue: ev.subject.hue },
      moyenne: evalMoyenne(rows, ev.bareme),
      students: rows,
    };
  });

  // Enregistrement en lot des cotes (écriture gardée par rôle).
  app.put(
    "/api/evaluations/:id/grades",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const evalId = Number(request.params.id);
      if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
      const ev = await loadEval(evalId);
      if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });

      const body = request.body || {};
      if (!Array.isArray(body.grades)) return reply.code(400).send({ error: "Corps invalide : grades[] attendu" });

      const classStudents = await prisma.student.findMany({ where: { klassId: ev.klassId }, select: { id: true } });
      const validIds = new Set(classStudents.map((s) => s.id));

      for (const g of body.grades) {
        if (!validIds.has(g.studentId)) return reply.code(400).send({ error: `Élève ${g.studentId} hors de la classe` });
        if (g.note != null) {
          if (typeof g.note !== "number" || Number.isNaN(g.note) || g.note < 0 || g.note > ev.bareme) {
            return reply.code(400).send({ error: `Cote invalide pour l'élève ${g.studentId} (attendu null ou 0..${ev.bareme})` });
          }
        }
      }

      await prisma.$transaction(
        body.grades.map((g) =>
          prisma.grade.upsert({
            where: { evaluationId_studentId: { evaluationId: evalId, studentId: g.studentId } },
            create: { evaluationId: evalId, studentId: g.studentId, note: g.note ?? null },
            update: { note: g.note ?? null },
          })
        )
      );

      const allGrades = await prisma.grade.findMany({ where: { evaluationId: evalId } });
      const hasAny = allGrades.some((g) => g.note != null);
      if (ev.encoded !== hasAny) {
        await prisma.evaluation.update({ where: { id: evalId }, data: { encoded: hasAny } });
      }

      return { saved: body.grades.length, encoded: hasAny, moyenne: evalMoyenne(allGrades, ev.bareme) };
    }
  );
}
