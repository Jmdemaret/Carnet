import bcrypt from "bcryptjs";
import { prisma } from "../prisma.js";

export async function authRoutes(app) {
  app.post("/api/auth/login", async (request, reply) => {
    const { email, password } = request.body || {};
    if (!email || !password) return reply.code(400).send({ error: "Email et mot de passe requis" });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.actif) return reply.code(401).send({ error: "Identifiants invalides" });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return reply.code(401).send({ error: "Identifiants invalides" });

    const payload = { id: user.id, role: user.role, scope: user.scope, nom: user.nom, email: user.email, isAdmin: user.isAdmin };
    const token = app.jwt.sign(payload, { expiresIn: "12h" });
    return { token, user: payload };
  });

  app.get("/api/auth/me", { preHandler: (req, reply) => app.requireAuth(req, reply) }, async (request, reply) => {
    // Recharge l'utilisateur EN BASE (et non depuis le jeton) pour refléter le
    // droit admin / rôle courant — un jeton ancien reste ainsi utilisable.
    const u = await prisma.user.findUnique({ where: { id: request.user.id } });
    if (!u || !u.actif) return reply.code(401).send({ error: "Compte introuvable ou inactif" });
    return { id: u.id, role: u.role, scope: u.scope, nom: u.nom, email: u.email, isAdmin: u.isAdmin };
  });
}
