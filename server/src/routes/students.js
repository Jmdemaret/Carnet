import PDFDocument from "pdfkit";
import { prisma } from "../prisma.js";
import { studentSubjectResults, studentTrend } from "./classes.js";
import { periodPercent } from "../services/grades.js";
import { groupByStudentDay } from "../services/absences.js";

async function loadStudent(studentId) {
  return prisma.student.findUnique({
    where: { id: studentId },
    include: { klass: true, troubles: { include: { trouble: true } } },
  });
}

/** Assemble all data needed for a bulletin. Returns null if student not found. */
export async function buildBulletinData(studentId, periodCode) {
  const student = await loadStudent(studentId);
  if (!student) return null;

  const { results, moy } = await studentSubjectResults(studentId, periodCode);

  const period = await prisma.period.findUnique({ where: { code: periodCode } });
  const competencies = await prisma.competency.findMany({
    include: {
      evaluations: {
        where: { evaluation: { klassId: student.klassId, periodId: period?.id ?? -1 } },
      },
    },
  });
  const lacunes = competencies
    .filter((c) => c.evaluations.length === 0)
    .map((c) => ({ theme: c.theme }));

  return {
    student: { id: student.id, prenom: student.prenom, nom: student.nom },
    klass: student.klass.nom,
    period: periodCode,
    anneeScolaire: student.klass.anneeScolaire,
    moy: moy ?? 0,
    results: results.map((r) => ({
      subject: { id: r.subject.id, nom: r.subject.nom, hue: r.subject.hue },
      form: r.form,
      cert: r.cert,
      pondere: r.pondere,
    })),
    lacunes,
  };
}

/** Bulletin annuel d'une matière (% par période + Savoir être). Null si élève absent. */
export async function buildAnnualBulletin(studentId) {
  const student = await loadStudent(studentId);
  if (!student) return null;

  const periods = await prisma.period.findMany({ orderBy: { debut: "asc" } });
  const taught = await prisma.evaluation.findMany({
    where: { klassId: student.klassId }, select: { subjectId: true }, distinct: ["subjectId"],
  });
  let subjects;
  if (taught.length) {
    subjects = await prisma.subject.findMany({ where: { id: { in: taught.map((e) => e.subjectId) } }, orderBy: { id: "asc" } });
  } else {
    const cs = await prisma.classSubject.findMany({ where: { klassId: student.klassId }, include: { subject: true } });
    subjects = cs.map((c) => c.subject);
  }

  const grades = await prisma.grade.findMany({
    where: { studentId },
    include: { evaluation: { select: { subjectId: true, periodId: true, ponderation: true, bareme: true } } },
  });
  const annexes = await prisma.bulletinAnnex.findMany({ where: { studentId } });
  const annexByKey = new Map(annexes.map((a) => [`${a.subjectId}-${a.periodId}`, a]));

  const subjectsOut = subjects.map((s) => {
    const pct = {}, comportement = {}, materiel = {};
    for (const p of periods) {
      const g = grades
        .filter((x) => x.evaluation.subjectId === s.id && x.evaluation.periodId === p.id)
        .map((x) => ({ note: x.note, bareme: x.evaluation.bareme, ponderation: x.evaluation.ponderation, status: x.status }));
      pct[p.code] = periodPercent(g);
      const a = annexByKey.get(`${s.id}-${p.id}`);
      comportement[p.code] = a?.comportement ?? null;
      materiel[p.code] = a?.materiel ?? null;
    }
    return { subject: { id: s.id, nom: s.nom, abbr: s.abbr, hue: s.hue }, pct, comportement, materiel };
  });

  const titulaire = student.klass.titulaireId
    ? (await prisma.user.findUnique({ where: { id: student.klass.titulaireId } }))?.nom || null
    : null;

  return {
    student: { id: student.id, prenom: student.prenom, nom: student.nom },
    klass: student.klass.nom,
    anneeScolaire: student.klass.anneeScolaire,
    titulaire,
    periods: periods.map((p) => ({ code: p.code, label: p.label })),
    subjects: subjectsOut,
  };
}

/** PDF du bulletin annuel (design papier FW-B : grille % + Savoir être + observations). */
function buildAnnualBulletinPdf(data) {
  return new Promise((resolve, reject) => {
    const { student, klass, anneeScolaire, titulaire, periods, subjects } = data;
    const INK = "#1a1c1f", SOFT = "#555", LINE = "#2b2b2b", MUTE = "#999";
    const pctTxt = (v) => (v == null ? "N/A" : `${v.toFixed(1).replace(".", ",")} %`);

    const doc = new PDFDocument({ size: "A4", margin: 42, autoFirstPage: true });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const margin = 42;
    const W = doc.page.width - margin * 2;
    let y = margin;

    // En-tête
    doc.font("Helvetica-Bold").fontSize(8).fillColor(SOFT).text("BULLETIN · FW-B", margin, y);
    doc.font("Helvetica-Bold").fontSize(18).fillColor(INK).text("Bulletin de Néerlandais", margin, y + 12);
    doc.font("Helvetica").fontSize(9.5).fillColor(SOFT)
      .text(`Année scolaire ${anneeScolaire} · Classe ${klass}${titulaire ? ` · Titulaire : ${titulaire}` : ""}`, margin, y + 36);
    doc.font("Helvetica-Bold").fontSize(13).fillColor(INK)
      .text(`${student.prenom} ${student.nom}`, margin, y + 8, { width: W, align: "right" });
    doc.font("Helvetica").fontSize(9).fillColor(SOFT)
      .text(`N° ${student.id}`, margin, y + 26, { width: W, align: "right" });
    y += 54;
    doc.moveTo(margin, y).lineTo(margin + W, y).lineWidth(1.5).strokeColor(LINE).stroke();
    y += 14;

    const nP = periods.length || 1;
    const labW = 88, subW = 96;          // colonnes de gauche (catégorie + sous-catégorie)
    const pW = (W - labW - subW) / nP;    // colonnes périodes
    const rh = 30;                        // hauteur de ligne
    const box = (x, yy, w, h) => doc.rect(x, yy, w, h).lineWidth(1).strokeColor(LINE).stroke();
    const ctext = (t, x, yy, w, opt = {}) => doc.text(t, x, yy + (rh - (opt.fs || 11)) / 2 - 1, { width: w, align: "center", ...opt });

    for (const s of subjects) {
      // Ligne d'en-tête matière
      box(margin, y, labW + subW, rh);
      doc.font("Helvetica-Bold").fontSize(15).fillColor(INK)
        .text(s.subject.nom.toUpperCase(), margin + 8, y + 8, { width: labW + subW - 12, characterSpacing: 1.5 });
      periods.forEach((p, i) => {
        const x = margin + labW + subW + i * pW;
        box(x, y, pW, rh);
        doc.font("Helvetica-Bold").fontSize(11).fillColor(INK); ctext(p.label || p.code, x, y, pW, { fs: 11 });
      });
      y += rh;

      // Savoir faire (%)
      box(margin, y, labW, rh); box(margin + labW, y, subW, rh);
      doc.font("Helvetica-BoldOblique").fontSize(11.5).fillColor(INK).text("Savoir faire", margin + 6, y + 10, { width: labW - 8 });
      periods.forEach((p, i) => {
        const x = margin + labW + subW + i * pW;
        box(x, y, pW, rh);
        doc.font("Helvetica-Bold").fontSize(13).fillColor(INK); ctext(pctTxt(s.pct[p.code]), x, y, pW, { fs: 13 });
      });
      y += rh;

      // Savoir être : Comportement / Matériel
      const rows = [["Comportement", "comportement"], ["Matériel", "materiel"]];
      box(margin, y, labW, rh * 2);
      doc.font("Helvetica-BoldOblique").fontSize(11.5).fillColor(INK).text("Savoir être", margin + 6, y + rh - 3, { width: labW - 8 });
      rows.forEach(([lbl, key], ri) => {
        const yy = y + ri * rh;
        box(margin + labW, yy, subW, rh);
        doc.font("Helvetica-Bold").fontSize(10.5).fillColor(INK); ctext(lbl, margin + labW, yy, subW, { fs: 10.5 });
        periods.forEach((p, i) => {
          const x = margin + labW + subW + i * pW;
          box(x, yy, pW, rh);
          const v = s[key][p.code];
          doc.font("Helvetica-Bold").fontSize(12.5).fillColor(v ? INK : MUTE); ctext(v || "N/A", x, yy, pW, { fs: 12.5 });
        });
      });
      y += rh * 2 + 12;
    }

    doc.font("Helvetica").fontSize(8.5).fillColor("#555")
      .text("E Excellent · TB Très bien · B Bien · S Satisfaisant · F Faible · I Insuffisant · N/A non renseigné", margin, y, { width: W });
    y += 20;

    // Observations — Remarques
    doc.font("Helvetica-Bold").fontSize(15).fillColor(INK)
      .text("OBSERVATIONS — REMARQUES", margin, y, { width: W, align: "center", characterSpacing: 2.5 });
    y += 28;

    const sigW = 130, obsLabW = 74, obsW = W - obsLabW - sigW;
    // En-tête signature
    box(margin + obsLabW + obsW, y, sigW, rh);
    doc.font("Helvetica-Bold").fontSize(10).fillColor(INK); ctext("Signature des parents", margin + obsLabW + obsW, y, sigW, { fs: 10 });
    y += rh;
    // Les lignes d'observations remplissent tout le bas de la page (de la place dispo).
    const obsH = Math.max(72, Math.floor((doc.page.height - margin - y) / (periods.length || 1)));
    for (const p of periods) {
      box(margin, y, obsLabW, obsH);
      doc.font("Helvetica-Bold").fontSize(10.5).fillColor(INK).text(p.label || p.code, margin, y + obsH / 2 - 7, { width: obsLabW, align: "center" });
      box(margin + obsLabW, y, obsW, obsH);
      box(margin + obsLabW + obsW, y, sigW, obsH);
      y += obsH;
    }

    doc.end();
  });
}

export async function studentRoutes(app) {
  app.get("/api/students/:id", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const student = await loadStudent(studentId);
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });

    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    const { results, moy } = await studentSubjectResults(studentId, periodCode);
    const tend = await studentTrend(studentId, periodCode);

    // Évaluations + notes par matière pour le détail dépliable
    const grades = await prisma.grade.findMany({
      where: { studentId, evaluation: { periodId: period?.id ?? -1 } },
      include: { evaluation: { include: { subject: true } } },
    });
    const evalsBySubject = {};
    for (const g of grades) {
      const subId = g.evaluation.subjectId;
      (evalsBySubject[subId] ||= []).push({
        date: g.evaluation.date,
        type: g.evaluation.type,
        titre: g.evaluation.titre,
        note: g.note,
        bareme: g.evaluation.bareme,
      });
    }

    const behavior = await prisma.behaviorEntry.findMany({
      where: { studentId },
      include: { subject: true },
      orderBy: { id: "asc" },
    });

    // Absences regroupées par JOURNÉE : afficher sept lignes pour une seule
    // journée manquée donnerait une image fausse de l'assiduité.
    const attendance = await prisma.attendance.findMany({
      where: { studentId, statut: { in: ["absent", "retard"] } },
      select: {
        id: true, studentId: true, statut: true, justifie: true,
        session: { select: { date: true, startTime: true, presenceAt: true } },
      },
    });
    const absences = groupByStudentDay(attendance);

    return {
      id: student.id,
      prenom: student.prenom,
      nom: student.nom,
      klass: student.klass.nom,
      style: student.style,
      moy: moy ?? 0,
      tend,
      amenagements: student.troubles.map((t) => ({ code: t.trouble.code, label: t.trouble.label })),
      results: results.map((r) => ({
        subject: { id: r.subject.id, nom: r.subject.nom, abbr: r.subject.abbr, hue: r.subject.hue, pondForm: r.subject.pondForm, pondCert: r.subject.pondCert },
        form: r.form,
        cert: r.cert,
        pondere: r.pondere,
        evals: evalsBySubject[r.subject.id] || [],
      })),
      comportement: behavior.map((b) => ({ id: b.id, date: b.date, type: b.type, motif: b.motif, subjectId: b.subjectId, matiere: b.subject ? b.subject.nom : "—", note: b.note })),
      contactTel: student.contactTel ?? null,
      contactEmail: student.contactEmail ?? null,
      absences,
    };
  });

  app.get("/api/students/:id/bulletin", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";

    const data = await buildBulletinData(studentId, periodCode);
    if (!data) return reply.code(404).send({ error: "Élève introuvable" });

    return data;
  });

  // Bulletin annuel d'une matière : résultat en % par période (design du scan FW-B).
  app.get("/api/students/:id/bulletin-annuel", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const data = await buildAnnualBulletin(studentId);
    if (!data) return reply.code(404).send({ error: "Élève introuvable" });
    return data;
  });

  // Enregistre/efface les appréciations Savoir être (Comportement / Matériel)
  // d'un élève pour une période + matière. Chaîne vide => null (N/A).
  app.put("/api/students/:id/bulletin-annex", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const { periodCode, subjectId } = request.body || {};
    if (!periodCode || subjectId == null) return reply.code(400).send({ error: "periodCode et subjectId requis" });

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });
    const period = await prisma.period.findUnique({ where: { code: periodCode } });
    if (!period) return reply.code(404).send({ error: "Période introuvable" });

    const clean = (v) => { const s = v == null ? "" : String(v).trim(); return s === "" ? null : s.slice(0, 16); };
    const comportement = clean(request.body.comportement);
    const materiel = clean(request.body.materiel);

    const annex = await prisma.bulletinAnnex.upsert({
      where: { studentId_periodId_subjectId: { studentId, periodId: period.id, subjectId: Number(subjectId) } },
      update: { comportement, materiel },
      create: { studentId, periodId: period.id, subjectId: Number(subjectId), comportement, materiel },
    });
    return { id: annex.id, comportement: annex.comportement, materiel: annex.materiel };
  });

  // PDF du bulletin annuel (nouveau design papier FW-B en %).
  app.get("/api/students/:id/bulletin/pdf", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });

    const data = await buildAnnualBulletin(studentId);
    if (!data) return reply.code(404).send({ error: "Élève introuvable" });

    const buffer = await buildAnnualBulletinPdf(data);
    const filename = `bulletin-${data.student.nom}.pdf`;

    return reply
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .send(buffer);
  });
}
