import { prisma } from "../prisma.js";

// "HH:MM" 24h, zéro-paddé (00:00 → 23:59). Le tri lexical = tri chronologique.
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Valide/normalise l'entrée d'un créneau. partial=true pour un PUT (champs optionnels).
function parseSlotInput(body, { partial = false } = {}) {
  const data = {};
  if (!partial || body.weekday !== undefined) {
    const wd = Number(body.weekday);
    if (!Number.isInteger(wd) || wd < 1 || wd > 7) {
      return { error: "weekday doit être un entier de 1 (lundi) à 7 (dimanche)" };
    }
    data.weekday = wd;
  }
  if (!partial || body.startTime !== undefined) {
    if (typeof body.startTime !== "string" || !TIME_RE.test(body.startTime)) {
      return { error: "startTime doit être au format HH:MM" };
    }
    data.startTime = body.startTime;
  }
  if (body.endTime !== undefined) {
    if (body.endTime === null || body.endTime === "") {
      data.endTime = null;
    } else if (typeof body.endTime !== "string" || !TIME_RE.test(body.endTime)) {
      return { error: "endTime doit être au format HH:MM" };
    } else {
      data.endTime = body.endTime;
    }
  }
  if (body.ordre !== undefined) {
    const o = Number(body.ordre);
    if (!Number.isInteger(o) || o < 0) {
      return { error: "ordre doit être un entier positif ou nul" };
    }
    data.ordre = o;
  }
  return { data };
}

// endTime (s'il existe) doit être strictement après startTime — comparaison
// lexicale valable car les heures sont zéro-paddées.
function endAfterStart(start, end) {
  if (!end) return true;
  return end > start;
}

export async function scheduleRoutes(app) {
  // Lecture de l'horaire d'une classe (auth).
  app.get("/api/classes/:id/schedule", { preHandler: app.requireAuth }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const slots = await prisma.scheduleSlot.findMany({
      where: { klassId },
      orderBy: [{ weekday: "asc" }, { startTime: "asc" }, { ordre: "asc" }],
    });
    return slots;
  });

  // Création d'un créneau (admin).
  app.post("/api/classes/:id/schedule", { preHandler: app.requireAdmin }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });
    const klass = await prisma.klass.findUnique({ where: { id: klassId } });
    if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

    const { error, data } = parseSlotInput(request.body || {});
    if (error) return reply.code(400).send({ error });
    if (data.weekday === undefined || data.startTime === undefined) {
      return reply.code(400).send({ error: "weekday et startTime sont requis" });
    }
    if (!endAfterStart(data.startTime, data.endTime)) {
      return reply.code(400).send({ error: "endTime doit être postérieur à startTime" });
    }
    const slot = await prisma.scheduleSlot.create({ data: { klassId, ordre: 0, ...data } });
    return reply.code(201).send(slot);
  });

  // Modification d'un créneau (admin).
  app.put("/api/schedule/:slotId", { preHandler: app.requireAdmin }, async (request, reply) => {
    const slotId = Number(request.params.slotId);
    if (!Number.isInteger(slotId)) return reply.code(400).send({ error: "ID invalide" });
    const existing = await prisma.scheduleSlot.findUnique({ where: { id: slotId } });
    if (!existing) return reply.code(404).send({ error: "Créneau introuvable" });

    const { error, data } = parseSlotInput(request.body || {}, { partial: true });
    if (error) return reply.code(400).send({ error });
    const start = data.startTime ?? existing.startTime;
    const end = data.endTime !== undefined ? data.endTime : existing.endTime;
    if (!endAfterStart(start, end)) {
      return reply.code(400).send({ error: "endTime doit être postérieur à startTime" });
    }
    const updated = await prisma.scheduleSlot.update({ where: { id: slotId }, data });
    return updated;
  });

  // Suppression d'un créneau (admin).
  app.delete("/api/schedule/:slotId", { preHandler: app.requireAdmin }, async (request, reply) => {
    const slotId = Number(request.params.slotId);
    if (!Number.isInteger(slotId)) return reply.code(400).send({ error: "ID invalide" });
    const existing = await prisma.scheduleSlot.findUnique({ where: { id: slotId } });
    if (!existing) return reply.code(404).send({ error: "Créneau introuvable" });
    await prisma.scheduleSlot.delete({ where: { id: slotId } });
    return { deleted: true };
  });
}
