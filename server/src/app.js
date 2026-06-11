import Fastify from "fastify";

export function buildApp(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });

  app.get("/api/health", async () => ({ ok: true }));

  return app;
}
