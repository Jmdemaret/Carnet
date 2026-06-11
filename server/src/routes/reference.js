import { prisma } from "../prisma.js";

export async function referenceRoutes(app) {
  app.get("/api/periods", { preHandler: app.requireAuth }, async () => {
    const periods = await prisma.period.findMany({ orderBy: { code: "asc" } });
    return periods.map((p) => ({ code: p.code, label: p.label, courante: p.courante }));
  });

  app.get("/api/subjects", { preHandler: app.requireAuth }, async () => {
    const subjects = await prisma.subject.findMany({ where: { active: true }, orderBy: { id: "asc" } });
    return subjects.map((s) => ({ id: s.id, nom: s.nom, abbr: s.abbr, hue: s.hue, pondForm: s.pondForm, pondCert: s.pondCert }));
  });
}
