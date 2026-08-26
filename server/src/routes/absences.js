// absences.js — consultation, encodage central et suivi des absences.
//
// UNE SEULE SOURCE DE VÉRITÉ : la table Attendance. Il n'existe pas de registre
// journalier parallèle — deux registres qui décrivent le même fait finissent
// toujours par diverger, et c'est l'alerte de suivi qui devient fausse.
//
// L'encodage central crée au besoin la Session du créneau mais NE POSE JAMAIS
// `presenceAt` : l'appel reste « à faire » pour le professeur, qui retrouve
// simplement l'élève déjà marqué absent dans son tiroir. C'est aussi ce qui
// permet de déduire l'origine (annoncée par le secrétariat / constatée en
// classe) sans ajouter la moindre colonne.
import { prisma } from "../prisma.js";
import { parseISO, isoWeekday } from "../services/journal.js";
import { groupByStudentDay, estEnAlerte, SEUIL_ALERTE_JOURS } from "../services/absences.js";

// Date locale du serveur, utilisée par défaut pour évaluer les alertes.
function aujourdhuiISO() {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export async function absencesRoutes(app) {
  // ── Liste des absences, agrégées par (élève, jour) ────────────────────────
  // `klassId` absent => toutes les classes (réservé aux administrateurs tant
  // que le cloisonnement par rôle n'est pas en place).
  app.get("/api/absences", { preHandler: app.requireAuth }, async (request, reply) => {
    const q = request.query || {};
    const klassId = q.klassId ? Number(q.klassId) : null;
    if (q.klassId && !Number.isInteger(klassId)) return reply.code(400).send({ error: "klassId invalide" });
    if (!klassId && request.user?.isAdmin !== true) {
      return reply.code(403).send({ error: "Vue toutes classes réservée aux administrateurs" });
    }
    if (!parseISO(q.from) || !parseISO(q.to)) {
      return reply.code(400).send({ error: "from et to doivent être au format AAAA-MM-JJ" });
    }
    const today = parseISO(q.today) ? q.today : aujourdhuiISO();

    const rows = await prisma.attendance.findMany({
      where: {
        statut: { in: ["absent", "retard"] },
        session: { date: { gte: q.from, lte: q.to }, ...(klassId ? { klassId } : {}) },
      },
      select: {
        id: true, studentId: true, statut: true, justifie: true,
        session: { select: { date: true, startTime: true, presenceAt: true, klassId: true } },
      },
    });

    const jours = groupByStudentDay(rows);
    if (!jours.length) return { from: q.from, to: q.to, today, seuilAlerte: SEUIL_ALERTE_JOURS, jours: [] };

    const eleves = await prisma.student.findMany({
      where: { id: { in: [...new Set(jours.map((j) => j.studentId))] } },
      select: {
        id: true, prenom: true, nom: true, contactTel: true, contactEmail: true,
        klass: { select: { id: true, nom: true } },
      },
    });
    const parEleve = new Map(eleves.map((e) => [e.id, e]));

    return {
      from: q.from, to: q.to, today, seuilAlerte: SEUIL_ALERTE_JOURS,
      jours: jours.map((j) => {
        const e = parEleve.get(j.studentId);
        return {
          ...j,
          prenom: e?.prenom ?? null,
          nom: e?.nom ?? null,
          klassId: e?.klass?.id ?? null,
          klassNom: e?.klass?.nom ?? null,
          contactTel: e?.contactTel ?? null,
          contactEmail: e?.contactEmail ?? null,
          alerte: estEnAlerte(j, today),
        };
      }),
    };
  });

  // ── Encodage central : marquer des élèves absents, heure par heure ────────
  app.post(
    "/api/absences/central",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant", "educateur") },
    async (request, reply) => {
      const body = request.body || {};
      const klassId = Number(body.klassId);
      if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "klassId requis" });
      const dt = parseISO(body.date);
      if (!dt) return reply.code(400).send({ error: "date doit être au format AAAA-MM-JJ" });

      const studentIds = Array.isArray(body.studentIds) ? body.studentIds.filter(Number.isInteger) : [];
      const slotIds = Array.isArray(body.slotIds) ? body.slotIds.filter(Number.isInteger) : [];
      if (!studentIds.length) return reply.code(400).send({ error: "Choisissez au moins un élève" });
      if (!slotIds.length) return reply.code(400).send({ error: "Choisissez au moins une heure de cours" });

      const eleves = await prisma.student.findMany({ where: { id: { in: studentIds }, klassId }, select: { id: true } });
      if (eleves.length !== studentIds.length) {
        return reply.code(400).send({ error: "Un élève au moins n'appartient pas à cette classe" });
      }
      const slots = await prisma.scheduleSlot.findMany({ where: { id: { in: slotIds }, klassId } });
      if (slots.length !== slotIds.length) {
        return reply.code(400).send({ error: "Un créneau au moins n'appartient pas à cette classe" });
      }
      const jour = isoWeekday(dt);
      if (slots.some((s) => s.weekday !== jour)) {
        return reply.code(400).send({ error: "Un créneau au moins ne tombe pas ce jour-là" });
      }

      const justifie = body.justifie === true;
      const authorId = request.user?.id ?? null;
      const conflits = [];
      let ecrites = 0;

      for (const slot of slots) {
        // `update: {}` : surtout ne pas toucher presenceAt d'une séance déjà
        // appelée, sinon on ferait croire que le professeur a fait l'appel.
        const session = await prisma.session.upsert({
          where: { slotId_date: { slotId: slot.id, date: body.date } },
          create: { klassId, slotId: slot.id, date: body.date, startTime: slot.startTime },
          update: {},
        });

        for (const studentId of studentIds) {
          const existante = await prisma.attendance.findUnique({
            where: { sessionId_studentId: { sessionId: session.id, studentId } },
          });

          // Séance DÉJÀ appelée : le professeur a constaté sur place. On ne
          // réécrit pas son observation — on la signale au secrétariat.
          if (session.presenceAt && (!existante || existante.statut !== "absent")) {
            conflits.push({
              studentId, startTime: slot.startTime,
              statutConstate: existante ? existante.statut : "present",
            });
            continue;
          }

          if (existante) {
            await prisma.attendance.update({ where: { id: existante.id }, data: { statut: "absent", justifie } });
          } else {
            await prisma.attendance.create({
              data: { sessionId: session.id, studentId, statut: "absent", justifie, authorId },
            });
          }
          ecrites++;
        }
      }

      return { ecrites, conflits, heures: slots.length, eleves: studentIds.length };
    }
  );

  // ── Justifier (ou dé-justifier) TOUTE une journée d'un élève ──────────────
  // Un mot des parents couvre la journée : le geste doit être journalier, sinon
  // il faut le répéter à chaque heure de cours.
  app.put(
    "/api/absences/justifie",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant", "educateur") },
    async (request, reply) => {
      const body = request.body || {};
      const studentId = Number(body.studentId);
      if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "studentId requis" });
      if (!parseISO(body.date)) return reply.code(400).send({ error: "date doit être au format AAAA-MM-JJ" });
      if (typeof body.justifie !== "boolean") {
        return reply.code(400).send({ error: "justifie doit être true ou false" });
      }

      const res = await prisma.attendance.updateMany({
        where: { studentId, statut: "absent", session: { date: body.date } },
        data: { justifie: body.justifie },
      });
      if (!res.count) return reply.code(404).send({ error: "Aucune absence ce jour-là pour cet élève" });
      return { studentId, date: body.date, justifie: body.justifie, heures: res.count };
    }
  );

  // ── Annuler une journée encodée en central ────────────────────────────────
  // Ne retire QUE les absences annoncées (séance non encore appelée) : une
  // absence constatée en classe appartient au professeur, pas au secrétariat.
  app.delete(
    "/api/absences",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant", "educateur") },
    async (request, reply) => {
      const body = request.body || {};
      const studentId = Number(body.studentId);
      if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "studentId requis" });
      if (!parseISO(body.date)) return reply.code(400).send({ error: "date doit être au format AAAA-MM-JJ" });

      const conservees = await prisma.attendance.count({
        where: { studentId, session: { date: body.date, presenceAt: { not: null } } },
      });
      const res = await prisma.attendance.deleteMany({
        where: { studentId, session: { date: body.date, presenceAt: null } },
      });
      return { supprimees: res.count, conservees };
    }
  );
}
