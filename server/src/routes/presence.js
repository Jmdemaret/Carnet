// presence.js — appel de présence.
//   lot 1 : cours de l'horaire (créneau) — présent = AUCUNE ligne, on ne
//           stocke que les exceptions, `Session.effectif` fige l'effectif.
//   lot 2 : séance PONCTUELLE (hors horaire) — la liste des participants n'est
//           déductible de rien (elle peut mélanger plusieurs classes), donc on
//           écrit UNE ligne par participant, `present` compris.
import { prisma } from "../prisma.js";
import { parseISO, isoWeekday } from "../services/journal.js";
import { TIME_RE } from "../services/presence.js";

const EXCEPTIONS = new Set(["absent", "retard"]);          // cours de l'horaire
const STATUTS = new Set(["present", "absent", "retard"]);  // séance ponctuelle
// Mêmes catégories que routes/behavior.js et le catalogue BehaviorMotif.
const BEHAVIOR_TYPES = new Set(["pos", "neg", "neutre"]);

const cleanStr = (v) => (v == null || v === "" ? null : typeof v === "string" ? v.trim() : undefined);

export async function presenceRoutes(app) {
  // ── Liste d'élèves de TOUTES les classes actives ──────────────────────────
  // Sert au sélecteur de participants d'une séance ponctuelle (sortie, retenue,
  // remplacement) : une seule requête, sans le N+1 de /classes/:id/students.
  app.get("/api/roster", { preHandler: app.requireAuth }, async () => {
    return prisma.klass.findMany({
      where: { active: true },
      orderBy: { id: "asc" },
      select: {
        id: true,
        nom: true,
        students: { select: { id: true, prenom: true, nom: true }, orderBy: [{ nom: "asc" }, { prenom: "asc" }] },
      },
    });
  });

  // ── Journée d'une classe : créneaux + ponctuelles + liste d'élèves ────────
  app.get("/api/classes/:id/presence/day", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const dt = parseISO(request.query.date);
    if (!dt) return reply.code(400).send({ error: "date doit être au format AAAA-MM-JJ" });

    const klass = await prisma.klass.findUnique({ where: { id: klassId } });
    if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

    const weekday = isoWeekday(dt);
    const [slots, roster, sessions] = await Promise.all([
      prisma.scheduleSlot.findMany({
        where: { klassId, weekday },
        orderBy: [{ startTime: "asc" }, { ordre: "asc" }],
      }),
      prisma.student.findMany({
        where: { klassId },
        select: { id: true, prenom: true, nom: true },
        orderBy: [{ nom: "asc" }, { prenom: "asc" }],
      }),
      prisma.session.findMany({
        where: { klassId, date: request.query.date },
        include: { attendances: { select: { id: true, studentId: true, statut: true, justifie: true } } },
      }),
    ]);

    // Notes de comportement/participation saisies pendant l'appel de ces séances.
    const comportements = sessions.length
      ? await prisma.behaviorEntry.findMany({
          where: { sessionId: { in: sessions.map((s) => s.id) } },
          select: { id: true, sessionId: true, studentId: true, motif: true, type: true },
        })
      : [];
    const parSession = new Map();
    for (const b of comportements) {
      if (!parSession.has(b.sessionId)) parSession.set(b.sessionId, []);
      parSession.get(b.sessionId).push(b);
    }

    const bySlot = new Map(sessions.filter((s) => s.slotId != null).map((s) => [s.slotId, s]));
    const courses = slots.map((slot) => {
      const s = bySlot.get(slot.id);
      return {
        slotId: slot.id,
        startTime: slot.startTime,
        endTime: slot.endTime,
        sessionId: s ? s.id : null,
        presenceAt: s ? s.presenceAt : null,
        effectif: s ? s.effectif : null,
        exceptions: s ? s.attendances : [],
        participations: s ? parSession.get(s.id) ?? [] : [],
      };
    });

    const ponctuelles = sessions
      .filter((s) => s.slotId == null && s.presenceAt != null)
      .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))
      .map((s) => ({
        sessionId: s.id,
        titre: s.titre,
        startTime: s.startTime,
        presenceAt: s.presenceAt,
        effectif: s.effectif,
        participants: s.attendances,
        participations: parSession.get(s.id) ?? [],
      }));

    return { date: request.query.date, weekday, roster, courses, ponctuelles };
  });

  // ── Appel d'un cours de l'horaire ─────────────────────────────────────────
  app.put(
    "/api/presence",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const body = request.body || {};
      const slotId = Number(body.slotId);
      if (!Number.isInteger(slotId)) return reply.code(400).send({ error: "slotId requis" });

      const slot = await prisma.scheduleSlot.findUnique({ where: { id: slotId } });
      if (!slot) return reply.code(404).send({ error: "Créneau introuvable" });

      const dt = parseISO(body.date);
      if (!dt) return reply.code(400).send({ error: "date doit être au format AAAA-MM-JJ" });
      // Même garde que l'upsert de séance : une date doit tomber le bon jour.
      if (isoWeekday(dt) !== slot.weekday) {
        return reply.code(400).send({ error: "La date ne correspond pas au jour du créneau" });
      }

      const exceptions = Array.isArray(body.exceptions) ? body.exceptions : null;
      if (!exceptions) return reply.code(400).send({ error: "Corps invalide : exceptions[] attendu" });

      const roster = await prisma.student.findMany({ where: { klassId: slot.klassId }, select: { id: true } });
      const valides = new Set(roster.map((s) => s.id));
      const vus = new Set();
      for (const e of exceptions) {
        if (!e || !valides.has(e.studentId)) {
          return reply.code(400).send({ error: `Élève ${e?.studentId} hors de cette classe` });
        }
        if (vus.has(e.studentId)) {
          return reply.code(400).send({ error: `Élève ${e.studentId} présent deux fois dans l'appel` });
        }
        vus.add(e.studentId);
        if (!EXCEPTIONS.has(e.statut)) {
          return reply.code(400).send({ error: `Statut invalide '${e.statut}' (attendu absent|retard)` });
        }
      }

      const authorId = request.user?.id ?? null;
      // Horodatage SERVEUR : une trace posée par le client, sans fuseau ni
      // auteur, aurait l'apparence d'une preuve sans en être une.
      const presenceAt = new Date();

      const session = await prisma.$transaction(async (tx) => {
        const s = await tx.session.upsert({
          where: { slotId_date: { slotId, date: body.date } },
          create: {
            klassId: slot.klassId,
            slotId,
            date: body.date,
            startTime: slot.startTime,
            presenceAt,
            effectif: roster.length,
          },
          update: { startTime: slot.startTime, presenceAt, effectif: roster.length },
        });
        // Remplacement intégral : l'appel qu'on vient d'envoyer fait foi.
        await tx.attendance.deleteMany({ where: { sessionId: s.id } });
        if (exceptions.length) {
          await tx.attendance.createMany({
            data: exceptions.map((e) => ({
              sessionId: s.id,
              studentId: e.studentId,
              statut: e.statut,
              justifie: e.justifie === true,
              authorId,
            })),
          });
        }
        return s;
      });

      return {
        sessionId: session.id,
        presenceAt: session.presenceAt,
        effectif: session.effectif,
        exceptions: exceptions.length,
      };
    }
  );

  // ── Appel d'une séance PONCTUELLE (hors horaire) ──────────────────────────
  // Remédiation, retenue, sortie, remplacement. Les participants peuvent venir
  // de plusieurs classes ; `klassId` n'est que la classe PORTEUSE (rattachement
  // de la séance) — la vérité sur les participants est dans Attendance.
  app.put(
    "/api/presence/ponctuelle",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const body = request.body || {};
      const klassId = Number(body.klassId);
      if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "klassId requis" });
      const klass = await prisma.klass.findUnique({ where: { id: klassId } });
      if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

      if (!parseISO(body.date)) return reply.code(400).send({ error: "date doit être au format AAAA-MM-JJ" });
      if (!TIME_RE.test(String(body.startTime))) {
        return reply.code(400).send({ error: "startTime doit être au format HH:MM" });
      }
      const titre = cleanStr(body.titre);
      if (titre === undefined) return reply.code(400).send({ error: "titre doit être du texte" });

      const participants = Array.isArray(body.participants) ? body.participants : null;
      if (!participants || !participants.length) {
        return reply.code(400).send({ error: "Corps invalide : participants[] non vide attendu" });
      }

      const ids = participants.map((p) => p?.studentId).filter(Number.isInteger);
      const connus = await prisma.student.findMany({ where: { id: { in: ids } }, select: { id: true } });
      const valides = new Set(connus.map((s) => s.id));
      const vus = new Set();
      for (const p of participants) {
        if (!p || !valides.has(p.studentId)) {
          return reply.code(400).send({ error: `Élève ${p?.studentId} introuvable` });
        }
        if (vus.has(p.studentId)) {
          return reply.code(400).send({ error: `Élève ${p.studentId} présent deux fois` });
        }
        vus.add(p.studentId);
        if (!STATUTS.has(p.statut)) {
          return reply.code(400).send({ error: `Statut invalide '${p.statut}' (attendu present|absent|retard)` });
        }
      }

      const authorId = request.user?.id ?? null;
      const presenceAt = new Date();

      // ponytail: unicité (klassId, date, startTime, slotId=null) imposée en
      // CODE — Prisma ne sait pas déclarer d'index unique PARTIEL, et en poser
      // un en SQL brut créerait une dérive de schéma permanente. Application
      // mono-utilisateur : aucune concurrence à arbitrer. Si l'app devient
      // multi-utilisateurs, ajouter l'index partiel et gérer l'erreur d'unicité.
      const session = await prisma.$transaction(async (tx) => {
        const existante = await tx.session.findFirst({
          where: { klassId, date: body.date, startTime: body.startTime, slotId: null },
        });
        const data = { titre, presenceAt, effectif: participants.length };
        const s = existante
          ? await tx.session.update({ where: { id: existante.id }, data })
          : await tx.session.create({
              data: { klassId, slotId: null, date: body.date, startTime: body.startTime, ...data },
            });
        await tx.attendance.deleteMany({ where: { sessionId: s.id } });
        await tx.attendance.createMany({
          data: participants.map((p) => ({
            sessionId: s.id,
            studentId: p.studentId,
            statut: p.statut,
            justifie: p.justifie === true,
            authorId,
          })),
        });
        return s;
      });

      return {
        sessionId: session.id,
        titre: session.titre,
        startTime: session.startTime,
        presenceAt: session.presenceAt,
        effectif: session.effectif,
        participants: participants.length,
      };
    }
  );

  // ── Participation / comportement saisi PENDANT l'appel ────────────────────
  // Un tap = une note, un second tap l'enlève. Fonctionne sur un élève PRÉSENT :
  // c'est précisément la fonctionnalité demandée, et deux des trois conceptions
  // étudiées la rendaient impossible en réservant l'affordance aux absents.
  app.post(
    "/api/presence/:sessionId/participation",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const sessionId = Number(request.params.sessionId);
      if (!Number.isInteger(sessionId)) return reply.code(400).send({ error: "ID invalide" });
      const session = await prisma.session.findUnique({ where: { id: sessionId } });
      if (!session) return reply.code(404).send({ error: "Séance introuvable" });

      const body = request.body || {};
      const studentId = Number(body.studentId);
      if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "studentId requis" });
      const student = await prisma.student.findUnique({ where: { id: studentId } });
      if (!student) return reply.code(404).send({ error: "Élève introuvable" });

      if (!BEHAVIOR_TYPES.has(body.type)) {
        return reply.code(400).send({ error: "type doit être pos, neg ou neutre" });
      }
      const motif = cleanStr(body.motif);
      if (!motif) return reply.code(400).send({ error: "motif requis" });

      // Bascule : même séance + même élève + même motif => on retire.
      const existante = await prisma.behaviorEntry.findFirst({ where: { sessionId, studentId, motif } });
      if (existante) {
        await prisma.behaviorEntry.delete({ where: { id: existante.id } });
        return { marked: false };
      }
      const entry = await prisma.behaviorEntry.create({
        data: { studentId, sessionId, date: session.date, type: body.type, motif, note: "" },
      });
      return reply.code(201).send({ marked: true, id: entry.id, motif, type: entry.type });
    }
  );

  // ── Justifier une absence APRÈS COUP ──────────────────────────────────────
  // Le justificatif arrive après le cours : on qualifie le FAIT (absent) sans
  // jamais le réécrire. Reste sans effet sur les cotes — voir
  // attendanceToGradeStatus, qui n'alimente qu'un indice de lecture.
  app.put(
    "/api/attendance/:id/justifie",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
      const existante = await prisma.attendance.findUnique({ where: { id } });
      if (!existante) return reply.code(404).send({ error: "Présence introuvable" });
      if (typeof request.body?.justifie !== "boolean") {
        return reply.code(400).send({ error: "justifie doit être true ou false" });
      }
      if (existante.statut !== "absent") {
        return reply.code(400).send({ error: "Seule une absence peut être justifiée" });
      }
      const maj = await prisma.attendance.update({ where: { id }, data: { justifie: request.body.justifie } });
      return { id: maj.id, statut: maj.statut, justifie: maj.justifie };
    }
  );

  // ── Effacer un appel (sortie de secours) ──────────────────────────────────
  // Débloque le 409 posé sur la suppression d'une séance : on efface d'abord
  // l'appel, explicitement, puis la séance redevient supprimable.
  app.delete(
    "/api/presence/:sessionId",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const id = Number(request.params.sessionId);
      if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
      const s = await prisma.session.findUnique({ where: { id } });
      if (!s) return reply.code(404).send({ error: "Séance introuvable" });

      // Une ponctuelle sans contenu pédagogique n'existait que pour l'appel :
      // on la retire entièrement plutôt que de laisser une coquille vide.
      const coquille = s.slotId == null && !s.titre && !s.contenu && !s.devoirs;
      await prisma.$transaction(async (tx) => {
        await tx.attendance.deleteMany({ where: { sessionId: id } });
        if (coquille) await tx.session.delete({ where: { id } });
        else await tx.session.update({ where: { id }, data: { presenceAt: null, effectif: null } });
      });
      return { deleted: true, sessionSupprimee: coquille };
    }
  );
}
