import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "../prisma.js";
import { buildBulletinData } from "./students.js";
import { buildRemarkPrompt, SYSTEM_PROMPT } from "../services/remark.js";

export async function aiRoutes(app) {
  app.post(
    "/api/students/:id/bulletin/remark",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const studentId = Number(request.params.id);
      if (!Number.isInteger(studentId) || isNaN(studentId)) {
        return reply.code(400).send({ error: "ID invalide" });
      }

      const periodCode = request.query.period || "P2";

      // Guard: API key must be present before constructing the client
      if (!process.env.ANTHROPIC_API_KEY) {
        return reply.code(503).send({ error: "IA non configurée (ANTHROPIC_API_KEY absente)" });
      }

      // Assemble bulletin context
      const bulletinData = await buildBulletinData(studentId, periodCode);
      if (!bulletinData) {
        return reply.code(404).send({ error: "Élève introuvable" });
      }

      const { student, klass, moy, results } = bulletinData;

      // Aménagements: load troubles for this student
      const studentRecord = await prisma.student.findUnique({
        where: { id: studentId },
        include: { troubles: { include: { trouble: true } } },
      });
      const amenagements = studentRecord
        ? studentRecord.troubles.map((t) => t.trouble.label)
        : [];

      // Comportement récent
      const behaviorEntries = await prisma.behaviorEntry.findMany({
        where: { studentId },
        include: { subject: true },
        orderBy: { id: "asc" },
      });
      const comportement = behaviorEntries.map((b) => ({
        type: b.type,
        motif: b.motif,
        matiere: b.subject?.nom ?? "—",
      }));

      // Compute best and weakest subjects (non-null pondere)
      const withPondere = results.filter((r) => r.pondere != null);
      let best = null;
      let weakest = null;
      if (withPondere.length > 0) {
        const sorted = [...withPondere].sort((a, b) => b.pondere - a.pondere);
        best = sorted[0].subject.nom;
        weakest = sorted[sorted.length - 1].subject.nom;
      }

      // Build prompt context
      const ctx = {
        prenom: student.prenom,
        nom: student.nom,
        klass,
        period: periodCode,
        moy,
        results: results.map((r) => ({
          subject: r.subject.nom,
          form: r.form,
          cert: r.cert,
          pondere: r.pondere,
        })),
        best,
        weakest,
        amenagements,
        comportement,
      };

      const userPrompt = buildRemarkPrompt(ctx);

      // Call Anthropic API
      try {
        const client = new Anthropic();
        const msg = await client.messages.create({
          model: "claude-haiku-4-5",
          max_tokens: 400,
          system: SYSTEM_PROMPT,
          messages: [{ role: "user", content: userPrompt }],
        });

        const remark = msg.content
          .filter((b) => b.type === "text")
          .map((b) => b.text)
          .join("")
          .trim();

        return { remark };
      } catch (e) {
        request.log?.error?.(e);
        return reply.code(502).send({ error: "Échec de la génération IA" });
      }
    }
  );
}
