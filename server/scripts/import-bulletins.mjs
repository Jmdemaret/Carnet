// Importe les cotes des fichiers Excel "Bulletins *.xlsx" (Néerlandais) dans la base.
// Re-exécutable : pour chaque classe+période il efface d'abord les évals Néerlandais
// existantes puis réinjecte. P1 (Bulletin 1) est ignorée (laissée sans points).
//
// Usage :  cd server && node scripts/import-bulletins.mjs
import { fileURLToPath } from "node:url";
import path from "node:path";
import XLSX from "xlsx";
import { prisma } from "../src/prisma.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.resolve(__dirname, "../../Documents/Bullettin Excel");

const MAP = [
  ["Bulletins 3A.xlsx", "3e A"], ["Bulletins 3B.xlsx", "3e B"],
  ["Bulletins 4A.xlsx", "4e A"], ["Bulletins 4B.xlsx", "4e B"],
  ["Bulletins 5A.xlsx", "5e A"], ["Bulletins 5B.xlsx", "5e B"],
  ["Bulletins 6A.xlsx", "6e A"], ["Bulletins 6B.xlsx", "6e B"],
];
const SHEET_PERIOD = { "Bulletin 2": "P2", "Bulletin 3": "P3", "Bulletin 4": "P4" };

const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim().split(/\s+/).filter(Boolean);
const pad2 = (n) => String(n).padStart(2, "0");

// "DD/MM[/YY]" -> Date (année du calendrier scolaire) ; mois >= 8 -> 2025 sinon 2026.
function toDate(dd, mm) {
  const y = mm >= 8 ? 2025 : 2026;
  return new Date(Date.UTC(y, mm - 1, dd));
}
const ddmm = (dt) => `${pad2(dt.getUTCDate())}/${pad2(dt.getUTCMonth() + 1)}`;

function parseSheet(rows) {
  // Ligne des élèves : premier rang où col0 = entier et col1 non vide.
  const start = rows.findIndex((r) => /^\d+$/.test(String(r[0]).trim()) && String(r[1]).trim() !== "");
  if (start < 0) return null;

  // Ligne date/barème : parmi les rangs avant `start`, celle avec le plus de "/NN".
  // Le barème est le DERNIER "/NN" de la cellule (le premier capterait le mois de la date).
  const bar = (cell) => { const all = [...String(cell).matchAll(/\/\s*(\d+(?:[.,]\d+)?)/g)]; return all.length ? Number(all[all.length - 1][1].replace(",", ".")) : null; };
  let dateRow = 0, bestCount = -1;
  for (let i = 0; i < start; i++) {
    const count = (rows[i] || []).filter((c) => bar(c) != null).length;
    if (count > bestCount) { bestCount = count; dateRow = i; }
  }
  const titleRow = rows[0] || [];
  const dr = rows[dateRow] || [];

  // Colonnes d'évaluation = celles dont la cellule date/barème a un "/NN".
  const evals = [];
  for (let c = 2; c < dr.length; c++) {
    const bareme = bar(dr[c]);
    if (bareme == null) continue;
    const titre = String(titleRow[c] || rows[1]?.[c] || `Éval ${c}`).trim() || `Éval ${c}`;
    const dm = String(dr[c]).match(/(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?/);
    const date = dm ? toDate(Number(dm[1]), Number(dm[2])) : null;
    evals.push({ col: c, titre, bareme, date });
  }

  // Colonnes Savoir être (Comportement / Matériel) repérées par l'en-tête.
  const denorm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let compCol = -1, matCol = -1;
  titleRow.forEach((h, i) => { const n = denorm(h); if (n.includes("comportement")) compCol = i; if (n.includes("materiel")) matCol = i; });

  // Élèves.
  const students = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i] || [];
    if (!/^\d+$/.test(String(r[0]).trim()) || String(r[1]).trim() === "") break;
    students.push({ name: String(r[1]).trim(), cells: r });
  }
  return { evals, students, compCol, matCol };
}

const ABSENT = /^(a|abs|absent|abst)$/i;
function parseCell(v, bareme) {
  const s = String(v).trim();
  if (s === "") return { skip: true };
  if (ABSENT.test(s)) return { status: "abs_just", note: null };
  const n = Number(s.replace(",", "."));
  if (Number.isNaN(n)) return { skip: true, unknown: s };
  return { status: "note", note: Math.max(0, Math.min(n, bareme)) };
}

function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const d = Array.from({ length: m + 1 }, (_, i) => { const row = new Array(n + 1).fill(0); row[0] = i; return row; });
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
  }
  return d[m][n];
}
// Un token de l'Excel "correspond" à un token du roster (égal ou très proche).
function nearTok(t, set) {
  for (const r of set) {
    if (t === r) return true;
    const min = Math.min(t.length, r.length);
    if (min >= 4 && lev(t, r) <= 2) return true;
    if (min >= 3 && lev(t, r) <= 1) return true;
  }
  return false;
}

// Rapproche les noms Excel des élèves de la classe (ordre nom/prénom indifférent).
function matchRoster(excelNames, roster) {
  const rosterTok = roster.map((r) => ({ r, tok: new Set([...norm(r.prenom), ...norm(r.nom)]) }));
  const used = new Set();
  const result = new Map(); // excelName -> studentId
  const unmatched = [];
  // Passe 1 : ensemble de tokens identique.
  for (const name of excelNames) {
    const tok = new Set(norm(name));
    const key = [...tok].sort().join(" ");
    const hit = rosterTok.find((x) => !used.has(x.r.id) && [...x.tok].sort().join(" ") === key);
    if (hit) { used.add(hit.r.id); result.set(name, hit.r.id); }
  }
  // Passe 2 : meilleur recouvrement (>= 2 tokens communs, unique).
  for (const name of excelNames) {
    if (result.has(name)) continue;
    const tok = new Set(norm(name));
    let best = null, bestScore = 0, tie = false;
    for (const x of rosterTok) {
      if (used.has(x.r.id)) continue;
      let shared = 0; for (const t of tok) if (nearTok(t, x.tok)) shared++; // tolérant aux fautes de frappe
      if (shared > bestScore) { bestScore = shared; best = x; tie = false; }
      else if (shared === bestScore && shared > 0) tie = true;
    }
    if (best && bestScore >= 2 && !tie) { used.add(best.r.id); result.set(name, best.r.id); }
    else unmatched.push(name);
  }
  return { result, unmatched, unusedRoster: rosterTok.filter((x) => !used.has(x.r.id)).map((x) => `${x.r.prenom} ${x.r.nom}`) };
}

async function main() {
  const nl = await prisma.subject.findFirst({ where: { nom: "Néerlandais" } });
  if (!nl) throw new Error("Matière Néerlandais introuvable");

  // Crée P4 si absente (13/04/26 -> 05/07/26).
  let p4 = await prisma.period.findUnique({ where: { code: "P4" } });
  if (!p4) {
    const anneeScolaire = (await prisma.period.findFirst())?.anneeScolaire || "2025-2026";
    p4 = await prisma.period.create({ data: { code: "P4", label: "Période 4", debut: new Date("2026-04-13"), fin: new Date("2026-07-05"), courante: false, anneeScolaire } });
    console.log("→ Période P4 créée (13/04/26 → 05/07/26)");
  }
  const periods = Object.fromEntries((await prisma.period.findMany()).map((p) => [p.code, p]));

  const summary = [];
  for (const [file, klassNom] of MAP) {
    const klass = await prisma.klass.findFirst({ where: { nom: klassNom } });
    if (!klass) { console.log(`! Classe "${klassNom}" introuvable — ignorée`); continue; }
    const roster = await prisma.student.findMany({ where: { klassId: klass.id } });
    let wb;
    try { wb = XLSX.readFile(path.join(DOCS, file)); }
    catch { console.log(`! Fichier "${file}" introuvable — ignoré`); continue; }

    for (const [sheetName, pcode] of Object.entries(SHEET_PERIOD)) {
      const ws = wb.Sheets[sheetName];
      if (!ws) continue;
      const period = periods[pcode];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
      const parsed = parseSheet(rows);
      if (!parsed || parsed.evals.length === 0 || parsed.students.length === 0) continue;

      // Date des évals non datées = jour après la 1re date de la période.
      const dated = parsed.evals.map((e) => e.date).filter(Boolean).sort((a, b) => a - b);
      const firstPlus1 = dated.length ? new Date(dated[0].getTime() + 86400000) : new Date(period.debut.getTime() + 86400000);

      const { result, unmatched, unusedRoster } = matchRoster(parsed.students.map((s) => s.name), roster);

      // Idempotence : efface les évals Néerlandais existantes de cette classe+période.
      const old = await prisma.evaluation.findMany({ where: { klassId: klass.id, subjectId: nl.id, periodId: period.id }, select: { id: true } });
      const oldIds = old.map((e) => e.id);
      if (oldIds.length) {
        const g = await prisma.grade.findMany({ where: { evaluationId: { in: oldIds } }, select: { id: true } });
        await prisma.gradeSection.deleteMany({ where: { gradeId: { in: g.map((x) => x.id) } } });
        await prisma.grade.deleteMany({ where: { evaluationId: { in: oldIds } } });
        await prisma.evaluationSection.deleteMany({ where: { evaluationId: { in: oldIds } } });
        await prisma.evaluationTheme.deleteMany({ where: { evaluationId: { in: oldIds } } });
        await prisma.evaluationCompetency.deleteMany({ where: { evaluationId: { in: oldIds } } });
        await prisma.evaluation.deleteMany({ where: { id: { in: oldIds } } });
      }

      let gradeCount = 0;
      for (const e of parsed.evals) {
        const date = e.date ? ddmm(e.date) : ddmm(firstPlus1);
        const ev = await prisma.evaluation.create({
          data: { subjectId: nl.id, klassId: klass.id, periodId: period.id, titre: e.titre, type: "cert", date, ponderation: Math.round(e.bareme), bareme: e.bareme, encoded: true },
        });
        for (const s of parsed.students) {
          const sid = result.get(s.name);
          if (!sid) continue;
          const pc = parseCell(s.cells[e.col], e.bareme);
          if (pc.skip) continue;
          await prisma.grade.create({ data: { evaluationId: ev.id, studentId: sid, note: pc.note, status: pc.status } });
          gradeCount++;
        }
      }
      // Appréciations Savoir être (Comportement / Matériel) — valeurs TB/B/S/F.
      let annexCount = 0;
      if (parsed.compCol >= 0 || parsed.matCol >= 0) {
        for (const s of parsed.students) {
          const sid = result.get(s.name);
          if (!sid) continue;
          const comp = parsed.compCol >= 0 ? String(s.cells[parsed.compCol] || "").trim() : "";
          const mat = parsed.matCol >= 0 ? String(s.cells[parsed.matCol] || "").trim() : "";
          if (comp === "" && mat === "") continue; // rien à écrire → reste N/A
          await prisma.bulletinAnnex.upsert({
            where: { studentId_periodId_subjectId: { studentId: sid, periodId: period.id, subjectId: nl.id } },
            update: { comportement: comp || null, materiel: mat || null },
            create: { studentId: sid, periodId: period.id, subjectId: nl.id, comportement: comp || null, materiel: mat || null },
          });
          annexCount++;
        }
      }
      summary.push({ classe: klassNom, periode: pcode, evals: parsed.evals.length, eleves: result.size, cotes: gradeCount, annexes: annexCount, non_rapproches: unmatched, sans_cote: unusedRoster });
    }
  }

  console.log("\n===== RAPPORT D'IMPORT =====");
  for (const s of summary) {
    console.log(`\n${s.classe} ${s.periode} : ${s.evals} évals, ${s.eleves} élèves rapprochés, ${s.cotes} cotes, ${s.annexes} appréciations (comp./mat.)`);
    if (s.non_rapproches.length) console.log(`   ⚠ noms Excel NON rapprochés : ${s.non_rapproches.join(" | ")}`);
    if (s.sans_cote.length) console.log(`   ⚠ élèves de la classe sans cote : ${s.sans_cote.join(" | ")}`);
  }
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error("ERREUR:", e); await prisma.$disconnect(); process.exit(1); });
