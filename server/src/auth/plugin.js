import fastifyJwt from "@fastify/jwt";

export async function authPlugin(app) {
  app.register(fastifyJwt, { secret: process.env.JWT_SECRET || "dev-secret-change-me" });

  app.decorate("requireAuth", async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Non authentifié" });
    }
  });

  app.decorate("requireRole", (...roles) => async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Non authentifié" });
    }
    if (!roles.includes(request.user.role)) {
      return reply.code(403).send({ error: "Accès refusé" });
    }
  });
}
