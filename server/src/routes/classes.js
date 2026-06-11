import { prisma } from "../prisma.js";
import { subjectAverages, studentAverage, round1 } from "../services/grades.js";

// Charge les notes d'un élève pour une période, groupées par matière.
async function studentSubjectResults(studentId, periodCode) {
  const period = await prisma.period.findUnique({ where: { code: periodCode } });
  if (!period) return { results: [], moy: null };

  const subjects = await prisma.subject.findMany({ where: { active: true }, orderBy: { id: "asc" } });
  const grades = await prisma.grade.findMany({
    where: { studentId, evaluation: { periodId: period.id } },
    include: { evaluation: true },
  });

  const results = subjects.map((subject) => {
    const subjGrades = grades
      .filter((g) => g.evaluation.subjectId === subject.id)
      .map((g) => ({ type: g.evaluation.type, note: g.note, bareme: g.evaluation.bareme, status: g.status }));
    const avg = subjectAverages(subjGrades, subject);
    return { subject, ...avg };
  });

  const moy = studentAverage(results.map((r) => r.pondere));
  return { results, moy };
}

async function studentTrend(studentId, periodCode) {
  const order = ["P1", "P2", "P3"];
  const idx = order.indexOf(periodCode);
  if (idx <= 0) return 0;
  const cur = await studentSubjectResults(studentId, periodCode);
  const prev = await studentSubjectResults(studentId, order[idx - 1]);
  if (cur.moy == null || prev.moy == null) return 0;
  return round1(cur.moy - prev.moy);
}

export { studentSubjectResults, studentTrend };

export async function classRoutes(app) {
  app.get("/api/classes", { preHandler: app.requireAuth }, async () => {
    const classes = await prisma.klass.findMany({
      include: { titulaire: true, subjects: { include: { subject: true } }, _count: { select: { students: true } } },
      orderBy: { id: "asc" },
    });
    return classes.map((c) => ({
      id: c.id,
      nom: c.nom,
      niveau: c.niveau,
      titulaire: c.titulaire ? c.titulaire.nom : null,
      effectif: c._count.students,
      active: c.active,
      subjects: c.subjects.map((cs) => ({ id: cs.subject.id, nom: cs.subject.nom, abbr: cs.subject.abbr, hue: cs.subject.hue })),
    }));
  });

  app.get("/api/classes/:id/students", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const students = await prisma.student.findMany({
      where: { klassId },
      include: { troubles: true },
      orderBy: { nom: "asc" },
    });

    const out = [];
    for (const s of students) {
      const { moy } = await studentSubjectResults(s.id, periodCode);
      const tend = await studentTrend(s.id, periodCode);
      out.push({
        id: s.id,
        prenom: s.prenom,
        nom: s.nom,
        style: s.style,
        comp: s.comp,
        part: s.part,
        focus: s.focus,
        risk: s.risk,
        amenagements: s.troubles.map((t) => t.troubleCode),
        moy: moy ?? 0,
        tend,
      });
    }
    return out;
  });

  // Couverture du programme : pour chaque compétence d'une matière, les évaluations
  // de cette classe qui la couvrent (visibilité des parties non encore évaluées).
  app.get("/api/classes/:id/coverage", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    let subjectId = Number(request.query.subjectId);
    if (!Number.isInteger(subjectId)) {
      const cs = await prisma.classSubject.findFirst({ where: { klassId }, orderBy: { subjectId: "asc" } });
      subjectId = cs?.subjectId;
    }
    if (!subjectId) return { subject: null, competencies: [] };

    const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
    const competencies = await prisma.competency.findMany({
      where: { subjectId },
      orderBy: [{ niveau: "asc" }, { ordre: "asc" }, { id: "asc" }],
    });
    const evals = await prisma.evaluation.findMany({
      where: { klassId, subjectId },
      select: { id: true, titre: true, date: true, competencies: { select: { competencyId: true } } },
    });

    const byComp = new Map();
    for (const e of evals) {
      for (const link of e.competencies) {
        if (!byComp.has(link.competencyId)) byComp.set(link.competencyId, []);
        byComp.get(link.competencyId).push({ id: e.id, titre: e.titre, date: e.date });
      }
    }

    return {
      subject: subject ? { id: subject.id, nom: subject.nom } : null,
      competencies: competencies.map((c) => {
        const ce = byComp.get(c.id) || [];
        return { id: c.id, domaine: c.domaine, niveau: c.niveau, theme: c.theme, comp: c.comp, ordre: c.ordre, evalCount: ce.length, evals: ce };
      }),
    };
  });
}
