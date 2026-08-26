// Route de CORRECTION des copies (Phase 2, flux complet).
// Pour une évaluation AYANT un corrigé : lit chaque copie en LOCAL, rapproche
// l'élève, extrait les réponses par question, les corrige contre le corrigé, et
// renvoie des COTES PROPOSÉES par question + total. Rien n'est persisté : le
// prof valide puis enregistre via PUT /evaluations/:id/grades.
//
// Compose des services déjà testés : loadAnswerKey, extractFromImage (nom),
// matchStudent, extractAnswers (réponses), gradeEvaluation (notation).
import { prisma } from "../prisma.js";
import { loadAnswerKey } from "../services/answer-key.js";
import { extractFromImage } from "../services/vision-ocr.js";
import { extractAnswers, answersToMap } from "../services/answer-extract.js";
import { gradeEvaluation } from "../services/grade-evaluation.js";
import { matchStudent } from "../services/name-match.js";

export async function correctionRoutes(app) {
  app.post(
    "/api/evaluations/:id/correction/scan",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const evalId = Number(request.params.id);
      if (!Number.isInteger(evalId)) return reply.code(400).send({ error: "ID invalide" });
      const ev = await prisma.evaluation.findUnique({ where: { id: evalId } });
      if (!ev) return reply.code(404).send({ error: "Évaluation introuvable" });

      const body = request.body || {};
      const copies = Array.isArray(body.copies) ? body.copies : null;
      if (!copies || !copies.length) return reply.code(400).send({ error: "Corps invalide : copies[] attendu" });
      if (copies.length > 60) return reply.code(400).send({ error: "Trop de copies (max 60 par lot)" });

      const answerKey = await loadAnswerKey(evalId);
      if (!answerKey.length) return reply.code(400).send({ error: "Définissez d'abord le corrigé de cette évaluation." });

      const roster = await prisma.student.findMany({
        where: { klassId: ev.klassId },
        select: { id: true, prenom: true, nom: true },
      });

      // Options vision/LLM (tout local ; surchargeables pour les tests/debug).
      const visionOpts = {};
      if (body.baseUrl) visionOpts.baseUrl = body.baseUrl;
      if (body.model) visionOpts.model = body.model;
      const gradeOpts = {};
      if (body.baseUrl) gradeOpts.baseUrl = body.baseUrl;
      if (body.textModel) gradeOpts.model = body.textModel;

      const rows = [];
      for (const c of copies) {
        const filename = c?.filename || "copie";
        const imageBase64 = c?.imageBase64 ?? "";
        try {
          const meta = await extractFromImage(imageBase64, visionOpts); // nom
          const match = matchStudent(meta.rawName || "", roster);
          const extracted = await extractAnswers(imageBase64, answerKey, visionOpts); // réponses
          const graded = await gradeEvaluation(answerKey, answersToMap(extracted), gradeOpts);

          const ans = new Map(extracted.answers.map((a) => [String(a.questionId), a]));
          const questions = graded.questions.map((q) => {
            const a = ans.get(String(q.questionId));
            return { ...q, text: a ? a.text : null, readConfidence: a ? a.confidence : 0 };
          });

          rows.push({
            filename,
            rawName: meta.rawName || null,
            studentId: match.studentId,
            matchScore: match.score,
            candidates: match.candidates,
            status: match.status,
            total: graded.total,
            max: graded.max,
            confidence: graded.confidence,
            needsReview: graded.needsReview,
            questions,
          });
        } catch (e) {
          rows.push({
            filename, rawName: null, studentId: null, matchScore: 0, candidates: [], status: "error",
            total: 0, max: 0, confidence: 0, needsReview: [], questions: [], error: e.message,
          });
        }
      }

      const summary = {
        total: rows.length,
        matched: rows.filter((r) => r.status === "matched").length,
        ambiguous: rows.filter((r) => r.status === "ambiguous").length,
        unmatched: rows.filter((r) => r.status === "unmatched").length,
        errors: rows.filter((r) => r.status === "error").length,
      };

      return {
        evalId,
        max: answerKey.reduce((s, q) => s + (Number(q.points) || 0), 0),
        key: answerKey.map((q) => ({ id: q.id, prompt: q.prompt, points: q.points, type: q.type })),
        summary,
        rows,
      };
    }
  );
}
