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

// "JJ/MM" (date d'évaluation, sans année) + période → ISO "YYYY-MM-DD".
// Choisit l'année (début ou fin de période) qui fait tomber la date dans la période.
// null si format invalide.
function evalDateToISO(ddmm, period) {
  const m = /^(\d{1,2})\/(\d{1,2})$/.exec(typeof ddmm === "string" ? ddmm.trim() : "");
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const yStart = period.debut.getUTCFullYear();
  const yEnd = period.fin.getUTCFullYear();
  const debutMs = Date.UTC(yStart, period.debut.getUTCMonth(), period.debut.getUTCDate());
  const finMs = Date.UTC(yEnd, period.fin.getUTCMonth(), period.fin.getUTCDate());
  const candidates = yStart === yEnd ? [yStart] : [yStart, yEnd];
  for (const y of candidates) {
    const dt = new Date(Date.UTC(y, month - 1, day));
    if (dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
      const ms = dt.getTime();
      if (ms >= debutMs && ms <= finMs) return dt.toISOString().slice(0, 10);
    }
  }
  // Repli : année de début si la date est valide.
  const dt = new Date(Date.UTC(yStart, month - 1, day));
  return dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day ? dt.toISOString().slice(0, 10) : null;
}

export { ISO_DATE_RE, parseISO, isoDate, isoWeekday, computeOccurrences, evalDateToISO };
