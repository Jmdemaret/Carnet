import bcrypt from "bcryptjs";
import { prisma } from "../prisma.js";
import { dumpAll, restoreAll, looksLikeDump } from "../services/snapshot.js";

const VALID_ROLES = ["direction", "titulaire", "enseignant", "educateur"];
const VALID_CATEGORIES = ["pos", "neg", "neutre"];

export async function adminRoutes(app) {
  // ──────────────────────────────────────────────
  // SUBJECTS
  // ──────────────────────────────────────────────

  app.get("/api/admin/subjects", { preHandler: app.requireAuth }, async () => {
    return prisma.subject.findMany({ orderBy: { id: "asc" } });
  });

  app.post("/api/admin/subjects", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { nom, abbr, hue, pondForm, pondCert, certOnly } = request.body || {};
    if (!nom || typeof nom !== "string" || nom.trim() === "") {
      return reply.code(400).send({ error: "nom est requis et non vide" });
    }
    if (!abbr || typeof abbr !== "string" || abbr.trim() === "") {
      return reply.code(400).send({ error: "abbr est requis et non vide" });
    }
    const hueInt = Number(hue);
    if (!Number.isInteger(hueInt) || hueInt < 0 || hueInt > 360) {
      return reply.code(400).send({ error: "hue doit être un entier entre 0 et 360" });
    }
    const pF = Number(pondForm);
    const pC = Number(pondCert);
    if (!Number.isInteger(pF) || !Number.isInteger(pC) || pF + pC !== 100) {
      return reply.code(400).send({ error: "pondForm + pondCert doit être égal à 100" });
    }
    const subject = await prisma.subject.create({
      data: { nom: nom.trim(), abbr: abbr.trim(), hue: hueInt, pondForm: pF, pondCert: pC, active: true, certOnly: Boolean(certOnly) },
    });
    return reply.code(201).send(subject);
  });

  app.put("/api/admin/subjects/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });

    const body = request.body || {};
    const data = {};

    if (body.nom !== undefined) {
      if (typeof body.nom !== "string" || body.nom.trim() === "") {
        return reply.code(400).send({ error: "nom ne peut pas être vide" });
      }
      data.nom = body.nom.trim();
    }
    if (body.abbr !== undefined) {
      if (typeof body.abbr !== "string" || body.abbr.trim() === "") {
        return reply.code(400).send({ error: "abbr ne peut pas être vide" });
      }
      data.abbr = body.abbr.trim();
    }
    if (body.hue !== undefined) {
      const hueInt = Number(body.hue);
      if (!Number.isInteger(hueInt) || hueInt < 0 || hueInt > 360) {
        return reply.code(400).send({ error: "hue doit être un entier entre 0 et 360" });
      }
      data.hue = hueInt;
    }
    if (body.pondForm !== undefined || body.pondCert !== undefined) {
      // If either is provided, validate together using current values as fallback
      const existing = await prisma.subject.findUnique({ where: { id } });
      if (!existing) return reply.code(404).send({ error: "Matière introuvable" });
      const pF = body.pondForm !== undefined ? Number(body.pondForm) : existing.pondForm;
      const pC = body.pondCert !== undefined ? Number(body.pondCert) : existing.pondCert;
      if (!Number.isInteger(pF) || !Number.isInteger(pC) || pF + pC !== 100) {
        return reply.code(400).send({ error: "pondForm + pondCert doit être égal à 100" });
      }
      data.pondForm = pF;
      data.pondCert = pC;
    }
    if (body.active !== undefined) {
      data.active = Boolean(body.active);
    }
    if (body.certOnly !== undefined) {
      data.certOnly = Boolean(body.certOnly);
    }

    const updated = await prisma.subject.update({ where: { id }, data });
    return updated;
  });

  // ──────────────────────────────────────────────
  // CLASSES
  // ──────────────────────────────────────────────

  app.get("/api/admin/classes", { preHandler: app.requireAuth }, async () => {
    const classes = await prisma.klass.findMany({
      include: {
        titulaire: true,
        subjects: { include: { subject: true } },
        _count: { select: { students: true } },
      },
      orderBy: { id: "asc" },
    });
    return classes.map((c) => ({
      id: c.id,
      nom: c.nom,
      niveau: c.niveau,
      titulaireId: c.titulaireId,
      titulaire: c.titulaire ? c.titulaire.nom : null,
      anneeScolaire: c.anneeScolaire,
      active: c.active,
      effectif: c._count.students,
      subjects: c.subjects.map((cs) => ({ id: cs.subject.id, nom: cs.subject.nom })),
    }));
  });

  app.post("/api/admin/classes", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { nom, niveau, titulaireId, anneeScolaire } = request.body || {};
    if (!nom || typeof nom !== "string" || nom.trim() === "") {
      return reply.code(400).send({ error: "nom est requis" });
    }
    if (!niveau || typeof niveau !== "string" || niveau.trim() === "") {
      return reply.code(400).send({ error: "niveau est requis" });
    }
    if (!anneeScolaire || typeof anneeScolaire !== "string" || anneeScolaire.trim() === "") {
      return reply.code(400).send({ error: "anneeScolaire est requise" });
    }
    const data = {
      nom: nom.trim(),
      niveau: niveau.trim(),
      anneeScolaire: anneeScolaire.trim(),
      active: true,
    };
    if (titulaireId != null) {
      data.titulaireId = Number(titulaireId);
    }
    const klass = await prisma.klass.create({ data });
    // Mono-prof : rattache d'emblée les matières actives à la nouvelle classe
    // pour qu'on puisse y créer des évaluations sans étape manuelle.
    const subjects = await prisma.subject.findMany({ where: { active: true }, select: { id: true } });
    if (subjects.length) {
      await prisma.classSubject.createMany({ data: subjects.map((s) => ({ klassId: klass.id, subjectId: s.id })) });
    }
    return reply.code(201).send(klass);
  });

  app.put("/api/admin/classes/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });

    const body = request.body || {};
    const data = {};

    if (body.nom !== undefined) {
      if (typeof body.nom !== "string" || body.nom.trim() === "") {
        return reply.code(400).send({ error: "nom ne peut pas être vide" });
      }
      data.nom = body.nom.trim();
    }
    if (body.niveau !== undefined) {
      if (typeof body.niveau !== "string" || body.niveau.trim() === "") {
        return reply.code(400).send({ error: "niveau ne peut pas être vide" });
      }
      data.niveau = body.niveau.trim();
    }
    if (body.titulaireId !== undefined) {
      data.titulaireId = body.titulaireId != null ? Number(body.titulaireId) : null;
    }
    if (body.active !== undefined) {
      data.active = Boolean(body.active);
    }

    const updated = await prisma.klass.update({ where: { id }, data });
    return updated;
  });

  // Suppression DÉFINITIVE d'une classe et de toutes ses données.
  app.delete("/api/admin/classes/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
    const klass = await prisma.klass.findUnique({ where: { id } });
    if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

    const sids = (await prisma.student.findMany({ where: { klassId: id }, select: { id: true } })).map((s) => s.id);
    const eids = (await prisma.evaluation.findMany({ where: { klassId: id }, select: { id: true } })).map((e) => e.id);
    const gids = (await prisma.grade.findMany({ where: { OR: [{ studentId: { in: sids } }, { evaluationId: { in: eids } }] }, select: { id: true } })).map((g) => g.id);

    await prisma.$transaction([
      prisma.gradeSection.deleteMany({ where: { gradeId: { in: gids } } }),
      prisma.grade.deleteMany({ where: { OR: [{ studentId: { in: sids } }, { evaluationId: { in: eids } }] } }),
      prisma.evaluationSection.deleteMany({ where: { evaluationId: { in: eids } } }),
      prisma.evaluationTheme.deleteMany({ where: { evaluationId: { in: eids } } }),
      prisma.evaluationCompetency.deleteMany({ where: { evaluationId: { in: eids } } }),
      prisma.evaluation.deleteMany({ where: { klassId: id } }),
      // AVANT les séances et les élèves : Attendance référence les deux.
      prisma.attendance.deleteMany({ where: { OR: [{ session: { klassId: id } }, { studentId: { in: sids } }] } }),
      prisma.session.deleteMany({ where: { klassId: id } }),
      prisma.scheduleSlot.deleteMany({ where: { klassId: id } }),
      prisma.behaviorEntry.deleteMany({ where: { studentId: { in: sids } } }),
      prisma.bulletinAnnex.deleteMany({ where: { studentId: { in: sids } } }),
      prisma.studentTrouble.deleteMany({ where: { studentId: { in: sids } } }),
      prisma.parentMessage.deleteMany({ where: { studentId: { in: sids } } }),
      prisma.classSubject.deleteMany({ where: { klassId: id } }),
      prisma.student.deleteMany({ where: { klassId: id } }),
      prisma.klass.delete({ where: { id } }),
    ]);
    return { deleted: id, nom: klass.nom };
  });

  // ──────────────────────────────────────────────
  // SNAPSHOTS (sauvegardes complètes : backup / restauration / retour arrière)
  // ──────────────────────────────────────────────

  // Métadonnées seulement (jamais le payload, qui peut être volumineux).
  const SNAP_META = { id: true, label: true, createdAt: true, kind: true, sizeBytes: true, counts: true };

  app.get("/api/admin/snapshots", { preHandler: app.requireAdmin }, async () => {
    const rows = await prisma.snapshot.findMany({ orderBy: { createdAt: "desc" }, select: SNAP_META });
    return rows.map((r) => ({ ...r, counts: safeParse(r.counts) }));
  });

  // Crée une sauvegarde nommée de l'état actuel.
  app.post("/api/admin/snapshots", { preHandler: app.requireAdmin }, async (request, reply) => {
    const label = String(request.body?.label || "").trim();
    if (!label) return reply.code(400).send({ error: "Un libellé est requis" });
    const snap = await createSnapshot(label, "manuelle");
    return reply.code(201).send({ ...snap, counts: safeParse(snap.counts) });
  });

  // Télécharge le contenu complet d'une sauvegarde (fichier JSON ré-importable).
  app.get("/api/admin/snapshots/:id/download", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    const snap = await prisma.snapshot.findUnique({ where: { id } });
    if (!snap) return reply.code(404).send({ error: "Sauvegarde introuvable" });
    const safe = snap.label.replace(/[^a-z0-9_-]+/gi, "-").slice(0, 40);
    reply.header("Content-Type", "application/json; charset=utf-8");
    reply.header("Content-Disposition", `attachment; filename="carnet-${safe}-${snap.id}.json"`);
    return snap.payload; // déjà du JSON sérialisé
  });

  // Importe un fichier de sauvegarde : l'ajoute à la liste (sans restaurer).
  app.post("/api/admin/snapshots/import", { preHandler: app.requireAdmin }, async (request, reply) => {
    const label = String(request.body?.label || "").trim() || "Import";
    const data = request.body?.data;
    if (!looksLikeDump(data)) return reply.code(400).send({ error: "Fichier de sauvegarde invalide" });
    const counts = {};
    for (const [t, lbl] of [["klass", "classes"], ["student", "eleves"], ["evaluation", "evaluations"], ["grade", "cotes"], ["competency", "competences"], ["session", "seances"], ["behaviorEntry", "comportement"]]) {
      counts[lbl] = Array.isArray(data[t]) ? data[t].length : 0;
    }
    const json = JSON.stringify(data);
    const snap = await prisma.snapshot.create({
      data: { label, kind: "import", sizeBytes: Buffer.byteLength(json, "utf8"), counts: JSON.stringify(counts), payload: json },
      select: SNAP_META,
    });
    return reply.code(201).send({ ...snap, counts: safeParse(snap.counts) });
  });

  // Restaure une sauvegarde (retour arrière). Crée d'abord une sauvegarde
  // automatique « avant restauration » pour ne jamais perdre l'état courant.
  app.post("/api/admin/snapshots/:id/restore", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    const snap = await prisma.snapshot.findUnique({ where: { id } });
    if (!snap) return reply.code(404).send({ error: "Sauvegarde introuvable" });
    let data;
    try { data = JSON.parse(snap.payload); } catch { return reply.code(422).send({ error: "Sauvegarde corrompue" }); }
    if (!looksLikeDump(data)) return reply.code(422).send({ error: "Sauvegarde corrompue" });

    const safety = await createSnapshot(`Avant restauration — ${snap.label}`, "auto");
    try {
      await restoreAll(prisma, data);
    } catch (e) {
      return reply.code(500).send({ error: "Échec de la restauration", detail: String(e?.message || e) });
    }
    return { restored: id, label: snap.label, safetyId: safety.id };
  });

  app.delete("/api/admin/snapshots/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    const snap = await prisma.snapshot.findUnique({ where: { id } });
    if (!snap) return reply.code(404).send({ error: "Sauvegarde introuvable" });
    await prisma.snapshot.delete({ where: { id } });
    return { deleted: id };
  });

  async function createSnapshot(label, kind) {
    const { counts, sizeBytes, data } = await dumpAll(prisma);
    return prisma.snapshot.create({
      data: { label, kind, sizeBytes, counts: JSON.stringify(counts), payload: JSON.stringify(data) },
      select: SNAP_META,
    });
  }

  function safeParse(s) { try { return JSON.parse(s); } catch { return {}; } }

  // ──────────────────────────────────────────────
  // REMISE À ZÉRO — repartir sur des données réelles
  // ──────────────────────────────────────────────
  // EFFACE les données de l'année scolaire : classes, élèves, horaire, séances,
  // présences, évaluations, cotes, corrigés, comportement, messages, annexes.
  // CONSERVE la configuration : comptes et rôles (sinon on se verrouille
  // dehors), périodes, matières, référentiel de compétences, motifs, styles,
  // aménagements, réglages IA, et l'historique des sauvegardes.
  //
  // Une sauvegarde automatique est créée AVANT toute suppression : l'opération
  // reste réversible via /api/admin/snapshots/:id/restore.
  app.post("/api/admin/reset", { preHandler: app.requireAdmin }, async (request, reply) => {
    if (request.body?.confirm !== "EFFACER") {
      return reply.code(400).send({ error: 'Confirmation requise : envoyez confirm: "EFFACER"' });
    }
    const horodatage = new Date().toISOString().slice(0, 16).replace("T", " ");
    const snapshot = await createSnapshot(`Avant effacement — ${horodatage}`, "auto");

    // Enfants avant parents.
    await prisma.$transaction([
      prisma.gradeSection.deleteMany(),
      prisma.grade.deleteMany(),
      prisma.evaluationSection.deleteMany(),
      prisma.evaluationQuestion.deleteMany(),
      prisma.evaluationTheme.deleteMany(),
      prisma.evaluationCompetency.deleteMany(),
      prisma.evaluation.deleteMany(),
      prisma.attendance.deleteMany(),
      prisma.session.deleteMany(),
      prisma.scheduleSlot.deleteMany(),
      prisma.behaviorEntry.deleteMany(),
      prisma.bulletinAnnex.deleteMany(),
      prisma.studentTrouble.deleteMany(),
      prisma.parentMessage.deleteMany(),
      prisma.student.deleteMany(),
      prisma.classSubject.deleteMany(),
      prisma.klass.deleteMany(),
    ]);

    return { reset: true, snapshotId: snapshot.id, snapshotLabel: snapshot.label };
  });

  // ──────────────────────────────────────────────
  // COMPETENCIES
  // ──────────────────────────────────────────────

  app.get("/api/admin/competencies", { preHandler: app.requireAuth }, async (request) => {
    const where = {};
    if (request.query.subjectId) {
      const sid = Number(request.query.subjectId);
      if (Number.isInteger(sid)) where.subjectId = sid;
    }
    return prisma.competency.findMany({ where, orderBy: [{ subjectId: "asc" }, { niveau: "asc" }, { ordre: "asc" }, { id: "asc" }] });
  });

  app.post("/api/admin/competencies", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { subjectId, theme, comp, domaine, niveau, ordre } = request.body || {};
    const sid = Number(subjectId);
    if (!Number.isInteger(sid)) return reply.code(400).send({ error: "subjectId invalide" });
    if (!comp || typeof comp !== "string" || comp.trim() === "") {
      return reply.code(400).send({ error: "comp (l'attendu) est requis" });
    }
    const created = await prisma.competency.create({
      data: {
        subjectId: sid,
        theme: (theme && String(theme).trim()) || (domaine && String(domaine).trim()) || "Général",
        comp: comp.trim(),
        domaine: domaine ? String(domaine).trim() : null,
        niveau: niveau ? String(niveau).trim() : null,
        ordre: Number.isInteger(Number(ordre)) ? Number(ordre) : 0,
      },
    });
    return reply.code(201).send(created);
  });

  app.put("/api/admin/competencies/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });

    const body = request.body || {};
    const data = {};
    if (body.theme !== undefined) data.theme = body.theme;
    if (body.comp !== undefined) data.comp = body.comp;
    if (body.domaine !== undefined) data.domaine = body.domaine ? String(body.domaine).trim() : null;
    if (body.niveau !== undefined) data.niveau = body.niveau ? String(body.niveau).trim() : null;
    if (body.ordre !== undefined) { const o = Number(body.ordre); if (Number.isInteger(o)) data.ordre = o; }

    const updated = await prisma.competency.update({ where: { id }, data });
    return updated;
  });

  app.delete("/api/admin/competencies/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
    await prisma.evaluationCompetency.deleteMany({ where: { competencyId: id } });
    await prisma.competency.delete({ where: { id } });
    return { deleted: id };
  });

  // Import en masse : une ligne = "Domaine | Niveau | Attendu" (ou "Niveau | Attendu", ou "Attendu").
  app.post("/api/admin/competencies/bulk", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { subjectId, text } = request.body || {};
    const sid = Number(subjectId);
    if (!Number.isInteger(sid)) return reply.code(400).send({ error: "subjectId invalide" });
    if (typeof text !== "string" || text.trim() === "") return reply.code(400).send({ error: "text requis" });

    const toCreate = [];
    let skipped = 0;
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (!line) { skipped++; continue; }
      const parts = line.split("|").map((p) => p.trim());
      let domaine = null, niveau = null, comp = null, theme = null;
      if (parts.length >= 3) { domaine = parts[0]; niveau = parts[1]; comp = parts.slice(2).join(" | "); theme = domaine; }
      else if (parts.length === 2) { niveau = parts[0]; comp = parts[1]; theme = "Général"; }
      else { comp = parts[0]; theme = "Général"; }
      if (!comp) { skipped++; continue; }
      toCreate.push({ subjectId: sid, theme: theme || "Général", comp, domaine, niveau, ordre: toCreate.length });
    }
    const created = await prisma.$transaction(toCreate.map((d) => prisma.competency.create({ data: d })));
    return reply.code(201).send({ created, skipped });
  });

  // ──────────────────────────────────────────────
  // BEHAVIOR MOTIFS
  // ──────────────────────────────────────────────

  app.get("/api/admin/motifs", { preHandler: app.requireAuth }, async () => {
    return prisma.behaviorMotif.findMany({ orderBy: [{ category: "asc" }, { id: "asc" }] });
  });

  app.post("/api/admin/motifs", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { category, label } = request.body || {};
    if (!VALID_CATEGORIES.includes(category)) {
      return reply.code(400).send({ error: `category doit être parmi: ${VALID_CATEGORIES.join(", ")}` });
    }
    if (!label || typeof label !== "string" || label.trim() === "") {
      return reply.code(400).send({ error: "label est requis" });
    }
    const created = await prisma.behaviorMotif.create({ data: { category, label: label.trim() } });
    return reply.code(201).send(created);
  });

  app.put("/api/admin/motifs/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });

    const body = request.body || {};
    const data = {};
    if (body.category !== undefined) {
      if (!VALID_CATEGORIES.includes(body.category)) {
        return reply.code(400).send({ error: `category doit être parmi: ${VALID_CATEGORIES.join(", ")}` });
      }
      data.category = body.category;
    }
    if (body.label !== undefined) data.label = body.label;

    const updated = await prisma.behaviorMotif.update({ where: { id }, data });
    return updated;
  });

  app.delete("/api/admin/motifs/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
    await prisma.behaviorMotif.delete({ where: { id } });
    return { deleted: id };
  });

  // ──────────────────────────────────────────────
  // STYLES
  // ──────────────────────────────────────────────

  app.get("/api/admin/styles", { preHandler: app.requireAuth }, async () => {
    return prisma.style.findMany({ orderBy: { id: "asc" } });
  });

  app.post("/api/admin/styles", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { label } = request.body || {};
    if (!label || typeof label !== "string" || label.trim() === "") {
      return reply.code(400).send({ error: "label est requis" });
    }
    const created = await prisma.style.create({ data: { label: label.trim() } });
    return reply.code(201).send(created);
  });

  app.delete("/api/admin/styles/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });
    await prisma.style.delete({ where: { id } });
    return { deleted: id };
  });

  // ──────────────────────────────────────────────
  // TROUBLES (read-only catalog)
  // ──────────────────────────────────────────────

  app.get("/api/admin/troubles", { preHandler: app.requireAuth }, async () => {
    return prisma.trouble.findMany({ orderBy: { code: "asc" } });
  });

  // ──────────────────────────────────────────────
  // PERIODS (année scolaire & périodes)
  // ──────────────────────────────────────────────

  app.get("/api/admin/periods", { preHandler: app.requireAuth }, async () => {
    return prisma.period.findMany({ orderBy: { code: "asc" } });
  });

  app.put("/api/admin/periods/:code", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { code } = request.params;
    const existing = await prisma.period.findUnique({ where: { code } });
    if (!existing) return reply.code(404).send({ error: "Période introuvable" });

    const body = request.body || {};
    const data = {};
    if (body.label !== undefined) {
      if (typeof body.label !== "string" || body.label.trim() === "") return reply.code(400).send({ error: "label ne peut pas être vide" });
      data.label = body.label.trim();
    }
    if (body.anneeScolaire !== undefined) {
      if (typeof body.anneeScolaire !== "string" || body.anneeScolaire.trim() === "") return reply.code(400).send({ error: "anneeScolaire ne peut pas être vide" });
      data.anneeScolaire = body.anneeScolaire.trim();
    }
    if (body.debut !== undefined) {
      const d = new Date(body.debut);
      if (Number.isNaN(d.getTime())) return reply.code(400).send({ error: "date de début invalide" });
      data.debut = d;
    }
    if (body.fin !== undefined) {
      const d = new Date(body.fin);
      if (Number.isNaN(d.getTime())) return reply.code(400).send({ error: "date de fin invalide" });
      data.fin = d;
    }
    const debut = data.debut ?? existing.debut;
    const fin = data.fin ?? existing.fin;
    if (debut.getTime() >= fin.getTime()) return reply.code(400).send({ error: "La date de début doit précéder la date de fin" });

    // Une seule période « courante » à la fois.
    if (body.courante === true) {
      await prisma.period.updateMany({ data: { courante: false } });
      data.courante = true;
    } else if (body.courante === false) {
      data.courante = false;
    }

    const updated = await prisma.period.update({ where: { code }, data });
    return updated;
  });

  // ──────────────────────────────────────────────
  // CONFIG IA (assistant — fournisseur + clé)
  // ──────────────────────────────────────────────

  function aiConfigView(row) {
    const key = row?.apiKey || "";
    return {
      provider: row?.provider || "anthropic",
      model: row?.model || "",
      enabled: !!row?.enabled,
      hasKey: !!key,
      keyHint: key ? "••••" + key.slice(-4) : "",
    };
  }

  app.get("/api/admin/ai-config", { preHandler: app.requireAdmin }, async () => {
    const row = await prisma.aiConfig.findFirst();
    return aiConfigView(row); // la clé n'est jamais renvoyée en clair
  });

  app.put("/api/admin/ai-config", { preHandler: app.requireAdmin }, async (request, reply) => {
    const body = request.body || {};
    const data = {};
    if (body.provider !== undefined) {
      if (!["anthropic", "gemini"].includes(body.provider)) {
        return reply.code(400).send({ error: "provider doit être 'anthropic' ou 'gemini'" });
      }
      data.provider = body.provider;
    }
    if (body.model !== undefined) data.model = body.model ? String(body.model).trim() : null;
    if (body.enabled !== undefined) data.enabled = Boolean(body.enabled);
    // La clé n'est remplacée que si une nouvelle valeur non vide est fournie.
    if (typeof body.apiKey === "string" && body.apiKey.trim() !== "") data.apiKey = body.apiKey.trim();
    if (body.clearKey === true) data.apiKey = null;

    const existing = await prisma.aiConfig.findFirst();
    const row = existing
      ? await prisma.aiConfig.update({ where: { id: existing.id }, data })
      : await prisma.aiConfig.create({ data: { provider: data.provider || "anthropic", model: data.model ?? null, enabled: data.enabled ?? false, apiKey: data.apiKey ?? null } });
    return aiConfigView(row);
  });

  // ──────────────────────────────────────────────
  // ROLES
  // ──────────────────────────────────────────────

  app.get("/api/admin/roles", { preHandler: app.requireAuth }, async () => {
    return prisma.role.findMany({ orderBy: { key: "asc" } });
  });

  app.put("/api/admin/roles/:key", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { key } = request.params;
    const body = request.body || {};

    const existing = await prisma.role.findUnique({ where: { key } });
    if (!existing) return reply.code(404).send({ error: "Rôle introuvable" });

    const data = {};
    if (body.active !== undefined) data.active = Boolean(body.active);

    const updated = await prisma.role.update({ where: { key }, data });
    return updated;
  });

  // ──────────────────────────────────────────────
  // USERS
  // ──────────────────────────────────────────────

  app.get("/api/admin/users", { preHandler: app.requireAuth }, async () => {
    const users = await prisma.user.findMany({ orderBy: { id: "asc" } });
    const links = await prisma.userSubject.findMany();
    const byUser = new Map();
    for (const l of links) { if (!byUser.has(l.userId)) byUser.set(l.userId, []); byUser.get(l.userId).push(l.subjectId); }
    return users.map(({ passwordHash: _omit, ...u }) => ({ ...u, subjectIds: byUser.get(u.id) || [] }));
  });

  app.post("/api/admin/users", { preHandler: app.requireAdmin }, async (request, reply) => {
    const { nom, email, role, scope } = request.body || {};
    if (!nom || typeof nom !== "string" || nom.trim() === "") {
      return reply.code(400).send({ error: "nom est requis" });
    }
    if (!email || typeof email !== "string" || email.trim() === "") {
      return reply.code(400).send({ error: "email est requis" });
    }
    if (!VALID_ROLES.includes(role)) {
      return reply.code(400).send({ error: `role doit être parmi: ${VALID_ROLES.join(", ")}` });
    }
    if (!scope || typeof scope !== "string" || scope.trim() === "") {
      return reply.code(400).send({ error: "scope est requis" });
    }

    const existing = await prisma.user.findUnique({ where: { email: email.trim() } });
    if (existing) {
      return reply.code(409).send({ error: "Un utilisateur avec cet email existe déjà" });
    }

    const passwordHash = await bcrypt.hash("carnet2026", 10);
    const user = await prisma.user.create({
      data: { nom: nom.trim(), email: email.trim(), passwordHash, role, scope: scope.trim(), actif: true },
    });

    const { passwordHash: _omit, ...safe } = user;
    return reply.code(201).send(safe);
  });

  app.put("/api/admin/users/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });

    const body = request.body || {};
    const data = {};

    if (body.nom !== undefined) {
      if (typeof body.nom !== "string" || body.nom.trim() === "") {
        return reply.code(400).send({ error: "nom ne peut pas être vide" });
      }
      data.nom = body.nom.trim();
    }
    if (body.role !== undefined) {
      if (!VALID_ROLES.includes(body.role)) {
        return reply.code(400).send({ error: `role doit être parmi: ${VALID_ROLES.join(", ")}` });
      }
      data.role = body.role;
    }
    if (body.scope !== undefined) data.scope = body.scope;
    if (body.actif !== undefined) data.actif = Boolean(body.actif);
    if (body.isAdmin !== undefined) data.isAdmin = Boolean(body.isAdmin);

    // Explicitly disallow email/password changes here (ignored silently if sent).

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: "Utilisateur introuvable" });

    const user = await prisma.user.update({ where: { id }, data });

    // Matières couvertes par ce profil (remplace l'ensemble si fourni).
    if (Array.isArray(body.subjectIds)) {
      const ids = [...new Set(body.subjectIds.map(Number).filter(Number.isInteger))];
      const valid = ids.length
        ? (await prisma.subject.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((s) => s.id)
        : [];
      await prisma.$transaction([
        prisma.userSubject.deleteMany({ where: { userId: id } }),
        ...valid.map((subjectId) => prisma.userSubject.create({ data: { userId: id, subjectId } })),
      ]);
    }

    const links = await prisma.userSubject.findMany({ where: { userId: id } });
    const { passwordHash: _omit, ...safe } = user;
    return { ...safe, subjectIds: links.map((l) => l.subjectId) };
  });

  // ──────────────────────────────────────────────
  // STUDENT CRUD (teacher manages class roster)
  // ──────────────────────────────────────────────

  app.post("/api/admin/classes/:id/students", { preHandler: app.requireAdmin }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });

    const klass = await prisma.klass.findUnique({ where: { id: klassId } });
    if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

    const { prenom, nom, style, comp, part } = request.body || {};
    if (!prenom || typeof prenom !== "string" || prenom.trim() === "") {
      return reply.code(400).send({ error: "prenom est requis" });
    }
    if (!nom || typeof nom !== "string" || nom.trim() === "") {
      return reply.code(400).send({ error: "nom est requis" });
    }

    const student = await prisma.student.create({
      data: {
        prenom: prenom.trim(),
        nom: nom.trim(),
        klassId,
        style: style ?? "",
        comp: comp != null ? Number(comp) : 0,
        part: part != null ? Number(part) : 0,
        focus: false,
        risk: false,
      },
    });
    return reply.code(201).send(student);
  });

  app.post("/api/admin/classes/:id/students/bulk", { preHandler: app.requireAdmin }, async (request, reply) => {
    const klassId = Number(request.params.id);
    if (!Number.isInteger(klassId)) return reply.code(400).send({ error: "ID invalide" });

    const klass = await prisma.klass.findUnique({ where: { id: klassId } });
    if (!klass) return reply.code(404).send({ error: "Classe introuvable" });

    const { text } = request.body || {};
    if (!text || typeof text !== "string") {
      return reply.code(400).send({ error: "text est requis" });
    }

    const lines = text.split("\n");
    const toCreate = [];
    let skipped = 0;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        skipped++;
        continue;
      }

      let prenom, nom;
      if (line.includes(",")) {
        // "Nom, Prénom" format
        const commaIdx = line.indexOf(",");
        nom = line.slice(0, commaIdx).trim();
        prenom = line.slice(commaIdx + 1).trim();
      } else {
        // "Prénom Nom..." format — first token = prénom, rest = nom
        const parts = line.split(/\s+/);
        if (parts.length < 2) {
          skipped++;
          continue;
        }
        prenom = parts[0].trim();
        nom = parts.slice(1).join(" ").trim();
      }

      if (!prenom || !nom) {
        skipped++;
        continue;
      }

      toCreate.push({ prenom, nom, klassId, style: "", comp: 0, part: 0, focus: false, risk: false });
    }

    const created = await prisma.$transaction(
      toCreate.map((data) => prisma.student.create({ data }))
    );

    return reply.code(201).send({ created, skipped });
  });

  app.put("/api/admin/students/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });

    const body = request.body || {};
    const data = {};

    if (body.prenom !== undefined) {
      if (typeof body.prenom !== "string" || body.prenom.trim() === "") {
        return reply.code(400).send({ error: "prenom ne peut pas être vide" });
      }
      data.prenom = body.prenom.trim();
    }
    if (body.nom !== undefined) {
      if (typeof body.nom !== "string" || body.nom.trim() === "") {
        return reply.code(400).send({ error: "nom ne peut pas être vide" });
      }
      data.nom = body.nom.trim();
    }
    if (body.style !== undefined) data.style = body.style;
    // Contact du responsable : sert au suivi des absences non justifiées.
    for (const champ of ["contactTel", "contactEmail"]) {
      if (body[champ] !== undefined) {
        if (body[champ] !== null && typeof body[champ] !== "string") {
          return reply.code(400).send({ error: `${champ} doit être du texte` });
        }
        const v = body[champ] == null ? "" : body[champ].trim();
        data[champ] = v === "" ? null : v;
      }
    }

    const existing = await prisma.student.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: "Élève introuvable" });

    // Aménagements : remplace l'ensemble des troubles de l'élève si `troubles` est fourni.
    if (body.troubles !== undefined) {
      if (!Array.isArray(body.troubles)) {
        return reply.code(400).send({ error: "troubles doit être un tableau de codes" });
      }
      const codes = [...new Set(body.troubles.map(String))];
      const known = await prisma.trouble.findMany({ where: { code: { in: codes } }, select: { code: true } });
      const knownCodes = new Set(known.map((t) => t.code));
      const valid = codes.filter((c) => knownCodes.has(c));
      await prisma.$transaction([
        prisma.studentTrouble.deleteMany({ where: { studentId: id } }),
        ...valid.map((code) => prisma.studentTrouble.create({ data: { studentId: id, troubleCode: code } })),
      ]);
    }

    const student = await prisma.student.update({ where: { id }, data });
    const troubles = await prisma.studentTrouble.findMany({ where: { studentId: id }, include: { trouble: true } });
    return { ...student, amenagements: troubles.map((t) => ({ code: t.trouble.code, label: t.trouble.label })) };
  });

  app.delete("/api/admin/students/:id", { preHandler: app.requireAdmin }, async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: "ID invalide" });

    await prisma.$transaction([
      prisma.grade.deleteMany({ where: { studentId: id } }),
      prisma.behaviorEntry.deleteMany({ where: { studentId: id } }),
      prisma.studentTrouble.deleteMany({ where: { studentId: id } }),
      prisma.parentMessage.deleteMany({ where: { studentId: id } }),
      prisma.student.delete({ where: { id } }),
    ]);

    return { deleted: id };
  });
}
