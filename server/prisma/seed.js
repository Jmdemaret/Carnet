import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const DEV_PASSWORD = "carnet2026";

const SUBJECTS = [
  { nom: "Français", abbr: "FR", hue: 12, pondForm: 40, pondCert: 60 },
  { nom: "Mathématiques", abbr: "MA", hue: 255, pondForm: 30, pondCert: 70 },
  { nom: "Néerlandais", abbr: "NL", hue: 40, pondForm: 50, pondCert: 50 },
  { nom: "Anglais", abbr: "AN", hue: 300, pondForm: 50, pondCert: 50 },
  { nom: "Sciences", abbr: "SC", hue: 150, pondForm: 35, pondCert: 65 },
  { nom: "Histoire", abbr: "HI", hue: 65, pondForm: 40, pondCert: 60 },
  { nom: "Géographie", abbr: "GE", hue: 195, pondForm: 40, pondCert: 60 },
  { nom: "EPC", abbr: "EP", hue: 230, pondForm: 60, pondCert: 40 },
];

const TROUBLES = [
  { code: "tdah", label: "Trouble déficitaire de l'attention" },
  { code: "dyslex", label: "Trouble de la lecture" },
  { code: "dyscal", label: "Trouble du calcul" },
  { code: "dysor", label: "Trouble de l'orthographe" },
  { code: "dyspra", label: "Trouble de la coordination" },
  { code: "hp", label: "Haut potentiel" },
];

const STYLES = ["Visuel", "Auditif", "Kinesthésique", "Lecture/écriture", "Logique"];

const MOTIFS = {
  pos: ["Participation active", "Entraide", "Travail soigné", "Progrès notable", "Autonomie"],
  neg: ["Devoir non remis", "Bavardages", "Matériel oublié", "Retard", "Manque de respect"],
  neutre: ["Aménagement appliqué", "Absence justifiée", "Entretien parents"],
};

const ROLE_OF = { direction: "direction", titulaire: "titulaire", enseignant: "enseignant", educateur: "educateur" };
const STAFF = [
  { nom: "Camille Lambert", role: "titulaire", scope: "3e B" },
  { nom: "Marc Denis", role: "titulaire", scope: "3e A" },
  { nom: "Sophie Moreau", role: "enseignant", scope: "Mathématiques · 3e-4e" },
  { nom: "Anne Petit", role: "enseignant", scope: "Français · 4e" },
  { nom: "Luis Garcia", role: "direction", scope: "Établissement" },
  { nom: "Karim Haddad", role: "educateur", scope: "3e-4e" },
];

const STUDENTS = [
  { prenom: "Nora", nom: "El Amrani", moy: 5.9, comp: 3.6, part: 2.9, amen: ["tdah", "dyslex"], style: "Kinesthésique", focus: true },
  { prenom: "Liam", nom: "Vandenberghe", moy: 8.2, comp: 4.6, part: 4.4, amen: [], style: "Logique" },
  { prenom: "Inès", nom: "Diallo", moy: 7.4, comp: 4.2, part: 4.0, amen: [], style: "Visuel" },
  { prenom: "Mathéo", nom: "Lejeune", moy: 4.8, comp: 2.8, part: 2.4, amen: ["dyscal"], style: "Kinesthésique", risk: true },
  { prenom: "Sofia", nom: "Rossi", moy: 8.9, comp: 4.8, part: 4.7, amen: ["hp"], style: "Lecture/écriture" },
  { prenom: "Adam", nom: "Bouchikhi", moy: 6.7, comp: 4.0, part: 3.6, amen: [], style: "Auditif" },
  { prenom: "Camille", nom: "Dubois", moy: 7.1, comp: 4.1, part: 3.9, amen: ["dysor"], style: "Visuel" },
  { prenom: "Yanis", nom: "Mertens", moy: 5.4, comp: 3.2, part: 2.7, amen: [], style: "Kinesthésique", risk: true },
  { prenom: "Léa", nom: "Janssens", moy: 8.0, comp: 4.5, part: 4.3, amen: [], style: "Logique" },
  { prenom: "Noah", nom: "Peeters", moy: 6.3, comp: 3.7, part: 3.4, amen: [], style: "Auditif" },
  { prenom: "Aya", nom: "Benali", moy: 7.8, comp: 4.4, part: 4.1, amen: [], style: "Visuel" },
  { prenom: "Tom", nom: "De Smet", moy: 4.2, comp: 2.5, part: 2.2, amen: ["dyslex", "dysor"], style: "Kinesthésique", risk: true },
  { prenom: "Lina", nom: "Haddad", moy: 7.6, comp: 4.3, part: 4.2, amen: [], style: "Lecture/écriture" },
  { prenom: "Hugo", nom: "Maes", moy: 6.9, comp: 3.9, part: 3.5, amen: [], style: "Logique" },
  { prenom: "Sara", nom: "Kowalski", moy: 8.5, comp: 4.7, part: 4.5, amen: ["hp"], style: "Logique" },
  { prenom: "Eliott", nom: "Claes", moy: 6.1, comp: 3.5, part: 3.1, amen: [], style: "Auditif" },
  { prenom: "Maya", nom: "Nguyen", moy: 7.3, comp: 4.2, part: 4.0, amen: [], style: "Visuel" },
  { prenom: "Rayan", nom: "Toussaint", moy: 5.7, comp: 3.0, part: 2.8, amen: ["tdah"], style: "Kinesthésique", risk: true },
];

// Référentiel (PROGRAMME du mock) : evals = nb d'évals à rattacher (0 = lacune)
const COMPETENCIES = {
  Mathématiques: [
    { theme: "Fractions", comp: "Calculer avec des fractions", evals: 1 },
    { theme: "Proportionnalité", comp: "Résoudre un problème de proportionnalité", evals: 1 },
    { theme: "Équations du 1er degré", comp: "Mettre en équation et résoudre", evals: 2 },
    { theme: "Géométrie — triangles", comp: "Appliquer le théorème de Pythagore", evals: 0 },
    { theme: "Statistiques descriptives", comp: "Lire et produire un graphique", evals: 0 },
  ],
  Français: [
    { theme: "Argumentation", comp: "Rédiger un texte d'opinion", evals: 1 },
    { theme: "Orthographe", comp: "Maîtriser les accords", evals: 1 },
    { theme: "Compréhension à la lecture", comp: "Analyser un texte narratif", evals: 1 },
    { theme: "Expression orale", comp: "Présenter un exposé structuré", evals: 0 },
  ],
  Sciences: [
    { theme: "Biologie cellulaire", comp: "Décrire la cellule", evals: 1 },
    { theme: "Méthode expérimentale", comp: "Mener une démarche scientifique", evals: 1 },
    { theme: "Énergie", comp: "Distinguer les formes d'énergie", evals: 0 },
  ],
};

const COMPORTEMENT = [
  { date: "07/02", type: "pos", motif: "Participation active", matiere: "Sciences", note: "A présenté l'expérience au groupe." },
  { date: "05/02", type: "neg", motif: "Devoir non remis", matiere: "Mathématiques", note: "2e oubli sur la période." },
  { date: "31/01", type: "neutre", motif: "Aménagement appliqué", matiere: "Français", note: "Tiers-temps accordé pour l'évaluation." },
  { date: "27/01", type: "pos", motif: "Entraide", matiere: "EPC", note: "A aidé un camarade en difficulté." },
  { date: "22/01", type: "neg", motif: "Bavardages", matiere: "Néerlandais", note: "Rappelée à l'ordre 2×." },
  { date: "15/01", type: "neutre", motif: "Absence justifiée", matiere: null, note: "Certificat médical." },
];

const PARENT_MSGS = [
  { studentIdx: 3, canal: "comportement", date: "06/02", titre: "Devoirs de mathématiques non remis", lu: false, direction: "out", broadcast: false },
  { studentIdx: 0, canal: "bulletin", date: "05/02", titre: "Bulletin P2 disponible", lu: true, direction: "out", broadcast: false },
  { studentIdx: 11, canal: "comportement", date: "03/02", titre: "Demande de rendez-vous", lu: true, direction: "in", broadcast: false },
  { studentIdx: null, canal: "general", date: "01/02", titre: "Réunion de parents — 28/02 à 18h", lu: true, direction: "out", broadcast: true },
  { studentIdx: 4, canal: "general", date: "29/01", titre: "Sortie pédagogique — autorisation", lu: true, direction: "out", broadcast: false },
];

// Générateur déterministe : 2 évals form + 1 cert par matière/période,
// centrées sur la moyenne de l'élève (P1 légèrement décalée pour une tendance).
function makeRng(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}
function clampNote(x) {
  return Math.max(0, Math.min(10, Math.round(x * 2) / 2));
}

const ROLES_CATALOG = [
  { key: "direction", label: "Direction", active: true },
  { key: "titulaire", label: "Titulaire", active: true },
  { key: "enseignant", label: "Enseignant", active: true },
  { key: "educateur", label: "Éducateur", active: true },
];

const ADMIN_USERS = new Set(["Luis Garcia", "Camille Lambert"]);

async function main() {
  // Vider (ordre inverse des dépendances)
  await prisma.evaluationCompetency.deleteMany();
  await prisma.gradeSection.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.evaluationSection.deleteMany();
  await prisma.evaluationTheme.deleteMany();
  await prisma.evaluation.deleteMany();
  await prisma.competency.deleteMany();
  await prisma.behaviorEntry.deleteMany();
  await prisma.parentMessage.deleteMany();
  await prisma.studentTrouble.deleteMany();
  await prisma.student.deleteMany();
  await prisma.classSubject.deleteMany();
  await prisma.klass.deleteMany();
  await prisma.behaviorMotif.deleteMany();
  await prisma.style.deleteMany();
  await prisma.trouble.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.period.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();

  // Périodes
  const p1 = await prisma.period.create({ data: { code: "P1", label: "Période 1", debut: new Date("2025-09-01"), fin: new Date("2025-11-30"), courante: false, anneeScolaire: "2025-2026" } });
  const p2 = await prisma.period.create({ data: { code: "P2", label: "Période 2", debut: new Date("2025-12-01"), fin: new Date("2026-03-15"), courante: true, anneeScolaire: "2025-2026" } });
  await prisma.period.create({ data: { code: "P3", label: "Période 3", debut: new Date("2026-03-16"), fin: new Date("2026-06-30"), courante: false, anneeScolaire: "2025-2026" } });

  // Matières
  const subjects = {};
  for (const s of SUBJECTS) {
    const row = await prisma.subject.create({ data: s });
    subjects[s.nom] = row;
  }

  // Troubles, styles, motifs
  for (const t of TROUBLES) await prisma.trouble.create({ data: t });
  for (const label of STYLES) await prisma.style.create({ data: { label } });
  for (const [category, labels] of Object.entries(MOTIFS)) {
    for (const label of labels) await prisma.behaviorMotif.create({ data: { category, label } });
  }

  // Rôles
  for (const r of ROLES_CATALOG) {
    await prisma.role.create({ data: r });
  }

  // Utilisateurs
  const hash = await bcrypt.hash(DEV_PASSWORD, 10);
  const users = {};
  for (const st of STAFF) {
    const email = st.nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, ".") + "@carnet.be";
    const row = await prisma.user.create({ data: { nom: st.nom, email, passwordHash: hash, role: ROLE_OF[st.role], scope: st.scope, actif: st.nom !== "Karim Haddad", isAdmin: ADMIN_USERS.has(st.nom) } });
    users[st.nom] = row;
  }

  // Classe 3e B (la seule peuplée d'élèves) — tous les cours
  const klass = await prisma.klass.create({ data: { nom: "3e B", niveau: "3e", titulaireId: users["Camille Lambert"].id, anneeScolaire: "2025-2026", active: true } });
  for (const s of SUBJECTS) {
    await prisma.classSubject.create({ data: { klassId: klass.id, subjectId: subjects[s.nom].id } });
  }

  // Compétences (référentiel) — on garde une référence pour rattacher les évals
  const compsBySubject = {};
  for (const [subName, comps] of Object.entries(COMPETENCIES)) {
    compsBySubject[subName] = [];
    for (const c of comps) {
      const row = await prisma.competency.create({ data: { subjectId: subjects[subName].id, theme: c.theme, comp: c.comp } });
      compsBySubject[subName].push({ row, evals: c.evals });
    }
  }

  // Évaluations par matière/période (2 form + 1 cert), pour la classe
  // On stocke les évals créées par matière+période pour générer les notes ensuite.
  const evalsByPeriod = { [p1.id]: [], [p2.id]: [] };
  const evalTemplate = (subName, periodCode) => ([
    { titre: `Interrogation ${subName} ${periodCode}`, type: "form", date: periodCode === "P1" ? "12/10" : "23/01", ponderation: 10, bareme: 10 },
    { titre: `Travail ${subName} ${periodCode}`, type: "form", date: periodCode === "P1" ? "06/11" : "29/01", ponderation: 10, bareme: 10 },
    { titre: `Contrôle ${subName} ${periodCode}`, type: "cert", date: periodCode === "P1" ? "21/11" : "06/02", ponderation: 30, bareme: 10 },
  ]);
  for (const period of [p1, p2]) {
    for (const s of SUBJECTS) {
      for (const tpl of evalTemplate(s.nom, period.code)) {
        const ev = await prisma.evaluation.create({
          data: { subjectId: subjects[s.nom].id, klassId: klass.id, periodId: period.id, titre: tpl.titre, type: tpl.type, date: tpl.date, ponderation: tpl.ponderation, bareme: tpl.bareme, encoded: true },
        });
        evalsByPeriod[period.id].push({ ev, subName: s.nom });
      }
    }
  }

  // Rattachement éval↔compétence (pour la couverture) — sur P2, autant que `evals`
  for (const [subName, comps] of Object.entries(compsBySubject)) {
    const subjectP2Evals = evalsByPeriod[p2.id].filter((e) => e.subName === subName);
    for (const c of comps) {
      for (let i = 0; i < c.evals && i < subjectP2Evals.length; i++) {
        await prisma.evaluationCompetency.create({ data: { evaluationId: subjectP2Evals[i].ev.id, competencyId: c.row.id } });
      }
    }
  }

  // Élèves + troubles + notes (P1 décalée de -0.4 pour produire une tendance) + comportement (élève focus)
  for (let i = 0; i < STUDENTS.length; i++) {
    const st = STUDENTS[i];
    const student = await prisma.student.create({
      data: { prenom: st.prenom, nom: st.nom, klassId: klass.id, style: st.style, comp: st.comp, part: st.part, focus: !!st.focus, risk: !!st.risk },
    });
    for (const code of st.amen) {
      await prisma.studentTrouble.create({ data: { studentId: student.id, troubleCode: code } });
    }

    const rng = makeRng((i + 1) * 7 + 3);
    for (const period of [p1, p2]) {
      const center = st.moy + (period.code === "P1" ? -0.4 : 0);
      for (const { ev } of evalsByPeriod[period.id]) {
        const note = clampNote(center + (rng() - 0.5) * 3);
        await prisma.grade.create({ data: { evaluationId: ev.id, studentId: student.id, note } });
      }
    }

    // Journal de comportement uniquement pour l'élève focus (comme le mock)
    if (st.focus) {
      for (const e of COMPORTEMENT) {
        const subId = e.matiere ? subjects[e.matiere]?.id ?? null : null;
        await prisma.behaviorEntry.create({ data: { studentId: student.id, date: e.date, type: e.type, motif: e.motif, subjectId: subId, note: e.note } });
      }
    }
  }

  // ── Lot 3 demo : statuts absence pour Nora El Amrani (élève focus) ──────
  // On cherche Nora (focus=true) et on modifie 1 note MA P2 + 1 note FR P2.
  const nora = await prisma.student.findFirst({ where: { prenom: "Nora", nom: "El Amrani" } });
  if (nora) {
    // Première éval Mathématiques P2 → abs_just (note=null)
    const mathP2Evals = await prisma.evaluation.findMany({
      where: { subjectId: subjects["Mathématiques"].id, klassId: klass.id, periodId: p2.id },
      orderBy: { id: "asc" },
    });
    if (mathP2Evals.length >= 2) {
      // Use 2nd eval (index 1) so sections demo on 1st stays intact
      const ev = mathP2Evals[1];
      await prisma.grade.update({
        where: { evaluationId_studentId: { evaluationId: ev.id, studentId: nora.id } },
        data: { status: "abs_just", note: null },
      });
    }
    // Deuxième éval Français P2 → abs_nonjust (note=null)
    const frP2Evals = await prisma.evaluation.findMany({
      where: { subjectId: subjects["Français"].id, klassId: klass.id, periodId: p2.id },
      orderBy: { id: "asc" },
    });
    if (frP2Evals.length >= 1) {
      const ev = frP2Evals[0];
      await prisma.grade.update({
        where: { evaluationId_studentId: { evaluationId: ev.id, studentId: nora.id } },
        data: { status: "abs_nonjust", note: null },
      });
    }
  }

  // ── Sections pour la 1re éval Mathématiques P2 (demo lot 2) ──────────────
  // Identifier la première éval MA de P2 (type "form", 1re dans l'ordre de création)
  const mathSubject = subjects["Mathématiques"];
  const p2Period = p2;
  const firstMathP2Eval = await prisma.evaluation.findFirst({
    where: { subjectId: mathSubject.id, klassId: klass.id, periodId: p2Period.id },
    orderBy: { id: "asc" },
  });
  if (firstMathP2Eval) {
    // Créer 2 sections dont la somme = bareme (10)
    const sec1 = await prisma.evaluationSection.create({
      data: { evaluationId: firstMathP2Eval.id, titre: "Connaissances", pointsMax: 6, ordre: 0 },
    });
    const sec2 = await prisma.evaluationSection.create({
      data: { evaluationId: firstMathP2Eval.id, titre: "Application", pointsMax: 4, ordre: 1 },
    });
    // Pour chaque Grade existant sur cette éval, créer des GradeSection cohérentes (sum = note)
    const existingGrades = await prisma.grade.findMany({ where: { evaluationId: firstMathP2Eval.id } });
    for (const g of existingGrades) {
      if (g.note == null) continue;
      // Répartition 60/40, clampée à chaque pointsMax
      const raw1 = Math.round((g.note * 0.6) * 2) / 2; // arrondi à 0.5
      const p1clamped = Math.min(raw1, sec1.pointsMax);
      const p2clamped = Math.min(g.note - p1clamped, sec2.pointsMax);
      // Ajuster si la somme ne colle pas exactement (ex. note = 9.5)
      const diff = g.note - (p1clamped + p2clamped);
      const points1 = Math.min(p1clamped + diff, sec1.pointsMax);
      const points2 = g.note - points1;
      await prisma.gradeSection.create({ data: { gradeId: g.id, sectionId: sec1.id, points: points1 } });
      await prisma.gradeSection.create({ data: { gradeId: g.id, sectionId: sec2.id, points: points2 } });
    }
  }

  // Messages parents
  const allStudents = await prisma.student.findMany({ orderBy: { id: "asc" } });
  for (const m of PARENT_MSGS) {
    const studentId = m.studentIdx == null ? null : allStudents[m.studentIdx].id;
    await prisma.parentMessage.create({ data: { studentId, canal: m.canal, date: m.date, titre: m.titre, lu: m.lu, direction: m.direction, broadcast: m.broadcast } });
  }

  const counts = {
    users: await prisma.user.count(),
    students: await prisma.student.count(),
    evaluations: await prisma.evaluation.count(),
    grades: await prisma.grade.count(),
  };
  console.log("Seed terminé :", counts);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
