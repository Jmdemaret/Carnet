import { prisma } from "../prisma.js";
import { parseISO, isoDate, isoWeekday, computeOccurrences } from "../services/journal.js";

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
    await prisma.session.delete({ where: { id } });
    return { deleted: true };
  });
}
