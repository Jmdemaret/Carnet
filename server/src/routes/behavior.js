import { prisma } from "../prisma.js";

const TYPES = new Set(["pos", "neg", "neutre"]);

// Valide/normalise une note de comportement. partial=true pour un PUT.
function parseInput(body, { partial = false } = {}) {
  const data = {};
  if (!partial || body.type !== undefined) {
    if (!TYPES.has(body.type)) return { error: "type doit être pos, neg ou neutre" };
    data.type = body.type;
  }
  if (!partial || body.motif !== undefined) {
    if (typeof body.motif !== "string" || body.motif.trim() === "") return { error: "motif requis" };
    data.motif = body.motif.trim();
  }
  if (!partial || body.date !== undefined) {
    if (typeof body.date !== "string" || body.date.trim() === "") return { error: "date requise" };
    data.date = body.date.trim();
  }
  if (body.note !== undefined) {
    data.note = typeof body.note === "string" ? body.note.trim() : "";
  }
  if (body.subjectId !== undefined) {
    if (body.subjectId === null || body.subjectId === "") {
      data.subjectId = null;
    } else {
      const sid = Number(body.subjectId);
      if (!Number.isInteger(sid)) return { error: "subjectId invalide" };
      data.subjectId = sid;
    }
  }
  return { data };
}

export async function behaviorRoutes(app) {
  // Ajout d'une note de comportement à un élève (activité d'enseignement → auth).
  app.post("/api/students/:id/behavior", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });

    const { error, data } = parseInput(request.body || {});
    if (error) return reply.code(400).send({ error });
    if (!data.type || !data.motif || !data.date) {
      return reply.code(400).send({ error: "type, motif et date sont requis" });
    }
    const entry = await prisma.behaviorEntry.create({
      data: {
        studentId, type: data.type, motif: data.motif, date: data.date,
        note: data.note ?? "", subjectId: data.subjectId ?? null,
      },
    });
    return reply.code(201).send(entry);
  });

  app.put("/api/behavior/:id", { preHandler: app.requireAuth }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
    const existing = await prisma.behaviorEntry.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: "Note introuvable" });

    const { error, data } = parseInput(request.body || {}, { partial: true });
    if (error) return reply.code(400).send({ error });
    const updated = await prisma.behaviorEntry.update({ where: { id }, data });
    return updated;
  });

  app.delete("/api/behavior/:id", { preHandler: app.requireAuth }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
    const existing = await prisma.behaviorEntry.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: "Note introuvable" });
    await prisma.behaviorEntry.delete({ where: { id } });
    return { deleted: true };
  });
}
