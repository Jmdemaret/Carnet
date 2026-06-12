import { prisma } from "../prisma.js";
import { buildBulletinData } from "./students.js";
import { buildRemarkPrompt, SYSTEM_PROMPT, buildTemplateRemark } from "../services/remark.js";
import { studentTrend } from "./classes.js";
import { generateText } from "../services/ai-provider.js";

// Charge la config IA active (DB) avec repli sur ANTHROPIC_API_KEY (rétrocompat).
async function loadAiConfig() {
  const row = await prisma.aiConfig.findFirst();
  if (row && row.enabled && row.apiKey) {
    return { provider: row.provider, apiKey: row.apiKey, model: row.model || null };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return { provider: "anthropic", apiKey: process.env.ANTHROPIC_API_KEY, model: "claude-haiku-4-5" };
  }
  return null;
}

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
      const engine = request.query.engine || "template";

      // Assemble bulletin context (needed for both template and IA paths)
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
      const hasAmen = amenagements.length > 0;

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
      const comportementPos = behaviorEntries.filter((b) => b.type === "pos").length;
      const comportementNeg = behaviorEntries.filter((b) => b.type === "neg").length;

      // Compute best and weakest subjects (non-null pondere)
      const withPondere = results.filter((r) => r.pondere != null);
      let best = null;
      let weakest = null;
      if (withPondere.length > 0) {
        const sorted = [...withPondere].sort((a, b) => b.pondere - a.pondere);
        best = sorted[0].subject.nom;
        weakest = sorted[sorted.length - 1].subject.nom;
      }

      // Trend vs previous period
      const tend = await studentTrend(studentId, periodCode);

      // ── Template path (default, no API key needed) ────────────────────────
      if (engine !== "ia") {
        const templateCtx = {
          prenom: student.prenom,
          moy,
          tend: tend ?? 0,
          best,
          weakest,
          hasAmen,
          comportementPos,
          comportementNeg,
        };
        return { remark: buildTemplateRemark(templateCtx), engine: "template" };
      }

      // ── IA path (opt-in) ──────────────────────────────────────────────────
      const aiConfig = await loadAiConfig();
      if (!aiConfig) {
        return reply.code(503).send({ error: "IA non configurée. Renseigne un fournisseur et une clé dans Administration → Paramètres → Assistant IA." });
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

      try {
        const remark = await generateText(aiConfig, SYSTEM_PROMPT, userPrompt, { maxTokens: 400 });
        return { remark, engine: "ia", provider: aiConfig.provider };
      } catch (e) {
        request.log?.error?.(e);
        return reply.code(502).send({ error: "Échec de la génération IA" });
      }
    }
  );
}
