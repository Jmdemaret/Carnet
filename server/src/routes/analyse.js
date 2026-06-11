import { prisma } from "../prisma.js";
import { round1 } from "../services/grades.js";
import { studentSubjectResults, studentTrend } from "./classes.js";

const SEUIL = 6;

const BUCKETS = [
  { lab: "0-4", lo: 0, hi: 4 },
  { lab: "4-5", lo: 4, hi: 5 },
  { lab: "5-6", lo: 5, hi: 6 },
  { lab: "6-7", lo: 6, hi: 7 },
  { lab: "7-8", lo: 7, hi: 8 },
  { lab: "8-10", lo: 8, hi: 10 },
];

function popStdDev(values) {
  if (values.length < 2) return 0;
  const m = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length;
  return round1(Math.sqrt(variance));
}

export async function analyseRoutes(app) {
  app.get("/api/classes/:id/analyse", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId) || isNaN(klassId)) {
      return reply.code(400).send({ error: "ID invalide" });
    }
    const period = request.query.period || "P2";

    // Load students with troubles (amenagements)
    const students = await prisma.student.findMany({
      where: { klassId },
      include: { troubles: true },
      orderBy: { nom: "asc" },
    });

    const total = students.length;

    // Compute per-student results
    const studentData = [];
    for (const s of students) {
      const { results, moy } = await studentSubjectResults(s.id, period);
      const tend = await studentTrend(s.id, period);
      studentData.push({ student: s, results, moy, tend });
    }

    // moyClasse: mean of non-null student moys
    const validMoys = studentData.map((d) => d.moy).filter((m) => m != null);
    const moyClasse = validMoys.length > 0 ? round1(validMoys.reduce((a, b) => a + b, 0) / validMoys.length) : 0;

    // ecartType
    const ecartType = popStdDev(validMoys);

    // enDiff: students with moy < seuil (only those with non-null moy)
    const enDiff = studentData
      .filter((d) => d.moy != null && d.moy < SEUIL)
      .map((d) => {
        let motif;
        if (d.tend < -0.4) {
          motif = "Baisse marquée";
        } else if (d.student.troubles.length > 0) {
          motif = "Aménagements + cotes";
        } else {
          motif = "Participation faible";
        }
        return {
          id: d.student.id,
          prenom: d.student.prenom,
          nom: d.student.nom,
          moy: d.moy,
          tend: d.tend,
          motif,
        };
      })
      .sort((a, b) => a.moy - b.moy);

    // distribution: 6 buckets, count students with non-null moy in each bucket
    // Last bucket [8,10] is inclusive of 10
    const distribution = BUCKETS.map(({ lab, lo, hi }) => {
      const n = validMoys.filter((m) => {
        if (lab === "8-10") return m >= lo && m <= hi;
        return m >= lo && m < hi;
      }).length;
      return { lab, n };
    });

    // parMatiere: for each active subject, average per-student pondere
    const subjects = await prisma.subject.findMany({ where: { active: true }, orderBy: { id: "asc" } });

    const parMatiere = subjects.map((subject) => {
      const subjectPonderes = studentData
        .map((d) => {
          const r = d.results.find((r) => r.subject.id === subject.id);
          return r ? r.pondere : null;
        })
        .filter((p) => p != null);

      const moy =
        subjectPonderes.length > 0
          ? round1(subjectPonderes.reduce((a, b) => a + b, 0) / subjectPonderes.length)
          : null;

      return {
        subject: { id: subject.id, nom: subject.nom, hue: subject.hue },
        moy,
      };
    });

    // lacunesCount: competencies with zero evaluations linked to this class & period
    const periodRecord = await prisma.period.findUnique({ where: { code: period } });
    const competencies = await prisma.competency.findMany({
      include: {
        evaluations: {
          where: { evaluation: { klassId, periodId: periodRecord?.id ?? -1 } },
        },
      },
    });
    const lacunesCount = competencies.filter((c) => c.evaluations.length === 0).length;

    return {
      period,
      seuil: SEUIL,
      total,
      moyClasse,
      ecartType,
      enDiff,
      distribution,
      parMatiere,
      lacunesCount,
    };
  });
}
