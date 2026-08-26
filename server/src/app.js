import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { authPlugin } from "./auth/plugin.js";
import { authRoutes } from "./auth/routes.js";
import { referenceRoutes } from "./routes/reference.js";
import { classRoutes } from "./routes/classes.js";
import { studentRoutes } from "./routes/students.js";
import { evaluationRoutes } from "./routes/evaluations.js";
import { injectionRoutes } from "./routes/injection.js";
import { answerKeyRoutes } from "./routes/answer-key.js";
import { correctionRoutes } from "./routes/correction.js";
import { presenceRoutes } from "./routes/presence.js";
import { absencesRoutes } from "./routes/absences.js";
import { adminRoutes } from "./routes/admin.js";
import { analyseRoutes } from "./routes/analyse.js";
import { aiRoutes } from "./routes/ai.js";
import { scheduleRoutes } from "./routes/schedule.js";
import { journalRoutes } from "./routes/journal.js";
import { behaviorRoutes } from "./routes/behavior.js";

export function buildApp(opts = {}) {
  // bodyLimit relevé : les scans envoient des images en base64 (injection +
  // correction). Le défaut Fastify (1 Mo) faisait échouer l'upload des copies
  // (413 → « Failed to fetch » côté navigateur). 50 Mo couvre un lot raisonnable.
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 50 * 1024 * 1024 });

  // Register auth + routes on the top-level app (not a nested scope) so the
  // jwt decorator and requireAuth/requireRole are app-wide and testable.
  // These plugin/route functions register synchronously (no await points),
  // so the deferred registrations resolve at app.ready().
  authPlugin(app);
  app.get("/api/health", async () => ({ ok: true }));
  authRoutes(app);
  referenceRoutes(app);
  classRoutes(app);
  studentRoutes(app);
  evaluationRoutes(app);
  injectionRoutes(app);
  answerKeyRoutes(app);
  correctionRoutes(app);
  presenceRoutes(app);
  absencesRoutes(app);
  adminRoutes(app);
  analyseRoutes(app);
  aiRoutes(app);
  scheduleRoutes(app);
  journalRoutes(app);
  behaviorRoutes(app);

  // ── Service unique (déploiement conteneurisé) ────────────────────────────
  // Le serveur sert aussi le frontend construit : un seul hébergement, aucune
  // URL d'API à recopier, aucun CORS. En local, Vite s'en charge — WEB_DIR
  // n'est pas défini et toute cette branche reste inerte, tests compris.
  const webDir = opts.webDir ?? process.env.WEB_DIR;
  if (webDir) {
    app.register(fastifyStatic, { root: webDir });
    // Application monopage : une route inconnue rend index.html, SAUF sous
    // /api où l'on veut une vraie erreur JSON et non une page HTML.
    app.setNotFoundHandler((request, reply) => {
      if (request.raw.url && request.raw.url.startsWith("/api/")) {
        return reply.code(404).send({ error: "Not Found" });
      }
      return reply.sendFile("index.html");
    });
  }

  return app;
}
