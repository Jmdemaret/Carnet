import Fastify from "fastify";
import { authPlugin } from "./auth/plugin.js";
import { authRoutes } from "./auth/routes.js";

export function buildApp(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

  app.register(async (instance) => {
    await authPlugin(instance);
    instance.get("/api/health", async () => ({ ok: true }));
    await authRoutes(instance);
  });

  return app;
}
