// Rapprochement flou d'un nom lu (OCR / vision) avec la liste de classe.
//
// Réutilisable par l'injection scan (et, à terme, l'import Excel). Renvoie un
// SCORE de confiance dans [0,1] — contrairement au rapprochement booléen de
// scripts/import-bulletins.mjs — pour alimenter la validation « par ligne ».
// Sans dépendance externe.

const PARTICLES = new Set([
  "van", "de", "der", "den", "het", "ten", "ter", "te", "op", "in",
  "du", "des", "la", "le", "von",
]);

const round2 = (x) => Math.round(x * 100) / 100;

// Découpe en jetons normalisés : sans accents, minuscules, séparateurs unifiés.
export function normTokens(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

// Retire les particules (tussenvoegsels) ; garde l'original si tout disparaît.
function contentTokens(tokens) {
  const kept = tokens.filter((t) => !PARTICLES.has(t));
  return kept.length ? kept : tokens;
}

export function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[n];
}

// Un jeton « correspond » s'il est égal ou très proche (tolérant aux fautes).
function tokenNear(t, set) {
  for (const r of set) {
    if (t === r) return true;
    const min = Math.min(t.length, r.length);
    if (min >= 4 && levenshtein(t, r) <= 2) return true;
    if (min >= 3 && levenshtein(t, r) <= 1) return true;
  }
  return false;
}

// Similarité [0,1] entre un nom lu et un élève {prenom, nom}, insensible à
// l'ordre. Moyenne du rappel dans les deux sens (jetons en trop ET manquants
// pénalisés).
export function nameSimilarity(name, student) {
  const a = contentTokens(normTokens(name));
  const b = contentTokens(normTokens(`${student.prenom ?? ""} ${student.nom ?? ""}`));
  if (!a.length || !b.length) return 0;
  const aSet = new Set(a), bSet = new Set(b);
  let fwd = 0;
  for (const t of a) if (tokenNear(t, bSet)) fwd++;
  let bwd = 0;
  for (const t of b) if (tokenNear(t, aSet)) bwd++;
  return (fwd / a.length + bwd / b.length) / 2;
}

// Rapproche `name` du meilleur élève du roster.
// Renvoie { studentId, score, status, candidates } où status ∈
// "matched" | "ambiguous" | "unmatched".
export function matchStudent(name, roster, { threshold = 0.6 } = {}) {
  const scored = roster
    .map((s) => ({ student: s, score: nameSimilarity(name, s) }))
    .sort((x, y) => y.score - x.score);

  const candidates = scored.slice(0, 3).map((x) => ({
    id: x.student.id,
    name: `${x.student.prenom ?? ""} ${x.student.nom ?? ""}`.trim(),
    score: round2(x.score),
  }));

  const best = scored[0];
  const second = scored[1];

  if (!best || best.score < threshold) {
    return { studentId: null, score: best ? round2(best.score) : 0, status: "unmatched", candidates };
  }
  // Ambiguïté : deux candidats également plausibles → laisser le prof trancher.
  if (second && second.score >= threshold && best.score - second.score < 0.1) {
    return { studentId: null, score: round2(best.score), status: "ambiguous", candidates };
  }
  return { studentId: best.student.id, score: round2(best.score), status: "matched", candidates };
}
