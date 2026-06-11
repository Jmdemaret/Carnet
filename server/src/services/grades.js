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

// ponderes: (number|null)[] — pondérées par matière
export function studentAverage(ponderes) {
  const vals = ponderes.filter((p) => p != null);
  if (!vals.length) return null;
  return round1(vals.reduce((a, b) => a + b, 0) / vals.length);
}
