// presence.js — logique PURE de l'appel (aucune I/O, testable sans base).
//
// Deux règles non négociables encodées ici :
//  1. Le serveur ne décide JAMAIS quel cours est « en cours » à partir de sa
//     propre horloge : le client envoie son heure locale, on la compare.
//  2. Le vocabulaire de présence (present/absent/retard + justifie) est
//     volontairement distinct de Grade.status. attendanceToGradeStatus() ne
//     sert qu'à AFFICHER un indice ; jamais à écrire une cote.

export const STATUTS = ["present", "absent", "retard"];
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Les heures sont des chaînes "HH:MM" zéro-paddées : l'ordre lexical vaut
// l'ordre chronologique (convention posée dans routes/schedule.js).
// Un créneau sans endTime est considéré ouvert jusqu'à la fin de la journée.
const endOf = (s) => s.endTime ?? "23:59";

// Cours précédent / en cours / suivant parmi les créneaux d'UNE journée.
// `hhmm` = heure locale du client. Renvoie les créneaux eux-mêmes, ou null.
export function pickCourses(slots, hhmm) {
  if (!Array.isArray(slots) || !slots.length || !TIME_RE.test(String(hhmm))) {
    return { prev: null, current: null, next: null };
  }
  const sorted = [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const current = sorted.find((s) => s.startTime <= hhmm && endOf(s) > hhmm) ?? null;
  const before = sorted.filter((s) => s.startTime <= hhmm && s !== current);
  return {
    prev: before.length ? before[before.length - 1] : null,
    current,
    next: sorted.find((s) => s.startTime > hhmm) ?? null,
  };
}

// Indice LECTURE SEULE pour la grille d'évaluations : « cet élève était absent
// ce jour-là ». N'écrit jamais dans Grade.status — abs_nonjust vaut un 0 à
// poids plein dans les moyennes, ça ne peut pas être un effet de bord.
export function attendanceToGradeStatus(a) {
  if (!a || a.statut !== "absent") return "note";
  return a.justifie ? "abs_just" : "abs_nonjust";
}
