import { prisma } from "../prisma.js";
import { parseISO, isoDate, isoWeekday, computeOccurrences, evalDateToISO } from "../services/journal.js";

const MONTH_RE = /^\d{4}-\d{2}$/;

// Normalise un champ texte : null si vide/absent, undefined (sentinelle) si type invalide.
function cleanStr(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t === "" ? null : t;
}

export async function journalRoutes(app) {
  // Liste des séances (occurrences pleines + vides) sur une période.
  app.get("/api/classes/:id/journal", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    if (!period) return reply.code(404).send({ error: "Période introuvable" });

    const slots = await prisma.scheduleSlot.findMany({ where: { klassId } });
    const occ = computeOccurrences(slots, period.debut, period.fin);

    const debutISO = isoDate(period.debut);
    const finISO = isoDate(period.fin);
    const sessions = await prisma.session.findMany({
      where: { klassId, date: { gte: debutISO, lte: finISO } },
    });
    const byKey = new Map(sessions.map((s) => [`${s.slotId}|${s.date}`, s]));

    const items = occ.map((o) => {
      const s = byKey.get(`${o.slotId}|${o.date}`) || null;
      return {
        slotId: o.slotId,
        date: o.date,
        weekday: o.weekday,
        startTime: o.startTime,
        endTime: o.endTime,
        sessionId: s ? s.id : null,
        titre: s ? s.titre : null,
        contenu: s ? s.contenu : null,
        devoirs: s ? s.devoirs : null,
        devoirEcheance: s ? s.devoirEcheance : null,
        filled: !!(s && (s.titre || s.contenu || s.devoirs)),
      };
    });
    return { period: periodCode, debut: debutISO, fin: finISO, count: items.length, items };
  });

  // Upsert d'une séance rattachée à un créneau (clé slotId + date).
  app.put("/api/sessions", { preHandler: app.requireAuth }, async (request, reply) => {
    const body = request.body || {};
    const slotId = Number(body.slotId);
    if (!Number.isInteger(slotId)) return reply.code(400).send({ error: "slotId requis" });
    const slot = await prisma.scheduleSlot.findUnique({ where: { id: slotId } });
    if (!slot) return reply.code(404).send({ error: "Créneau introuvable" });

    const dt = parseISO(body.date);
    if (!dt) return reply.code(400).send({ error: "date doit être au format AAAA-MM-JJ" });
    if (isoWeekday(dt) !== slot.weekday) {
      return reply.code(400).send({ error: "La date ne correspond pas au jour du créneau" });
    }

    const titre = cleanStr(body.titre);
    const contenu = cleanStr(body.contenu);
    const devoirs = cleanStr(body.devoirs);
    if (titre === undefined || contenu === undefined || devoirs === undefined) {
      return reply.code(400).send({ error: "titre/contenu/devoirs doivent être du texte" });
    }
    let devoirEcheance = null;
    if (body.devoirEcheance !== undefined && body.devoirEcheance !== null && body.devoirEcheance !== "") {
      if (!parseISO(body.devoirEcheance)) {
        return reply.code(400).send({ error: "devoirEcheance doit être au format AAAA-MM-JJ" });
      }
      devoirEcheance = body.devoirEcheance;
    }

    const data = { titre, contenu, devoirs, devoirEcheance };
    const session = await prisma.session.upsert({
      where: { slotId_date: { slotId, date: body.date } },
      create: { klassId: slot.klassId, slotId, date: body.date, ...data },
      update: data,
    });
    return session;
  });

  // Effacement d'une séance.
  app.delete("/api/sessions/:id", { preHandler: app.requireAuth }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
    const existing = await prisma.session.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: "Séance introuvable" });
    // Le bouton « Effacer » du journal est à un tap et la suppression cascade
    // sur les présences : on refuse plutôt que de perdre un appel en silence.
    const presences = await prisma.attendance.count({ where: { sessionId: id } });
    if (presences) {
      return reply.code(409).send({ error: "Présence déjà encodée pour cette séance — effacez d'abord l'appel." });
    }
    await prisma.session.delete({ where: { id } });
    return { deleted: true };
  });

  // Agenda d'un mois : séances + échéances de devoirs + évaluations, agrégés par jour.
  app.get("/api/classes/:id/agenda", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const month = request.query.month;
    if (!MONTH_RE.test(month || "")) return reply.code(400).send({ error: "month doit être au format AAAA-MM" });
    const [y, mo] = month.split("-").map(Number);
    if (mo < 1 || mo > 12) return reply.code(400).send({ error: "mois invalide" });

    const start = new Date(Date.UTC(y, mo - 1, 1));
    const end = new Date(Date.UTC(y, mo, 0)); // dernier jour du mois
    const startISO = isoDate(start);
    const endISO = isoDate(end);

    const slots = await prisma.scheduleSlot.findMany({ where: { klassId } });
    const occ = computeOccurrences(slots, start, end);

    const sessionsInMonth = await prisma.session.findMany({ where: { klassId, date: { gte: startISO, lte: endISO } } });
    const sByKey = new Map(sessionsInMonth.map((s) => [`${s.slotId}|${s.date}`, s]));
    const devoirs = await prisma.session.findMany({ where: { klassId, devoirEcheance: { gte: startISO, lte: endISO } } });
    const evals = await prisma.evaluation.findMany({ where: { klassId }, include: { period: true, subject: true } });

    const byDate = {};
    const ensure = (d) => (byDate[d] ||= { seances: [], devoirs: [], evaluations: [] });

    for (const o of occ) {
      const s = sByKey.get(`${o.slotId}|${o.date}`) || null;
      ensure(o.date).seances.push({
        slotId: o.slotId, date: o.date, weekday: o.weekday, startTime: o.startTime, endTime: o.endTime,
        titre: s ? s.titre : null, contenu: s ? s.contenu : null, devoirs: s ? s.devoirs : null,
        devoirEcheance: s ? s.devoirEcheance : null,
        filled: !!(s && (s.titre || s.contenu || s.devoirs)), sessionId: s ? s.id : null,
      });
    }
    for (const d of devoirs) {
      ensure(d.devoirEcheance).devoirs.push({ sessionId: d.id, sessionDate: d.date, titre: d.titre, devoirs: d.devoirs });
    }
    for (const e of evals) {
      const iso = evalDateToISO(e.date, e.period);
      if (iso && iso >= startISO && iso <= endISO) {
        ensure(iso).evaluations.push({ id: e.id, titre: e.titre, type: e.type, subject: e.subject.nom, abbr: e.subject.abbr, hue: e.subject.hue });
      }
    }

    return { month, year: y, monthIndex: mo, startISO, endISO, byDate };
  });
}
