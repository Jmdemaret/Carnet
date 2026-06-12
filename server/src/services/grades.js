export function round1(x) {
  return Math.round(x * 10) / 10;
}

function mean(arr) {
  if (!arr.length) return null;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

// grades: [{ type: "form"|"cert", note: number|null, bareme: number, status?: string }]
// subject: { pondForm, pondCert, certOnly? }
// status: "note" (default) | "abs_just" (excluded) | "abs_nonjust" (counts as 0)
// certOnly: si true, la pondérée se calcule sur le certificatif seul (formatif exclu).
export function subjectAverages(grades, subject) {
  const norm = (g) => {
    if (g.status === "abs_just") return null; // excluded — signal to filter out
    if (g.status === "abs_nonjust") return 0;
    if (g.note == null) return null;
    return (g.note / g.bareme) * 10;
  };
  const form = grades
    .filter((g) => g.type === "form" && g.status !== "abs_just")
    .map(norm)
    .filter((v) => v != null);
  const cert = grades
    .filter((g) => g.type === "cert" && g.status !== "abs_just")
    .map(norm)
    .filter((v) => v != null);

  const formAvg = mean(form);
  const certAvg = mean(cert);

  let pondere = null;
  if (subject.certOnly) {
    // Moyenne sur le certificatif seulement : le formatif n'entre pas dans la pondérée.
    pondere = certAvg;
  } else if (formAvg != null && certAvg != null) {
    pondere = (formAvg * subject.pondForm + certAvg * subject.pondCert) / 100;
  } else if (formAvg != null) {
    pondere = formAvg;
  } else if (certAvg != null) {
    pondere = certAvg;
  }

  return {
    form: formAvg == null ? null : round1(formAvg),
    cert: certAvg == null ? null : round1(certAvg),
    pondere: pondere == null ? null : round1(pondere),
  };
}

// Résultat en POURCENTAGE pour le bulletin.
// grades: [{ note, bareme, ponderation, status? }]
// Total = somme des points obtenus / somme des pondérations × 100, où les points
// obtenus d'une évaluation = (note / barème) × pondération (la note ramenée à sa
// pondération). Absence justifiée → exclue ; absence non justifiée → 0 ;
// évaluation non encore cotée (note null) → ignorée.
// Renvoie null si aucune évaluation cotée sur la période.
export function periodPercent(grades) {
  let sumPoints = 0;
  let sumPond = 0;
  for (const g of grades) {
    if (g.status === "abs_just") continue;
    const pond = Number(g.ponderation) || 0;
    if (pond <= 0) continue;
    if (g.status === "abs_nonjust") {
      sumPond += pond; // compte comme 0 point
      continue;
    }
    if (g.note == null || !g.bareme) continue;
    sumPoints += (g.note / g.bareme) * pond;
    sumPond += pond;
  }
  if (sumPond <= 0) return null;
  return round1((sumPoints / sumPond) * 100);
}

// ponderes: (number|null)[] — pondérées par matière
export function studentAverage(ponderes) {
  const vals = ponderes.filter((p) => p != null);
  if (!vals.length) return null;
  return round1(vals.reduce((a, b) => a + b, 0) / vals.length);
}
