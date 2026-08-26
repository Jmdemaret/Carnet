// Route du CORRIGÉ (answer key) d'une évaluation : le prof saisit/charge les
// questions et leurs réponses attendues. La correction (grade-evaluation)
// consomme ensuite ce corrigé. Rien d'automatique : la notation reste validée.
import { prisma } from "../prisma.js";
import { saveAnswerKey, loadAnswerKey } from "../services/answer-key.js";

export async function answerKeyRoutes(app) {
  // ── Charger le corrigé ───────────────────────────────────────────────────
  app.get("/api/evaluations/:id/answer-key", { preHandler: app.requireAuth }, async (request, reply) => {
    const evalId = Number(request.params.id);
    if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
    const ev = await prisma.evaluation.findUnique({ where: { id: evalId } });
    if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });
    return loadAnswerKey(evalId);
  });

  // ── Enregistrer (remplacer) le corrigé ───────────────────────────────────
  app.put(
    "/api/evaluations/:id/answer-key",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const evalId = Number(request.params.id);
      if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
      const ev = await prisma.evaluation.findUnique({ where: { id: evalId } });
      if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });

      const body = request.body || {};
      if (!Array.isArray(body.questions)) return reply.code(400).send({ error: "Corps invalide : questions[] attendu" });

      for (let i = 0; i < body.questions.length; i++) {
        const q = body.questions[i];
        const where = `Question ${i + 1}`;
        if (!q || !["closed", "open"].includes(q.type)) {
          return reply.code(400).send({ error: `${where} : type doit être 'closed' ou 'open'` });
        }
        if (typeof q.points !== "number" || Number.isNaN(q.points) || q.points < 0) {
          return reply.code(400).send({ error: `${where} : points invalide (nombre ≥ 0 attendu)` });
        }
        if (q.type === "closed") {
          const acc = Array.isArray(q.accepted) ? q.accepted.filter((a) => String(a ?? "").trim()) : [];
          if (!acc.length) return reply.code(400).send({ error: `${where} (fermée) : au moins une réponse acceptée` });
        } else {
          const hasModel = q.modelAnswer != null && String(q.modelAnswer).trim() !== "";
          const hasKw = Array.isArray(q.keywords) && q.keywords.filter((k) => String(k ?? "").trim()).length > 0;
          if (!hasModel && !hasKw) {
            return reply.code(400).send({ error: `${where} (ouverte) : fournir une réponse de référence ou des mots-clés` });
          }
        }
      }

      const saved = await saveAnswerKey(evalId, body.questions);
      return reply.code(200).send({ saved: saved.length, questions: saved });
    }
  );
}
