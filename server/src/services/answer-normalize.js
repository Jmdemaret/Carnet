// Normalisation des réponses d'élèves pour la correction (Phase 2).
// Pur, sans dépendance. Même esprit que name-match.js : NFD sans accents, ASCII.
export function normalize(text, { keepPunct = false } = {}) {
  let s = String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  // Par défaut on enlève toute ponctuation ; sinon on garde une ponctuation légère.
  s = keepPunct ? s.replace(/[^a-z0-9\s.,;:!?'-]+/g, " ") : s.replace(/[^a-z0-9\s]+/g, " ");
  return s.replace(/\s+/g, " ").trim();
}
