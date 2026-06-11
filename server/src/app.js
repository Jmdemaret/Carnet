import Fastify from "fastify";
import { authPlugin } from "./auth/plugin.js";
import { authRoutes } from "./auth/routes.js";
import { referenceRoutes } from "./routes/reference.js";
import { classRoutes } from "./routes/classes.js";
import { studentRoutes } from "./routes/students.js";

export function buildApp(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

  app.register(async (instance) => {
    await authPlugin(instance);
    instance.get("/api/health", async () => ({ ok: true }));
    await authRoutes(instance);
    await referenceRoutes(instance);
    await classRoutes(instance);
    await studentRoutes(instance);
  });

  return app;
}
