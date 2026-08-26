// CorrectionDrawer.jsx — Flux de correction des copies (Phase 2, dernière brique).
// Pour une évaluation AYANT un corrigé : upload des copies → lecture LOCALE +
// correction par question → cotes PROPOSÉES éditables → enregistrement.
// Rien n'est noté sans validation. Appelle POST /evaluations/:id/correction/scan
// puis PUT /evaluations/:id/grades (endpoint existant).
import { useEffect, useState } from "react";
import { Drawer, Btn, Icon, Avatar, inputStyle } from "../components.jsx";
import { api } from "../api.js";

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const comma = dataUrl.indexOf(",");
      resolve({ filename: file.name, imageBase64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function rowState(r) {
  if (!r.include) return { c: "0", t: "Ignorée", muted: true };
  if (!r.studentId) return { c: "25", t: "À assigner" };
  if (r.status === "error") return { c: "25", t: "Illisible" };
  if (r.needsReview && r.needsReview.length) return { c: "60", t: "À vérifier" };
  return { c: "150", t: "OK" };
}

export function CorrectionDrawer({ open, ev, klassId, period, onClose, onCommitted }) {
  const [copies, setCopies] = useState([]);
  const [roster, setRoster] = useState([]);
  const [rows, setRows] = useState(null);
  const [max, setMax] = useState(0);
  const [expanded, setExpanded] = useState({});
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (!open) return;
    setCopies([]); setRows(null); setError(null); setDone(null); setExpanded({});
    if (klassId) {
      api(`/classes/${klassId}/students?period=${period}`)
        .then((s) => setRoster([...s].sort((a, b) => a.nom.localeCompare(b.nom))))
        .catch(() => setRoster([]));
    }
  }, [open, klassId, period]);

  function addFiles(list) {
    const files = Array.from(list || []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    Promise.all(files.map(readAsBase64)).then((news) => setCopies((prev) => [...prev, ...news]));
  }

  async function launch() {
    setError(null);
    setScanning(true);
    try {
      const res = await api(`/evaluations/${ev.id}/correction/scan`, {
        method: "POST",
        body: JSON.stringify({ copies: copies.map((c) => ({ filename: c.filename, imageBase64: c.imageBase64 })) }),
      });
      setMax(res.max);
      setRows(res.rows.map((r) => ({ ...r, include: r.status !== "error", note: r.total })));
    } catch (e) {
      setError(e.message || "Échec de la lecture (Ollama lancé ? corrigé défini ?).");
    } finally {
      setScanning(false);
    }
  }

  function updateRow(i, patch) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  function duplicateIds(rs) {
    const count = new Map();
    for (const r of rs) if (r.include && r.studentId) count.set(r.studentId, (count.get(r.studentId) || 0) + 1);
    return new Set([...count.entries()].filter(([, n]) => n > 1).map(([id]) => id));
  }

  function validate() {
    const kept = rows.filter((r) => r.include && r.studentId);
    if (!kept.length) return "Assignez au moins une copie à un élève.";
    if (duplicateIds(rows).size) return "Un même élève est assigné à plusieurs copies.";
    for (const r of kept) {
      const n = Number(r.note);
      if (r.note !== "" && r.note != null && (Number.isNaN(n) || n < 0 || n > ev.bareme)) {
        return `Cote hors barème (0…${ev.bareme}) pour « ${r.rawName || r.filename} ».`;
      }
    }
    return null;
  }

  async function commit() {
    const msg = validate();
    if (msg) { setError(msg); return; }
    setSaving(true);
    setError(null);
    try {
      const grades = rows
        .filter((r) => r.include && r.studentId)
        .map((r) => ({ studentId: r.studentId, note: r.note === "" || r.note == null ? null : Number(r.note) }));
      await api(`/evaluations/${ev.id}/grades`, { method: "PUT", body: JSON.stringify({ grades }) });
      setDone({ saved: grades.length });
      if (onCommitted) onCommitted();
    } catch (e) {
      setError(e.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  const dupes = rows ? duplicateIds(rows) : new Set();
  const barMismatch = rows && max !== ev?.bareme;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Corriger les copies"
      sub={ev ? `${ev.titre} · barème /${ev.bareme}` : undefined}
      width={620}
      footer={
        rows && !done ? (
          <>
            {error && <span style={{ fontSize: 12.5, color: "oklch(0.55 0.16 25)", marginRight: "auto" }}>{error}</span>}
            <Btn kind="ghost" onClick={() => setRows(null)}>Recommencer</Btn>
            <Btn kind="primary" icon="check" onClick={commit} disabled={saving}>
              {saving ? "Enregistrement…" : "Valider & enregistrer"}
            </Btn>
          </>
        ) : null
      }
    >
      {/* Bandeau honnêteté */}
      <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginBottom: 14, lineHeight: 1.5 }}>
        Lecture <b>locale</b> des copies manuscrites et correction contre le corrigé. Les cotes sont
        <b> proposées</b> et à <b>vérifier</b> ligne par ligne avant enregistrement.
      </div>

      {done ? (
        <div style={{ textAlign: "center", padding: "30px 10px" }}>
          <div style={{ width: 48, height: 48, borderRadius: "50%", background: "oklch(0.95 0.05 150)", color: "oklch(0.5 0.13 150)", display: "grid", placeItems: "center", margin: "0 auto 12px" }}>
            <Icon name="check" size={24} stroke={2.5} />
          </div>
          <div style={{ fontWeight: 700, color: "var(--ink)" }}>{done.saved} cote{done.saved > 1 ? "s" : ""} enregistrée{done.saved > 1 ? "s" : ""}</div>
          <div style={{ marginTop: 16 }}><Btn kind="ghost" onClick={onClose}>Fermer</Btn></div>
        </div>
      ) : !rows ? (
        // Étape upload
        <>
          <label style={{ display: "block", width: "100%", border: `1.5px dashed ${copies.length ? "var(--primary)" : "var(--border)"}`, borderRadius: 14,
            padding: "30px 20px", background: copies.length ? "var(--primary-soft)" : "var(--surface-2)", cursor: "pointer", textAlign: "center" }}>
            <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <div style={{ width: 46, height: 46, borderRadius: 12, background: "var(--surface)", color: copies.length ? "var(--primary)" : "var(--ink-soft)", display: "grid", placeItems: "center", margin: "0 auto 10px" }}>
              <Icon name={copies.length ? "check" : "scan"} size={22} stroke={2} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
              {copies.length ? `${copies.length} copie${copies.length > 1 ? "s" : ""} prête${copies.length > 1 ? "s" : ""}` : "Choisir les copies (images)"}
            </div>
            <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 3 }}>JPG / PNG · une copie par image</div>
          </label>
          {error && <p style={{ color: "oklch(0.55 0.16 25)", fontSize: 13, marginTop: 12 }}>{error}</p>}
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
            <Btn kind="ai" icon="sparkle" onClick={launch} disabled={!copies.length || scanning}>
              {scanning ? "Lecture en cours…" : "Lire & corriger"}
            </Btn>
          </div>
        </>
      ) : (
        // Étape validation
        <>
          {barMismatch && (
            <div style={{ margin: "0 0 12px", padding: "8px 11px", borderRadius: 9, fontSize: 12, color: "oklch(0.5 0.12 70)", background: "oklch(0.96 0.05 80)", border: "1px solid oklch(0.85 0.08 75)" }}>
              Total du corrigé : /{max} — barème de l'évaluation : /{ev.bareme}. Ajustez les cotes si besoin.
            </div>
          )}
          {rows.map((r, i) => {
            const st = rowState(r);
            const isDupe = r.include && r.studentId && dupes.has(r.studentId);
            const isOpen = expanded[i];
            return (
              <div key={i} style={{ border: `1px solid ${isDupe ? "oklch(0.8 0.12 25)" : "var(--border)"}`, borderRadius: 11, padding: 11, marginBottom: 10, opacity: r.include ? 1 : 0.55, background: "var(--surface)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {r.studentId && <Avatar student={roster.find((s) => s.id === r.studentId) || { id: r.studentId, prenom: "", nom: "" }} size={26} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <select value={r.studentId ?? ""} onChange={(e) => updateRow(i, { studentId: e.target.value ? Number(e.target.value) : null })}
                      style={{ ...inputStyle, padding: "6px 9px", borderColor: !r.studentId ? "oklch(0.8 0.1 40)" : "var(--border)" }}>
                      <option value="">— non assigné —</option>
                      {roster.map((s) => <option key={s.id} value={s.id}>{s.prenom} {s.nom}</option>)}
                    </select>
                    <div style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      lu : {r.rawName || "—"} · {r.filename}
                    </div>
                  </div>
                  <input type="number" min={0} max={ev.bareme} step={0.5} value={r.note ?? ""} onChange={(e) => updateRow(i, { note: e.target.value })}
                    style={{ width: 64, textAlign: "center", border: "1px solid var(--border)", borderRadius: 8, padding: "6px 4px", fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 13.5, color: "var(--ink)", background: "var(--surface)" }} />
                  <span style={{ fontSize: 11, color: "var(--ink-soft)", width: 26 }}>/{ev.bareme}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 999,
                    color: st.muted ? "var(--ink-soft)" : `oklch(0.45 0.12 ${st.c})`, background: st.muted ? "var(--surface-2)" : `oklch(0.95 0.04 ${st.c})` }}>{st.t}</span>
                  <button onClick={() => updateRow(i, { include: !r.include })} title={r.include ? "Exclure" : "Réinclure"}
                    style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8, width: 28, height: 28, display: "grid", placeItems: "center", cursor: "pointer", color: r.include ? "var(--ink-soft)" : "oklch(0.55 0.14 150)" }}>
                    <Icon name={r.include ? "trash" : "plus"} size={13} stroke={2} />
                  </button>
                </div>

                {r.questions && r.questions.length > 0 && (
                  <>
                    <button onClick={() => setExpanded((p) => ({ ...p, [i]: !p[i] }))}
                      style={{ marginTop: 8, border: "none", background: "none", cursor: "pointer", color: "var(--ink-soft)", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4, padding: 0, fontFamily: "var(--font-ui)" }}>
                      <Icon name={isOpen ? "chevD" : "chevR"} size={13} stroke={2} />détail par question ({r.total}/{r.max})
                    </button>
                    {isOpen && (
                      <div style={{ marginTop: 8, borderTop: "1px solid var(--border)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                        {r.questions.map((q, qi) => (
                          <div key={qi} style={{ fontSize: 12, display: "flex", justifyContent: "space-between", gap: 8 }}>
                            <span style={{ color: "var(--ink-soft)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              Q{qi + 1} · lu : « {q.text || "—"} » <i>({q.method})</i>
                            </span>
                            <span style={{ fontFamily: "var(--font-num)", fontWeight: 700, color: q.needsReview ? "oklch(0.5 0.12 70)" : "var(--ink)" }}>{q.points}/{q.max}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {r.error && <div style={{ fontSize: 11.5, color: "oklch(0.55 0.16 25)", marginTop: 6 }}>{r.error}</div>}
              </div>
            );
          })}
        </>
      )}
    </Drawer>
  );
}
