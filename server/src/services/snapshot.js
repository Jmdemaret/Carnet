// snapshot.js — Sauvegardes complètes de la base (backup / restauration / retour arrière).
//
// Un snapshot = instantané JSON de TOUTES les tables de données, à un instant T.
// La table `Snapshot` est volontairement exclue : l'historique des sauvegardes
// doit survivre à une restauration.
//
// Ordre des tables : parents → enfants (clés étrangères). Le dump lit dans cet
// ordre ; la restauration efface dans l'ordre INVERSE puis réinsère dans l'ordre
// direct, en conservant les identifiants d'origine (les FK restent cohérentes).

// L'ordre est l'ordre d'INSERTION (parents d'abord).
export const TABLES = [
  "period",
  "subject",
  "user",
  "role",
  "trouble",
  "style",
  "behaviorMotif",
  "aiConfig",
  "klass",
  "scheduleSlot",
  "classSubject",
  "student",
  "competency",
  "session",
  "attendance", // après "student" ET "session" : dépend des deux
  "studentTrouble",
  "evaluation",
  "evaluationSection",
  "evaluationQuestion", // corrigés Phase 2 — dépend d'evaluation
  "evaluationTheme",
  "evaluationCompetency",
  "grade",
  "gradeSection",
  "behaviorEntry",
  "parentMessage",
  "bulletinAnnex",
  "userSubject",
];

// Tables résumées dans l'aperçu d'une sauvegarde.
const SUMMARY = [
  ["klass", "classes"],
  ["student", "eleves"],
  ["evaluation", "evaluations"],
  ["grade", "cotes"],
  ["competency", "competences"],
  ["session", "seances"],
  ["behaviorEntry", "comportement"],
];

// Lit toutes les tables et renvoie { data, counts, sizeBytes }.
export async function dumpAll(prisma) {
  const data = {};
  for (const t of TABLES) {
    data[t] = await prisma[t].findMany();
  }
  const counts = {};
  for (const [t, label] of SUMMARY) counts[label] = (data[t] || []).length;
  const json = JSON.stringify(data);
  return { data, counts, sizeBytes: Buffer.byteLength(json, "utf8") };
}

// Vérifie qu'un objet ressemble à un dump valide (au moins une table connue).
export function looksLikeDump(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  return TABLES.some((t) => Array.isArray(data[t]));
}

// Remplace TOUT le contenu des tables de données par celui du dump fourni.
// Effectué dans une transaction unique : tout passe ou rien ne change.
export async function restoreAll(prisma, data) {
  if (!looksLikeDump(data)) {
    const err = new Error("Format de sauvegarde invalide");
    err.code = "BAD_DUMP";
    throw err;
  }
  await prisma.$transaction(
    async (tx) => {
      // Effacer les enfants avant les parents.
      for (let i = TABLES.length - 1; i >= 0; i--) {
        await tx[TABLES[i]].deleteMany();
      }
      // Réinsérer les parents avant les enfants, en conservant les id d'origine.
      for (const t of TABLES) {
        const rows = data[t];
        if (Array.isArray(rows) && rows.length) {
          await tx[t].createMany({ data: rows });
        }
      }
    },
    { timeout: 120000, maxWait: 15000 }
  );
}
