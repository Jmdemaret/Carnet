// seed-demo.js — enrichit la base de DÉMONSTRATION.
//
// À lancer APRÈS prisma/seed.js, qui pose les données de référence (périodes,
// matières, rôles, comptes, motifs…) et la classe « 3e B ». Ce script ajoute
// ce qu'il faut pour montrer l'application complète :
//   • 4 classes supplémentaires avec leurs élèves
//   • un HORAIRE hebdomadaire pour chaque classe (sans lui, le module
//     Présences n'a rien à afficher)
//   • des séances récentes avec appel fait : présents, absents, retards,
//     dont des absences justifiées
//   • des notes de participation/comportement rattachées à ces séances
//   • des évaluations cotées, et un corrigé complet pour démontrer la Phase 2
//
// Tout est SYNTHÉTIQUE et déterministe (tirage à graine fixe) : deux exécutions
// produisent la même base.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// ── Garde-fou : jamais sur les vraies données ────────────────────────────────
const url = String(process.env.DATABASE_URL || "");
if (url.includes("dev.db")) {
  console.error("REFUS : seed-demo.js ne s'exécute pas sur dev.db (données réelles).");
  console.error('Utilisez DATABASE_URL="file:./demo.db".');
  process.exit(1);
}

const PRENOMS = [
  "Lotte", "Jasper", "Fien", "Wout", "Noor", "Senne", "Marie", "Tuur", "Amber", "Vic",
  "Elise", "Milan", "Hanne", "Lars", "Juno", "Kobe", "Sara", "Bram", "Lina", "Ruben",
  "Nore", "Stan", "Yara", "Jonas",
];
const NOMS = [
  "Peeters", "Janssens", "Maes", "Willems", "Claes", "Goossens", "Wouters", "De Smet",
  "Dubois", "Lambert", "Martin", "Simon", "Dupont", "Leroy", "Van Damme", "De Vos",
  "Mertens", "Hermans", "Vermeulen", "Cools", "Van den Berg", "Declercq", "Nguyen", "Aydin",
];
const STYLES = ["Visuel", "Auditif", "Kinesthésique", "Lecture/écriture", "Logique"];

// Classes ajoutées à « 3e B » (créée par seed.js).
const CLASSES = [
  { nom: "1re A", niveau: "1re", effectif: 20 },
  { nom: "2e C", niveau: "2e", effectif: 22 },
  { nom: "4e A", niveau: "4e", effectif: 19 },
  { nom: "5e B", niveau: "5e", effectif: 17 },
];

// Horaire type : chaque classe reçoit une de ces grilles (1 = lundi … 5 = vendredi).
const GRILLES = [
  [[1, "08:30", "09:20"], [2, "10:20", "11:10"], [4, "09:25", "10:15"], [5, "13:10", "14:00"]],
  [[1, "09:25", "10:15"], [3, "08:30", "09:20"], [4, "11:15", "12:05"], [5, "14:05", "14:55"]],
  [[2, "08:30", "09:20"], [3, "10:20", "11:10"], [4, "13:10", "14:00"], [5, "09:25", "10:15"]],
  [[1, "11:15", "12:05"], [2, "13:10", "14:00"], [3, "14:05", "14:55"], [5, "08:30", "09:20"]],
  [[1, "10:20", "11:10"], [2, "09:25", "10:15"], [3, "11:15", "12:05"], [4, "08:30", "09:20"]],
];

// Tirage déterministe (même principe que seed.js).
function makeRng(graine) {
  let s = graine;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}
const rnd = makeRng(4242);
const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
const round1 = (x) => Math.round(x * 10) / 10;

const p2 = (n) => String(n).padStart(2, "0");
const isoOf = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const isoWeekday = (d) => (d.getDay() === 0 ? 7 : d.getDay());

// Les N derniers jours ouvrables, du plus ancien au plus récent.
function joursOuvrables(n) {
  const out = [];
  const cur = new Date();
  while (out.length < n) {
    if (isoWeekday(cur) <= 5) out.push(new Date(cur));
    cur.setDate(cur.getDate() - 1);
  }
  return out.reverse();
}

async function main() {
  const subjects = await prisma.subject.findMany({ orderBy: { id: "asc" } });
  const periode = (await prisma.period.findFirst({ where: { courante: true } }))
    ?? (await prisma.period.findFirst({ orderBy: { code: "asc" } }));
  const motifs = await prisma.behaviorMotif.findMany();
  const profs = await prisma.user.findMany({ where: { role: { in: ["titulaire", "enseignant"] } } });
  if (!subjects.length || !periode) {
    console.error("REFUS : lancez d'abord `node prisma/seed.js` (données de référence absentes).");
    process.exit(1);
  }

  // ── Classes supplémentaires + élèves ──────────────────────────────────────
  let iNom = 0;
  for (const [i, c] of CLASSES.entries()) {
    const klass = await prisma.klass.create({
      data: {
        nom: c.nom, niveau: c.niveau, anneeScolaire: "2025-2026", active: true,
        titulaireId: profs.length ? profs[i % profs.length].id : null,
      },
    });
    for (const s of subjects) {
      await prisma.classSubject.create({ data: { klassId: klass.id, subjectId: s.id } });
    }
    for (let k = 0; k < c.effectif; k++) {
      await prisma.student.create({
        data: {
          prenom: PRENOMS[(iNom * 7 + k) % PRENOMS.length],
          nom: NOMS[(iNom * 5 + k * 3) % NOMS.length],
          klassId: klass.id,
          style: pick(STYLES),
          comp: round1(2.5 + rnd() * 2.4),
          part: round1(2.3 + rnd() * 2.5),
          focus: rnd() < 0.08,
          risk: rnd() < 0.14,
        },
      });
    }
    iNom++;
  }

  // ── Horaire de TOUTES les classes (y compris « 3e B ») ────────────────────
  const classes = await prisma.klass.findMany({ where: { active: true }, orderBy: { id: "asc" } });
  for (const [i, klass] of classes.entries()) {
    const grille = GRILLES[i % GRILLES.length];
    for (const [ordre, [weekday, startTime, endTime]] of grille.entries()) {
      await prisma.scheduleSlot.create({ data: { klassId: klass.id, weekday, startTime, endTime, ordre } });
    }
  }

  // ── Séances récentes avec appel fait ──────────────────────────────────────
  const jours = joursOuvrables(12);
  let nbSeances = 0;
  let nbPresences = 0;
  let nbNotes = 0;

  for (const klass of classes) {
    const eleves = await prisma.student.findMany({ where: { klassId: klass.id }, select: { id: true } });
    const slots = await prisma.scheduleSlot.findMany({ where: { klassId: klass.id } });
    if (!eleves.length) continue;

    for (const jour of jours) {
      const wd = isoWeekday(jour);
      const date = isoOf(jour);
      for (const slot of slots.filter((s) => s.weekday === wd)) {
        const session = await prisma.session.create({
          data: {
            klassId: klass.id, slotId: slot.id, date, startTime: slot.startTime,
            titre: rnd() < 0.5 ? "Woordenschat" : "Grammatica",
            contenu: "Exercices et correction collective.",
            presenceAt: new Date(`${date}T${slot.startTime}:00`),
            effectif: eleves.length,
          },
        });
        nbSeances++;

        // Quelques exceptions : présent = aucune ligne.
        for (const e of eleves) {
          const tirage = rnd();
          if (tirage < 0.06) {
            await prisma.attendance.create({
              data: { sessionId: session.id, studentId: e.id, statut: "absent", justifie: rnd() < 0.6 },
            });
            nbPresences++;
          } else if (tirage < 0.10) {
            await prisma.attendance.create({
              data: { sessionId: session.id, studentId: e.id, statut: "retard" },
            });
            nbPresences++;
          }
        }

        // Participation / comportement rattaché à la séance.
        if (motifs.length && rnd() < 0.5) {
          const motif = pick(motifs);
          const eleve = pick(eleves);
          await prisma.behaviorEntry.create({
            data: {
              studentId: eleve.id, sessionId: session.id, date,
              type: motif.category, motif: motif.label, note: "",
            },
          });
          nbNotes++;
        }
      }
    }
  }

  // ── Évaluations cotées pour les nouvelles classes ─────────────────────────
  const nouvelles = classes.filter((k) => CLASSES.some((c) => c.nom === k.nom));
  let nbEvals = 0;
  let nbCotes = 0;
  let evalPourCorrige = null;

  for (const klass of nouvelles) {
    const eleves = await prisma.student.findMany({ where: { klassId: klass.id } });
    for (const [j, sub] of subjects.slice(0, 3).entries()) {
      for (let n = 0; n < 2; n++) {
        const bareme = n === 0 ? 20 : 10;
        const ev = await prisma.evaluation.create({
          data: {
            subjectId: sub.id, klassId: klass.id, periodId: periode.id,
            titre: n === 0 ? `Contrôle ${sub.abbr}` : `Interrogation ${sub.abbr}`,
            type: n === 0 ? "cert" : "form",
            date: `${p2(3 + j * 4 + n)}/${p2(2 + (j % 3))}`,
            ponderation: n === 0 ? 30 : 10,
            bareme, encoded: true,
          },
        });
        nbEvals++;
        if (!evalPourCorrige) evalPourCorrige = ev;
        for (const e of eleves) {
          const tirage = rnd();
          if (tirage < 0.04) {
            await prisma.grade.create({ data: { evaluationId: ev.id, studentId: e.id, note: null, status: "abs_just" } });
          } else {
            await prisma.grade.create({
              data: {
                evaluationId: ev.id, studentId: e.id,
                note: round1(Math.max(0, Math.min(bareme, bareme * (0.45 + rnd() * 0.5)))),
                status: "note",
              },
            });
          }
          nbCotes++;
        }
      }
    }
  }

  // ── Un corrigé complet, pour démontrer la correction (Phase 2) ────────────
  if (evalPourCorrige) {
    const questions = [
      { type: "closed", prompt: "Vertaal : la maison", points: 2, accepted: ["het huis", "huis"], tolerance: 0.85 },
      { type: "closed", prompt: "Vertaal : le chat", points: 2, accepted: ["de kat", "kat"], tolerance: 0.85 },
      { type: "closed", prompt: "Conjugue « zijn » (ik)", points: 2, accepted: ["ik ben", "ben"], tolerance: 0.9 },
      { type: "open", prompt: "Beschrijf je weekend in drie zinnen.", points: 6,
        modelAnswer: "Ik ging naar zee met mijn familie in het weekend.", keywords: ["weekend", "zee", "familie"] },
    ];
    for (const [ordre, q] of questions.entries()) {
      await prisma.evaluationQuestion.create({
        data: {
          evaluationId: evalPourCorrige.id, ordre, type: q.type,
          prompt: q.prompt, points: q.points,
          accepted: JSON.stringify(q.accepted || []),
          tolerance: q.tolerance ?? 0.85,
          modelAnswer: q.modelAnswer ?? null,
          keywords: JSON.stringify(q.keywords || []),
        },
      });
    }
  }

  console.log("Démo enrichie :", {
    classes: classes.length,
    eleves: await prisma.student.count(),
    creneaux: await prisma.scheduleSlot.count(),
    seances: nbSeances,
    presences: nbPresences,
    notesComportement: nbNotes,
    evaluations: nbEvals,
    cotes: nbCotes,
    corrige: evalPourCorrige ? `« ${evalPourCorrige.titre} » (4 questions)` : "aucun",
  });
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
