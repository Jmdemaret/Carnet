import fastifyJwt from "@fastify/jwt";
import { prisma } from "../prisma.js";

export async function authPlugin(app) {
  app.register(fastifyJwt, { secret: process.env.JWT_SECRET || "dev-secret-change-me" });

  app.decorate("requireAuth", async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Non authentifié" });
    }
  });

  app.decorate("requireAdmin", async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Non authentifié" });
    }
    // Résout le droit admin courant EN BASE (résilient à un jeton ancien émis
    // avant l'ajout du claim isAdmin, et reflète une révocation immédiate).
    let isAdmin = request.user.isAdmin === true;
    try {
      const u = await prisma.user.findUnique({ where: { id: request.user.id }, select: { isAdmin: true, actif: true } });
      if (!u) return reply.code(401).send({ error: "Compte introuvable" });
      if (!u.actif) return reply.code(403).send({ error: "Compte désactivé" });
      isAdmin = u.isAdmin === true; // la base fait foi, pas le claim du jeton
    } catch {
      // DB indisponible : on retombe sur le claim du jeton (résilience).
    }
    if (!isAdmin) {
      return reply.code(403).send({ error: "Accès refusé" });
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
    // Enforce per-role active flag (missing Role row → treat as active)
    try {
      const roleRow = await prisma.role.findUnique({ where: { key: request.user.role } });
      if (roleRow && roleRow.active === false) {
        return reply.code(403).send({ error: "Rôle désactivé" });
      }
    } catch {
      // If DB lookup fails, don't block access
    }
  });
}
