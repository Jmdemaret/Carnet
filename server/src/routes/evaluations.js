import { prisma } from "../prisma.js";
import { round1 } from "../services/grades.js";
import { evalDateToISO } from "../services/journal.js";
import { attendanceToGradeStatus } from "../services/presence.js";

async function loadEval(id) {
  return prisma.evaluation.findUnique({
    where: { id },
    include: { subject: true, themes: true, sections: { orderBy: { ordre: "asc" } } },
  });
}

// Moyenne de classe pour une évaluation, ramenée sur /10.
// Grades may carry a status: "abs_just" (excluded), "abs_nonjust" (counts as 0), "note"/undefined (use note).
function evalMoyenne(grades, bareme) {
  const vals = [];
  for (const g of grades) {
    if (g.status === "abs_just") continue; // excluded
    if (g.status === "abs_nonjust") { vals.push(0); continue; }
    if (g.note != null) vals.push((g.note / bareme) * 10);
  }
  if (!vals.length) return null;
  return round1(vals.reduce((a, b) => a + b, 0) / vals.length);
}

export async function evaluationRoutes(app) {
  // ── Liste des évaluations d'une classe pour une période ──────────────────
  app.get("/api/classes/:id/evaluations", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    if (!period) return [];

    const total = await prisma.student.count({ where: { klassId } });
    const evals = await prisma.evaluation.findMany({
      where: { klassId, periodId: period.id },
      include: {
        subject: true,
        themes: true,
        grades: { select: { note: true } },
        sections: { select: { id: true } },
        competencies: { select: { competencyId: true } },
      },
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
      competencyIds: e.competencies.map((c) => c.competencyId),
      saisies: e.grades.filter((g) => g.note != null).length,
      total,
      sectionsCount: e.sections.length,
    }));
  });

  // ── Créer une évaluation pour une classe ────────────────────────────────
  app.post(
    "/api/classes/:id/evaluations",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const klassId = Number(request.params.id);
      if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });

      const body = request.body || {};
      const { subjectId, periodCode, titre, type, date, ponderation, sections } = body;
      let { bareme } = body;

      // Validations de base
      if (!subjectId || !periodCode || !titre || !type || !date || ponderation == null) {
        return reply.code(400).send({ error: "Champs requis : subjectId, periodCode, titre, type, date, ponderation" });
      }
      if (!["form", "cert"].includes(type)) {
        return reply.code(400).send({ error: "type doit être 'form' ou 'cert'" });
      }

      // Vérifier klass, subject, period
      const klass = await prisma.klass.findUnique({ where: { id: klassId } });
      if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

      const cs = await prisma.classSubject.findFirst({ where: { klassId, subjectId: Number(subjectId) } });
      if (!cs) return reply.code(400).send({ error: "Matière non rattachée à cette classe" });

      const period = await prisma.period.findUnique({ where: { code: periodCode } });
      if (!period) return reply.code(400).send({ error: "Période introuvable" });

      // Sections : si non-vide → bareme = sum(pointsMax)
      const hasSections = Array.isArray(sections) && sections.length > 0;
      if (hasSections) {
        bareme = sections.reduce((sum, s) => sum + Number(s.pointsMax), 0);
      } else {
        if (bareme == null) return reply.code(400).send({ error: "bareme requis quand aucune section n'est fournie" });
        bareme = Number(bareme);
      }

      const ev = await prisma.evaluation.create({
        data: {
          subjectId: Number(subjectId),
          klassId,
          periodId: period.id,
          titre,
          type,
          date,
          ponderation: Number(ponderation),
          bareme,
          encoded: false,
          ...(hasSections && {
            sections: {
              create: sections.map((s, i) => ({
                titre: s.titre,
                pointsMax: Number(s.pointsMax),
                ordre: i,
              })),
            },
          }),
        },
        include: { sections: { orderBy: { ordre: "asc" } } },
      });

      // Compétences du programme couvertes par cette évaluation
      if (Array.isArray(body.competencyIds) && body.competencyIds.length) {
        const ids = [...new Set(body.competencyIds.map(Number).filter(Number.isInteger))];
        const valid = await prisma.competency.findMany({ where: { id: { in: ids }, subjectId: Number(subjectId) }, select: { id: true } });
        if (valid.length) await prisma.evaluationCompetency.createMany({ data: valid.map((c) => ({ evaluationId: ev.id, competencyId: c.id })) });
      }

      return reply.code(201).send(ev);
    }
  );

  // ── Modifier une évaluation ──────────────────────────────────────────────
  app.put(
    "/api/evaluations/:id",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const evalId = Number(request.params.id);
      if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
      const ev = await loadEval(evalId);
      if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });

      const body = request.body || {};
      const { titre, type, date, ponderation, sections } = body;
      let { bareme } = body;

      if (type != null && !["form", "cert"].includes(type)) {
        return reply.code(400).send({ error: "type doit être 'form' ou 'cert'" });
      }

      const hasSections = Array.isArray(sections) && sections.length > 0;

      if (hasSections) {
        // Remplacer les sections : effacer GradeSection + EvaluationSection, recréer, reset notes
        bareme = sections.reduce((sum, s) => sum + Number(s.pointsMax), 0);

        const gradeIds = (await prisma.grade.findMany({ where: { evaluationId: evalId }, select: { id: true } }))
          .map((g) => g.id);

        await prisma.$transaction([
          prisma.gradeSection.deleteMany({ where: { gradeId: { in: gradeIds } } }),
          prisma.evaluationSection.deleteMany({ where: { evaluationId: evalId } }),
          prisma.grade.updateMany({ where: { evaluationId: evalId }, data: { note: null } }),
          prisma.evaluation.update({
            where: { id: evalId },
            data: {
              ...(titre != null && { titre }),
              ...(type != null && { type }),
              ...(date != null && { date }),
              ...(ponderation != null && { ponderation: Number(ponderation) }),
              bareme,
              encoded: false,
            },
          }),
          ...sections.map((s, i) =>
            prisma.evaluationSection.create({
              data: { evaluationId: evalId, titre: s.titre, pointsMax: Number(s.pointsMax), ordre: i },
            })
          ),
        ]);
      } else {
        // Mise à jour des méta uniquement
        const data = {};
        if (titre != null) data.titre = titre;
        if (type != null) data.type = type;
        if (date != null) data.date = date;
        if (ponderation != null) data.ponderation = Number(ponderation);
        if (bareme != null) data.bareme = Number(bareme);
        await prisma.evaluation.update({ where: { id: evalId }, data });
      }

      // Compétences couvertes : remplacement complet si `competencyIds` est fourni
      if (body.competencyIds !== undefined) {
        const ids = Array.isArray(body.competencyIds) ? [...new Set(body.competencyIds.map(Number).filter(Number.isInteger))] : [];
        const valid = ids.length ? await prisma.competency.findMany({ where: { id: { in: ids }, subjectId: ev.subjectId }, select: { id: true } }) : [];
        await prisma.evaluationCompetency.deleteMany({ where: { evaluationId: evalId } });
        if (valid.length) await prisma.evaluationCompetency.createMany({ data: valid.map((c) => ({ evaluationId: evalId, competencyId: c.id })) });
      }

      const updated = await prisma.evaluation.findUnique({
        where: { id: evalId },
        include: { sections: { orderBy: { ordre: "asc" } }, competencies: { select: { competencyId: true } } },
      });
      return updated;
    }
  );

  // ── Supprimer une évaluation ─────────────────────────────────────────────
  app.delete(
    "/api/evaluations/:id",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const evalId = Number(request.params.id);
      if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
      const ev = await prisma.evaluation.findUnique({ where: { id: evalId } });
      if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });

      const gradeIds = (await prisma.grade.findMany({ where: { evaluationId: evalId }, select: { id: true } }))
        .map((g) => g.id);

      await prisma.$transaction([
        prisma.gradeSection.deleteMany({ where: { gradeId: { in: gradeIds } } }),
        prisma.grade.deleteMany({ where: { evaluationId: evalId } }),
        prisma.evaluationTheme.deleteMany({ where: { evaluationId: evalId } }),
        prisma.evaluationCompetency.deleteMany({ where: { evaluationId: evalId } }),
        prisma.evaluationSection.deleteMany({ where: { evaluationId: evalId } }),
        prisma.evaluation.delete({ where: { id: evalId } }),
      ]);

      return { deleted: evalId };
    }
  );

  // ── Grille de cotes d'une évaluation (tous les élèves de la classe) ──────
  app.get("/api/evaluations/:id/grades", { preHandler: app.requireAuth }, async (request, reply) => {
    const evalId = Number(request.params.id);
    if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
    const ev = await loadEval(evalId);
    if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });

    const students = await prisma.student.findMany({ where: { klassId: ev.klassId }, orderBy: { nom: "asc" } });
    const grades = await prisma.grade.findMany({
      where: { evaluationId: evalId },
      include: { sections: true },
    });
    const byStudent = new Map(grades.map((g) => [g.studentId, g]));

    // Indice LECTURE SEULE : cet élève était-il absent le jour de l'évaluation ?
    // Sert à AFFICHER un repère au moment d'encoder, jamais à écrire un statut :
    // abs_nonjust vaut un 0 à poids plein, ça ne peut pas être un effet de bord.
    const period = await prisma.period.findUnique({ where: { id: ev.periodId } });
    const dateEvalISO = period ? evalDateToISO(ev.date, period) : null;
    const absences = new Map();
    const journee = new Set();
    if (dateEvalISO) {
      const [att, nbCours] = await Promise.all([
        prisma.attendance.findMany({
          where: { statut: "absent", session: { klassId: ev.klassId, date: dateEvalISO } },
          select: { studentId: true, justifie: true },
        }),
        prisma.session.count({ where: { klassId: ev.klassId, date: dateEvalISO } }),
      ]);
      // Agrégation par élève : un justificatif couvre la journée, donc une seule
      // heure non couverte suffit à garder l'absence « non justifiée ».
      const parEleve = new Map();
      for (const a of att) {
        const cur = parEleve.get(a.studentId) ?? { n: 0, tous: true };
        cur.n++;
        cur.tous = cur.tous && a.justifie;
        parEleve.set(a.studentId, cur);
      }
      for (const [studentId, v] of parEleve) {
        absences.set(studentId, attendanceToGradeStatus({ statut: "absent", justifie: v.tous }));
        // Une évaluation ne porte PAS d'heure. « Absent en 1re heure » ne dit
        // rien de l'interro de 4e heure : seule une absence sur la journée
        // entière autorise un pré-remplissage du statut.
        if (nbCours > 0 && v.n >= nbCours) journee.add(studentId);
      }
    }

    const rows = students.map((s) => {
      const g = byStudent.get(s.id);
      const sectionPoints = {};
      if (g) {
        for (const gs of g.sections) {
          sectionPoints[gs.sectionId] = gs.points;
        }
      }
      return {
        studentId: s.id,
        prenom: s.prenom,
        nom: s.nom,
        note: g ? g.note : null,
        status: g ? g.status : "note",
        sectionPoints,
        absenceIndice: absences.get(s.id) ?? null, // "abs_just" | "abs_nonjust" | null
        absenceJournee: journee.has(s.id),         // absent à TOUTES les heures du jour
      };
    });

    return {
      id: ev.id,
      titre: ev.titre,
      type: ev.type,
      date: ev.date,
      ponderation: ev.ponderation,
      bareme: ev.bareme,
      subject: { id: ev.subject.id, nom: ev.subject.nom, abbr: ev.subject.abbr, hue: ev.subject.hue },
      sections: ev.sections.map((s) => ({ id: s.id, titre: s.titre, pointsMax: s.pointsMax, ordre: s.ordre })),
      moyenne: evalMoyenne(rows, ev.bareme),
      students: rows,
    };
  });

  // ── Enregistrement en lot des cotes ──────────────────────────────────────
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

      const hasSections = ev.sections.length > 0;
      const sectionMap = new Map(ev.sections.map((s) => [s.id, s]));
      const VALID_STATUSES = new Set(["note", "abs_just", "abs_nonjust"]);

      for (const g of body.grades) {
        if (!validIds.has(g.studentId)) return reply.code(400).send({ error: `Élève ${g.studentId} hors de la classe` });

        // Validate status if provided
        const status = g.status ?? "note";
        if (!VALID_STATUSES.has(status)) {
          return reply.code(400).send({ error: `Statut invalide '${status}' pour l'élève ${g.studentId} (attendu note|abs_just|abs_nonjust)` });
        }

        // Absence statuses bypass note/section validation (note forced to null)
        if (status === "note") {
          if (hasSections) {
            // Validation per-section
            if (!Array.isArray(g.sections)) {
              return reply.code(400).send({ error: `Élève ${g.studentId} : sections[] attendu pour une évaluation sectionnée` });
            }
            for (const sg of g.sections) {
              const sec = sectionMap.get(sg.sectionId);
              if (!sec) return reply.code(400).send({ error: `Section ${sg.sectionId} n'appartient pas à cette évaluation` });
              if (sg.points != null) {
                if (typeof sg.points !== "number" || Number.isNaN(sg.points) || sg.points < 0 || sg.points > sec.pointsMax) {
                  return reply.code(400).send({ error: `Points invalides pour la section ${sg.sectionId} (attendu null ou 0..${sec.pointsMax})` });
                }
              }
            }
          } else {
            // Validation note plate
            if (g.note != null) {
              if (typeof g.note !== "number" || Number.isNaN(g.note) || g.note < 0 || g.note > ev.bareme) {
                return reply.code(400).send({ error: `Cote invalide pour l'élève ${g.studentId} (attendu null ou 0..${ev.bareme})` });
              }
            }
          }
        }
      }

      // Enregistrement
      for (const g of body.grades) {
        const status = g.status ?? "note";
        const isAbsence = status === "abs_just" || status === "abs_nonjust";

        if (isAbsence) {
          // Absence: force note=null, clear GradeSection points, set status
          const grade = await prisma.grade.upsert({
            where: { evaluationId_studentId: { evaluationId: evalId, studentId: g.studentId } },
            create: { evaluationId: evalId, studentId: g.studentId, note: null, status },
            update: { note: null, status },
          });
          // Clear any existing GradeSection points for this grade
          if (hasSections) {
            await prisma.gradeSection.updateMany({ where: { gradeId: grade.id }, data: { points: null } });
          }
        } else if (hasSections) {
          // Normal note, sectioned eval
          const grade = await prisma.grade.upsert({
            where: { evaluationId_studentId: { evaluationId: evalId, studentId: g.studentId } },
            create: { evaluationId: evalId, studentId: g.studentId, note: null, status: "note" },
            update: { status: "note" },
          });

          // Upsert GradeSection + calculer note = sum
          let totalPoints = 0;
          let allNull = true;
          for (const sg of g.sections) {
            await prisma.gradeSection.upsert({
              where: { gradeId_sectionId: { gradeId: grade.id, sectionId: sg.sectionId } },
              create: { gradeId: grade.id, sectionId: sg.sectionId, points: sg.points ?? null },
              update: { points: sg.points ?? null },
            });
            if (sg.points != null) {
              totalPoints += sg.points;
              allNull = false;
            }
          }

          const newNote = allNull ? null : totalPoints;
          await prisma.grade.update({ where: { id: grade.id }, data: { note: newNote } });
        } else {
          // Normal note, flat eval
          await prisma.grade.upsert({
            where: { evaluationId_studentId: { evaluationId: evalId, studentId: g.studentId } },
            create: { evaluationId: evalId, studentId: g.studentId, note: g.note ?? null, status: "note" },
            update: { note: g.note ?? null, status: "note" },
          });
        }
      }

      const allGrades = await prisma.grade.findMany({ where: { evaluationId: evalId } });
      // encoded = true if at least one grade has note != null OR is abs_nonjust (counts as 0)
      const hasAny = allGrades.some((g) => g.note != null || g.status === "abs_nonjust");
      if (ev.encoded !== hasAny) {
        await prisma.evaluation.update({ where: { id: evalId }, data: { encoded: hasAny } });
      }

      return { saved: body.grades.length, encoded: hasAny, moyenne: evalMoyenne(allGrades, ev.bareme) };
    }
  );
}
