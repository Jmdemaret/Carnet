// journal.js — calcul déterministe des occurrences de séances à partir de l'horaire.
// Tout en UTC pour éviter les décalages de fuseau.

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// "YYYY-MM-DD" → Date UTC à minuit. null si invalide (rejette 2026-02-30, etc.).
function parseISO(dateStr) {
  if (typeof dateStr !== "string" || !ISO_DATE_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

// Jour ISO (1 = lundi … 7 = dimanche) d'une Date.
function isoWeekday(d) {
  const g = d.getUTCDay(); // 0 = dimanche … 6 = samedi
  return g === 0 ? 7 : g;
}

// Occurrences (slotId, date, weekday, startTime, endTime) des créneaux sur
// l'intervalle [debut, fin] inclus. debut/fin sont des Date.
function computeOccurrences(slots, debut, fin) {
  const out = [];
  if (!slots.length) return out;
  const cur = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth(), debut.getUTCDate()));
  const end = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth(), fin.getUTCDate()));
  while (cur <= end) {
    const wd = isoWeekday(cur);
    const dateStr = isoDate(cur);
    for (const s of slots) {
      if (s.weekday === wd) {
        out.push({ slotId: s.id, date: dateStr, weekday: wd, startTime: s.startTime, endTime: s.endTime ?? null });
      }
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  return out;
}

export { ISO_DATE_RE, parseISO, isoDate, isoWeekday, computeOccurrences };
