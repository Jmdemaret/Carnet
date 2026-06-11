import Fastify from "fastify";
import { authPlugin } from "./auth/plugin.js";
import { authRoutes } from "./auth/routes.js";
import { referenceRoutes } from "./routes/reference.js";
import { classRoutes } from "./routes/classes.js";
import { studentRoutes } from "./routes/students.js";
import { evaluationRoutes } from "./routes/evaluations.js";
import { adminRoutes } from "./routes/admin.js";
import { analyseRoutes } from "./routes/analyse.js";
import { aiRoutes } from "./routes/ai.js";
import { scheduleRoutes } from "./routes/schedule.js";
import { journalRoutes } from "./routes/journal.js";
import { behaviorRoutes } from "./routes/behavior.js";

export function buildApp(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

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
  adminRoutes(app);
  analyseRoutes(app);
  aiRoutes(app);
  scheduleRoutes(app);
  journalRoutes(app);
  behaviorRoutes(app);

  return app;
}
