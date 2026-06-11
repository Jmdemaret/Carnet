import { prisma } from "../prisma.js";
import { studentSubjectResults, studentTrend } from "./classes.js";

async function loadStudent(studentId) {
  return prisma.student.findUnique({
    where: { id: studentId },
    include: { klass: true, troubles: { include: { trouble: true } } },
  });
}

export async function studentRoutes(app) {
  app.get("/api/students/:id", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const student = await loadStudent(studentId);
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });

    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    const { results, moy } = await studentSubjectResults(studentId, periodCode);
    const tend = await studentTrend(studentId, periodCode);

    // Évaluations + notes par matière pour le détail dépliable
    const grades = await prisma.grade.findMany({
      where: { studentId, evaluation: { periodId: period?.id ?? -1 } },
      include: { evaluation: { include: { subject: true } } },
    });
    const evalsBySubject = {};
    for (const g of grades) {
      const subId = g.evaluation.subjectId;
      (evalsBySubject[subId] ||= []).push({
        date: g.evaluation.date,
        type: g.evaluation.type,
        titre: g.evaluation.titre,
        note: g.note,
        bareme: g.evaluation.bareme,
      });
    }

    const behavior = await prisma.behaviorEntry.findMany({
      where: { studentId },
      include: { subject: true },
      orderBy: { id: "asc" },
    });

    return {
      id: student.id,
      prenom: student.prenom,
      nom: student.nom,
      klass: student.klass.nom,
      style: student.style,
      moy: moy ?? 0,
      tend,
      amenagements: student.troubles.map((t) => ({ code: t.trouble.code, label: t.trouble.label })),
      results: results.map((r) => ({
        subject: { id: r.subject.id, nom: r.subject.nom, abbr: r.subject.abbr, hue: r.subject.hue, pondForm: r.subject.pondForm, pondCert: r.subject.pondCert },
        form: r.form,
        cert: r.cert,
        pondere: r.pondere,
        evals: evalsBySubject[r.subject.id] || [],
      })),
      comportement: behavior.map((b) => ({ date: b.date, type: b.type, motif: b.motif, matiere: b.subject ? b.subject.nom : "—", note: b.note })),
    };
  });

  app.get("/api/students/:id/bulletin", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const student = await loadStudent(studentId);
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });

    const { results, moy } = await studentSubjectResults(studentId, periodCode);

    // Lacunes = compétences sans évaluation rattachée pour la classe et la période demandées
    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    const competencies = await prisma.competency.findMany({
      include: { evaluations: { where: { evaluation: { klassId: student.klassId, periodId: period?.id ?? -1 } } } },
    });
    const lacunes = competencies.filter((c) => c.evaluations.length === 0).map((c) => ({ theme: c.theme }));

    return {
      student: { id: student.id, prenom: student.prenom, nom: student.nom },
      klass: student.klass.nom,
      period: periodCode,
      anneeScolaire: student.klass.anneeScolaire,
      moy: moy ?? 0,
      results: results.map((r) => ({
        subject: { id: r.subject.id, nom: r.subject.nom, hue: r.subject.hue },
        form: r.form,
        cert: r.cert,
        pondere: r.pondere,
      })),
      lacunes,
    };
  });
}
