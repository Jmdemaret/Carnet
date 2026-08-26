// absences.js — agrégation et alertes de suivi. PUR : aucune I/O, testable seul.
//
// Règle structurante : le fait administratif est JOURNALIER. Un mot des parents
// couvre une journée, pas sept heures de cours. Tout se compte, se justifie et
// s'alerte par couple (élève, jour) — jamais par ligne d'appel, sinon une seule
// journée d'absence s'affiche comme sept absences et se justifie sept fois.

// Nombre de jours ouvrables écoulés depuis l'absence, aujourd'hui compris.
// L'alerte se déclenche à partir de ce seuil.
export const SEUIL_ALERTE_JOURS = 2;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseISO(s) {
  if (typeof s !== "string" || !ISO_RE.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : null;
}

// Jours ouvrables (lun-ven) strictement après `dateISO`, jusqu'à `aujourdhuiISO`
// inclus. Absence le lundi + aujourd'hui mercredi => 2.
export function joursOuvrablesEcoules(dateISO, aujourdhuiISO) {
  const debut = parseISO(dateISO);
  const fin = parseISO(aujourdhuiISO);
  if (!debut || !fin || fin <= debut) return 0;
  let n = 0;
  const cur = new Date(debut);
  cur.setUTCDate(cur.getUTCDate() + 1);
  while (cur <= fin) {
    const j = cur.getUTCDay();
    if (j !== 0 && j !== 6) n++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return n;
}

// L'origine se DÉDUIT de la séance, sans colonne supplémentaire :
// appel pas encore fait (presenceAt null) => absence annoncée par le secrétariat ;
// appel fait => absence constatée en classe.
const origineDe = (session) => (session && session.presenceAt ? "constatee" : "annoncee");

// Regroupe des lignes d'appel en entrées (élève, jour).
// Chaque ligne attendue : { id, studentId, statut, justifie, session:{date, startTime, presenceAt} }
export function groupByStudentDay(rows = []) {
  const parCle = new Map();
  for (const r of rows) {
    if (!r || !r.session) continue;
    const date = r.session.date;
    const cle = `${r.studentId}|${date}`;
    if (!parCle.has(cle)) {
      parCle.set(cle, { studentId: r.studentId, date, heures: [], absences: 0, retards: 0 });
    }
    const jour = parCle.get(cle);
    jour.heures.push({
      attendanceId: r.id,
      startTime: r.session.startTime ?? null,
      statut: r.statut,
      justifie: !!r.justifie,
      origine: origineDe(r.session),
    });
    if (r.statut === "absent") jour.absences++;
    else if (r.statut === "retard") jour.retards++;
  }

  return [...parCle.values()]
    .map((jour) => {
      jour.heures.sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
      const abs = jour.heures.filter((h) => h.statut === "absent");
      // Justifié = TOUTES les absences du jour le sont. Une seule heure non
      // couverte suffit à maintenir le suivi ouvert.
      jour.justifie = abs.length > 0 && abs.every((h) => h.justifie);
      const origines = new Set(jour.heures.map((h) => h.origine));
      jour.origine = origines.size > 1 ? "mixte" : [...origines][0] ?? "annoncee";
      return jour;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.studentId - b.studentId);
}

// Une journée est en alerte si elle porte au moins une absence NON justifiée
// et que le délai de retour du justificatif est dépassé.
export function estEnAlerte(jour, aujourdhuiISO, seuil = SEUIL_ALERTE_JOURS) {
  if (!jour || !jour.absences || jour.justifie) return false;
  return joursOuvrablesEcoules(jour.date, aujourdhuiISO) >= seuil;
}

// L'élève était-il absent à TOUTES les heures de cours de la journée ?
// Sert au pré-remplissage du statut d'évaluation : une évaluation ne porte pas
// d'heure, donc « absent en 1re heure » ne dit RIEN de l'interro de 4e heure.
// Seule une absence sur la journée entière est un indice utilisable.
export function absenceJournee(jour, nbCoursDuJour) {
  if (!jour || !nbCoursDuJour) return false;
  return jour.absences >= nbCoursDuJour;
}
