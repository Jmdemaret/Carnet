// Evaluations.jsx — Saisie & gestion des évaluations (lit/écrit l'API).
import { useEffect, useMemo, useState } from "react";
import { AIChip, Avatar, Btn, Card, Icon, SubjectChip, SubjectDot, TypeBadge } from "../components.jsx";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { round1, subjColor, subjSoft } from "../data.js";

const WRITE_ROLES = ["direction", "titulaire", "enseignant"];

export function ScreenEvaluations({ period, klassId }) {
  const { user } = useAuth();
  const canWrite = WRITE_ROLES.includes(user?.role);

  const [subjects, setSubjects] = useState([]);
  const [evals, setEvals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subId, setSubId] = useState(null);
  const [selId, setSelId] = useState(null);

  // Charge matières + évaluations de la période.
  useEffect(() => {
    if (!klassId) return;
    setLoading(true);
    Promise.all([
      api("/subjects"),
      api(`/classes/${klassId}/evaluations?period=${period}`),
    ])
      .then(([subs, evList]) => {
        setSubjects(subs);
        setEvals(evList);
      })
      .catch(() => { setSubjects([]); setEvals([]); })
      .finally(() => setLoading(false));
  }, [klassId, period]);

  // Matières qui ont au moins une évaluation sur la période.
  const subjectsWithEvals = useMemo(() => {
    const ids = new Set(evals.map((e) => e.subject.id));
    return subjects.filter((s) => ids.has(s.id));
  }, [subjects, evals]);

  // Sélection par défaut de la matière puis de l'évaluation.
  useEffect(() => {
    if (subId == null && subjectsWithEvals.length) setSubId(subjectsWithEvals[0].id);
  }, [subjectsWithEvals, subId]);

  const list = useMemo(() => evals.filter((e) => e.subject.id === subId), [evals, subId]);
  useEffect(() => { setSelId(list[0] ? list[0].id : null); }, [subId, evals]);

  const sub = subjects.find((s) => s.id === subId);
  const sel = list.find((e) => e.id === selId);

  if (loading) return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;

  return (
    <div className="screen">
      {/* Sélecteur de matière */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: "var(--gap)", alignItems: "center" }}>
        {subjectsWithEvals.map((s) => (
          <button key={s.id} onClick={() => setSubId(s.id)} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer" }}>
            <SubjectChip sub={s} active={s.id === subId} />
          </button>
        ))}
        <span style={{ fontSize: 12.5, color: "var(--ink-soft)", marginLeft: 4 }}>· Période {period}</span>
        <div style={{ flex: 1 }} />
        {canWrite && <Btn kind="primary" icon="plus" size="sm">Nouvelle évaluation</Btn>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "330px minmax(0,1fr)", gap: "var(--gap)", alignItems: "start" }} className="eval-grid">
        {/* Liste évaluations */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {list.map((e) => {
            const active = e.id === selId;
            return (
              <button key={e.id} onClick={() => setSelId(e.id)} className="rowbtn" style={{ textAlign: "left", width: "100%",
                cursor: "pointer", background: "var(--surface)", borderRadius: "var(--radius)", padding: "13px 15px",
                border: active && sub ? `1.5px solid ${subjColor(sub.hue)}` : "1px solid var(--border)",
                boxShadow: active && sub ? `0 2px 10px ${subjSoft(sub.hue)}` : "none", fontFamily: "var(--font-ui)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 7 }}>
                  <TypeBadge type={e.type} />
                  {e.saisies > 0
                    ? <span style={{ fontSize: 11, fontWeight: 700, color: "oklch(0.5 0.12 150)", display: "inline-flex", alignItems: "center", gap: 3 }}><Icon name="check" size={12} stroke={2.5} />{e.saisies}/{e.total}</span>
                    : <span style={{ fontSize: 11, fontWeight: 700, color: "oklch(0.6 0.13 60)" }}>À encoder</span>}
                </div>
                <div style={{ fontWeight: 700, fontSize: 14.5, color: "var(--ink)", marginBottom: 5 }}>{e.titre}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12, color: "var(--ink-soft)" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Icon name="clock" size={12} />{e.date}</span>
                  <span>/{e.bareme}</span>
                  <span>pond. {e.ponderation}%</span>
                </div>
              </button>
            );
          })}
          {list.length === 0 && <Card><p style={{ color: "var(--ink-soft)", margin: 0, fontSize: 13.5 }}>Aucune évaluation pour cette matière.</p></Card>}
        </div>

        {/* Détail évaluation sélectionnée */}
        {sel && sub ? <EvalDetail key={sel.id} sub={sub} ev={sel} canWrite={canWrite} /> : <Card><p style={{ color: "var(--ink-soft)", margin: 0 }}>Sélectionnez une évaluation.</p></Card>}
      </div>
    </div>
  );
}

function EvalDetail({ sub, ev, canWrite }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 6 }}>
              <SubjectDot sub={sub} size={12} /><TypeBadge type={ev.type} />
            </div>
            <h2 style={{ font: "700 21px/1.1 var(--font-display)", margin: 0, color: "var(--ink)", letterSpacing: "-0.01em" }}>{ev.titre}</h2>
          </div>
          <div style={{ display: "flex", gap: 18 }}>
            <Meta label="Date" value={ev.date} />
            <Meta label="Barème" value={`/${ev.bareme}`} />
            <Meta label="Pondération" value={`${ev.ponderation}%`} />
          </div>
        </div>
      </Card>

      <ThemesIA sub={sub} ev={ev} />
      <GradeGrid ev={ev} canWrite={canWrite} />
    </div>
  );
}

function Meta({ label, value }) {
  return (
    <div style={{ textAlign: "right" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", fontFamily: "var(--font-num)", marginTop: 2 }}>{value}</div>
    </div>
  );
}

/* ---------- Extraction IA des thèmes (simulée — hors périmètre 1.B) ---------- */
function ThemesIA({ sub, ev }) {
  const [themes, setThemes] = useState((ev.themes || []).map((t) => ({ t, source: "manuel" })));
  const [state, setState] = useState("idle"); // idle | loading | proposed
  const proposed = sub.nom === "Mathématiques"
    ? ["Mise en équation", "Vérification de solution", "Problèmes concrets"]
    : ["Champ lexical", "Structure du texte", "Cohérence des idées"];

  function scan() {
    setState("loading");
    setTimeout(() => setState("proposed"), 1300);
  }
  function accept(t) {
    setThemes((cur) => cur.some((x) => x.t === t) ? cur : [...cur, { t, source: "ia" }]);
  }

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 13, flexWrap: "wrap", gap: 8 }}>
        <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Thèmes & compétences évalués</h3>
        <Btn kind="ai" icon="scan" size="sm" onClick={scan}>Analyser le sujet (PDF/scan)</Btn>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: state === "idle" ? 0 : 14 }}>
        {themes.map((th, i) => (
          <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 11px", borderRadius: 999,
            fontSize: 13, fontWeight: 600, background: subjSoft(sub.hue), color: subjColor(sub.hue, 0.38, 0.12) }}>
            {th.source === "ia" && <Icon name="sparkle" size={12} stroke={2} />}{th.t}
          </span>
        ))}
        {themes.length === 0 && <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Aucun thème encodé.</span>}
      </div>

      {state === "loading" && (
        <div style={{ display: "flex", alignItems: "center", gap: 11, background: "var(--ai-bg)", border: "1px solid var(--ai-border)",
          borderRadius: 11, padding: "13px 15px", color: "var(--ai-ink)" }}>
          <div className="spinner" style={{ width: 18, height: 18, border: "2.5px solid var(--ai-border)", borderTopColor: "var(--ai-ink)", borderRadius: "50%", animation: "spin .8s linear infinite" }} />
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>Lecture du document et extraction des thèmes…</span>
        </div>
      )}

      {state === "proposed" && (
        <div style={{ background: "var(--ai-bg)", border: "1px solid var(--ai-border)", borderRadius: 11, padding: "13px 15px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 9 }}>
            <AIChip>Proposition</AIChip>
            <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Détectés dans le sujet — ajoutez ceux qui conviennent.</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {proposed.map((t) => {
              const added = themes.some((x) => x.t === t);
              return (
                <button key={t} onClick={() => accept(t)} disabled={added} style={{ display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "5px 11px", borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: added ? "default" : "pointer",
                  border: "1px dashed var(--ai-border)", background: added ? "var(--surface-2)" : "var(--surface)",
                  color: added ? "var(--ink-soft)" : "var(--ai-ink)", fontFamily: "var(--font-ui)" }}>
                  {added ? <Icon name="check" size={12} stroke={2.5} /> : <Icon name="plus" size={12} stroke={2.5} />}{t}
                </button>
              );
            })}
          </div>
          <p style={{ fontSize: 11.5, color: "var(--ink-soft)", margin: "11px 0 0" }}>
            ⚠︎ L'extraction automatique peut se tromper sur un scan de mauvaise qualité — vérifiez toujours.
          </p>
        </div>
      )}
    </Card>
  );
}

/* ---------- Grille d'encodage des cotes (lit/écrit l'API) ---------- */
function GradeGrid({ ev, canWrite }) {
  const [rows, setRows] = useState(null);       // [{studentId, prenom, nom, note}]
  const [notes, setNotes] = useState({});       // studentId -> number|null
  const [baseline, setBaseline] = useState({}); // dernier état enregistré
  const [moyenne, setMoyenne] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    api(`/evaluations/${ev.id}/grades`).then((grid) => {
      if (!alive) return;
      const m = {};
      grid.students.forEach((s) => { m[s.studentId] = s.note; });
      setRows(grid.students);
      setNotes(m);
      setBaseline(m);
      setMoyenne(grid.moyenne);
      setSaved(false);
      setError(null);
    }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [ev.id]);

  if (!rows) return <Card><p style={{ color: "var(--ink-soft)", margin: 0 }}>Chargement des cotes…</p></Card>;

  const dirty = rows.some((s) => (notes[s.studentId] ?? null) !== (baseline[s.studentId] ?? null));
  const vals = rows.map((s) => notes[s.studentId]).filter((v) => v != null);
  const done = vals.length;
  const localMoy = vals.length ? round1((vals.reduce((a, b) => a + b, 0) / vals.length / ev.bareme) * 10) : null;

  function setNote(id, raw) {
    setNotes((n) => ({ ...n, [id]: raw === "" ? null : Math.min(ev.bareme, Math.max(0, Number(raw))) }));
    setSaved(false);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const grades = rows.map((s) => ({ studentId: s.studentId, note: notes[s.studentId] ?? null }));
      const res = await api(`/evaluations/${ev.id}/grades`, { method: "PUT", body: JSON.stringify({ grades }) });
      setBaseline({ ...notes });
      setMoyenne(res.moyenne);
      setSaved(true);
    } catch (e) {
      setError(e.message || "Échec de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card pad={false}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 18px", flexWrap: "wrap", gap: 10 }}>
        <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Encodage des cotes</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{done}/{rows.length} encodées</span>
          <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Moyenne&nbsp;: <b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{localMoy != null ? localMoy.toFixed(1) : (moyenne != null ? moyenne.toFixed(1) : "—")}/10</b></span>
        </div>
      </div>
      <div className="grade-scroll" style={{ maxHeight: 360, overflowY: "auto" }}>
        {rows.map((s) => (
          <div key={s.studentId} style={{ display: "grid", gridTemplateColumns: "1fr 130px", alignItems: "center",
            padding: "8px 18px", borderTop: "1px solid var(--border)" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar student={s} size={30} />
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{s.prenom} {s.nom}</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
              <input type="number" value={notes[s.studentId] ?? ""} min={0} max={ev.bareme} step={0.5} disabled={!canWrite}
                onChange={(e) => setNote(s.studentId, e.target.value)}
                placeholder="—"
                style={{ width: 62, textAlign: "center", border: "1px solid var(--border)", borderRadius: 9, padding: "7px 8px",
                  fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 14, color: "var(--ink)",
                  background: canWrite ? "var(--surface)" : "var(--surface-2)", outline: "none" }} />
              <span style={{ fontSize: 12.5, color: "var(--ink-soft)", width: 26, fontFamily: "var(--font-num)" }}>/{ev.bareme}</span>
            </span>
          </div>
        ))}
      </div>
      {canWrite ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 12, padding: "13px 18px", borderTop: "1px solid var(--border)" }}>
          {error && <span style={{ fontSize: 12.5, color: "oklch(0.55 0.16 25)", marginRight: "auto" }}>{error}</span>}
          {saved && !dirty && <span style={{ fontSize: 12.5, fontWeight: 700, color: "oklch(0.5 0.13 150)", display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="check" size={14} stroke={2.4} />Enregistré</span>}
          <Btn kind="primary" icon="check" size="sm" onClick={save}
            style={{ opacity: dirty && !saving ? 1 : 0.5, pointerEvents: dirty && !saving ? "auto" : "none" }}>
            {saving ? "Enregistrement…" : "Enregistrer les cotes"}
          </Btn>
        </div>
      ) : (
        <div style={{ padding: "12px 18px", borderTop: "1px solid var(--border)", fontSize: 12.5, color: "var(--ink-soft)" }}>
          Lecture seule — votre rôle ne permet pas l'encodage des cotes.
        </div>
      )}
    </Card>
  );
}
