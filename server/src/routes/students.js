import PDFDocument from "pdfkit";
import { prisma } from "../prisma.js";
import { studentSubjectResults, studentTrend } from "./classes.js";
import { periodPercent } from "../services/grades.js";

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

/** Build a PDF buffer from bulletin data. */
function buildBulletinPdf(data, includeRemarks) {
  return new Promise((resolve, reject) => {
    const { student, results, moy, lacunes, anneeScolaire, klass, period } = data;
    const periodNum = period.replace("P", "");

    // Remark helpers (mirroring Bulletin.jsx)
    const remByMatiere = (r) => {
      if (r.pondere == null) return "—";
      if (r.pondere >= 7.5) return "Très bon trimestre, maîtrise solide.";
      if (r.pondere >= 6) return "Résultats satisfaisants, à confirmer.";
      if (r.pondere >= 5) return "Acquis fragiles, soutien conseillé.";
      return "En difficulté — remédiation nécessaire.";
    };
    const generalRemark = `${student.prenom} ${
      moy >= 7
        ? "réalise une bonne période"
        : moy >= 6
        ? "fournit un travail correct"
        : "traverse une période difficile"
    }. ${
      moy < 6
        ? "Un soutien ciblé est mis en place pour la prochaine période."
        : "À encourager à poursuivre ses efforts."
    }`;

    const PRIMARY = "#2f6bd6";
    const INK_SOFT = "#6b7078";
    const INK_MUTED = "#8a9098";
    const INK_BODY = "#3c4046";
    const BORDER = "#eceef0";

    const doc = new PDFDocument({ size: "A4", margin: 50, autoFirstPage: true });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageW = doc.page.width;   // 595.28
    const margin = 50;
    const contentW = pageW - margin * 2;

    // ── Header ────────────────────────────────────────────────────────────────
    const headerY = margin;

    // Left block
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(PRIMARY)
      .text("ATHÉNÉE ROYAL — FW-B", margin, headerY);

    doc
      .font("Helvetica-Bold")
      .fontSize(20)
      .fillColor("#1a1c1f")
      .text(`Bulletin — Période ${periodNum}`, margin, headerY + 14);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(INK_SOFT)
      .text(`Année scolaire ${anneeScolaire} · ${klass}`, margin, headerY + 38);

    // Right block (student info)
    const rightX = margin + contentW;
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor("#1a1c1f")
      .text(`${student.prenom} ${student.nom}`, margin, headerY, {
        width: contentW,
        align: "right",
      });

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(INK_SOFT)
      .text(`N° ${student.id} · Titulaire : C. Lambert`, margin, headerY + 18, {
        width: contentW,
        align: "right",
      });

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(INK_SOFT)
      .text("Moyenne générale", margin, headerY + 36, { width: contentW, align: "right" });

    // Color the average
    const moyColor = moy >= 7 ? "#16a34a" : moy >= 5 ? "#d97706" : "#dc2626";
    doc
      .font("Helvetica-Bold")
      .fontSize(24)
      .fillColor(moyColor)
      .text(`${moy.toFixed(1)}/10`, margin, headerY + 47, { width: contentW, align: "right" });

    // Separator line (after header, ~80px tall)
    const separatorY = headerY + 82;
    doc.moveTo(margin, separatorY).lineTo(margin + contentW, separatorY).lineWidth(2).strokeColor(PRIMARY).stroke();

    // ── Subjects table ────────────────────────────────────────────────────────
    const tableTop = separatorY + 16;
    const colX = {
      matiere: margin,
      form: margin + contentW * 0.42,
      cert: margin + contentW * 0.52,
      cote: margin + contentW * 0.62,
      remarque: margin + contentW * 0.72,
    };
    const colW = {
      remarque: contentW * 0.28,
    };

    // Table header
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(INK_MUTED);
    doc.text("MATIÈRE", colX.matiere, tableTop);
    doc.text("FORM.", colX.form, tableTop, { width: 40, align: "center" });
    doc.text("CERT.", colX.cert, tableTop, { width: 40, align: "center" });
    doc.text("COTE", colX.cote, tableTop, { width: 40, align: "center" });
    doc.text("REMARQUE", colX.remarque, tableTop);

    let rowY = tableTop + 16;

    for (const r of results) {
      // Row separator
      doc
        .moveTo(margin, rowY - 4)
        .lineTo(margin + contentW, rowY - 4)
        .lineWidth(0.5)
        .strokeColor(BORDER)
        .stroke();

      // Subject dot (colored circle using hue, or gray)
      const hue = r.subject.hue ?? 220;
      doc
        .circle(colX.matiere + 5, rowY + 5, 4)
        .fillColor(`hsl(${hue}, 65%, 52%)`);

      // Subject name
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#1a1c1f")
        .text(r.subject.nom, colX.matiere + 14, rowY, { width: contentW * 0.38 });

      // Form
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(INK_SOFT)
        .text(r.form == null ? "—" : r.form.toFixed(1), colX.form, rowY, { width: 40, align: "center" });

      // Cert
      doc.text(r.cert == null ? "—" : r.cert.toFixed(1), colX.cert, rowY, { width: 40, align: "center" });

      // Pondere (cote) — colored
      const coteColor = r.pondere == null ? INK_SOFT : r.pondere >= 7 ? "#16a34a" : r.pondere >= 5 ? "#d97706" : "#dc2626";
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(coteColor)
        .text(r.pondere == null ? "—" : r.pondere.toFixed(1), colX.cote, rowY, { width: 40, align: "center" });

      // Remarque
      const remText = includeRemarks ? remByMatiere(r) : "…";
      const remColor = includeRemarks ? "#52575e" : "#c2c6cb";
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(remColor)
        .text(remText, colX.remarque, rowY, { width: colW.remarque });

      rowY += 22;
    }

    // ── Lacunes + Remarque générale ───────────────────────────────────────────
    const sectionY = rowY + 14;
    const halfW = (contentW - 20) / 2;

    // Lacunes
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(INK_MUTED)
      .text("RÉSUMÉ DES LACUNES", margin, sectionY);

    let lacuneY = sectionY + 14;
    if (lacunes.length === 0) {
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(INK_SOFT)
        .text("Aucune lacune relevée.", margin, lacuneY);
      lacuneY += 14;
    } else {
      for (const l of lacunes) {
        // bullet dot
        doc.circle(margin + 4, lacuneY + 4, 3).fillColor("#e05a3a");
        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#52575e")
          .text(`${l.theme} (non évalué)`, margin + 12, lacuneY, { width: halfW - 12 });
        lacuneY += 15;
      }
    }

    // Remarque générale
    const remColX = margin + halfW + 20;
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(INK_MUTED)
      .text("REMARQUE GÉNÉRALE", remColX, sectionY);

    const remGenText = includeRemarks ? generalRemark : "À compléter par le titulaire…";
    const remGenColor = includeRemarks ? INK_BODY : "#c2c6cb";
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(remGenColor)
      .text(remGenText, remColX, sectionY + 14, { width: halfW, lineGap: 2 });

    // ── Footer ────────────────────────────────────────────────────────────────
    const footerY = doc.page.height - margin - 40;
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#9aa0a6")
      .text("Signature du titulaire", margin, footerY);
    doc
      .moveTo(margin, footerY + 24)
      .lineTo(margin + 140, footerY + 24)
      .lineWidth(0.8)
      .strokeColor("#d4d7da")
      .stroke();

    const sigRightX = margin + contentW - 140;
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#9aa0a6")
      .text("Signature des parents", sigRightX, footerY);
    doc
      .moveTo(sigRightX, footerY + 24)
      .lineTo(sigRightX + 140, footerY + 24)
      .lineWidth(0.8)
      .strokeColor("#d4d7da")
      .stroke();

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
    const student = await loadStudent(studentId);
    if (!student) return reply.code(404).send({ error: "Élève introuvable" });

    const periods = await prisma.period.findMany({ orderBy: { debut: "asc" } });

    // Matières réellement enseignées dans la classe (≥1 évaluation) ; sinon les
    // matières simplement rattachées à la classe.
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

  app.get("/api/students/:id/bulletin/pdf", { preHandler: app.requireAuth }, async (request, reply) => {
    const studentId = Number(request.params.id);
    if (!Number.isInteger(studentId)) return reply.code(400).send({ error: "ID invalide" });
    const periodCode = request.query.period || "P2";
    const includeRemarks = request.query.remarks === "1" || request.query.remarks === "true";

    const data = await buildBulletinData(studentId, periodCode);
    if (!data) return reply.code(404).send({ error: "Élève introuvable" });

    const buffer = await buildBulletinPdf(data, includeRemarks);
    const filename = `bulletin-${data.student.nom}-${periodCode}.pdf`;

    return reply
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .send(buffer);
  });
}
