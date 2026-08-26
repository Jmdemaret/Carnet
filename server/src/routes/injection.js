import { prisma } from "../prisma.js";
import { processCopies, summarize } from "../services/injection.js";
import { extractFromImage } from "../services/vision-ocr.js";

// Injection « scan » : lit des copies d'évaluation MANUSCRITES avec un modèle de
// vision LOCAL (Ollama), rapproche chaque copie d'un élève de la classe, et
// renvoie une PROPOSITION à valider — niveau de confiance par ligne.
//
// Rien n'est persisté ici (humain dans la boucle). La validation finale
// (étape 4 du module Injection) réutilise les endpoints existants :
//   POST /api/classes/:id/evaluations      (crée l'évaluation)
//   PUT  /api/evaluations/:id/grades       (enregistre les cotes validées)
export async function injectionRoutes(app) {
  app.post(
    "/api/classes/:id/injection/scan",
    { preHandler: app.requireRole("direction", "titulaire", "enseignant") },
    async (request, reply) => {
      const klassId = Number(request.params.id);
      if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });

      const body = request.body || {};
      const copies = Array.isArray(body.copies) ? body.copies : null;
      if (!copies || copies.length === 0) {
        return reply.code(400).send({ error: "copies[] attendu ({ filename, imageBase64 })" });
      }
      if (copies.length > 60) {
        return reply.code(400).send({ error: "Trop de copies en une fois (max 60)" });
      }

      const klass = await prisma.klass.findUnique({ where: { id: klassId } });
      if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

      const roster = await prisma.student.findMany({
        where: { klassId },
        select: { id: true, prenom: true, nom: true },
        orderBy: { nom: "asc" },
      });

      const sections = Array.isArray(body.sections) ? body.sections : [];
      // La vision tourne en LOCAL (Ollama). Chaque copie est lue séparément ;
      // une copie illisible n'interrompt pas le lot (statut "error" sur la ligne).
      const visionFn = (imageBase64) =>
        extractFromImage(imageBase64, { sections, model: body.model, baseUrl: body.baseUrl });

      const rows = await processCopies(copies, roster, {
        visionFn,
        matchThreshold: typeof body.matchThreshold === "number" ? body.matchThreshold : 0.6,
      });

      return { klassId, summary: summarize(rows), rows };
    }
  );
}
