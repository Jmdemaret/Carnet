// Evaluations.jsx — Saisie & gestion des évaluations.
import { useEffect, useState } from "react";
import { AIChip, Avatar, Btn, Card, Icon, SubjectChip, SubjectDot, TypeBadge } from "../components.jsx";
import { EVAL_LIST, STUDENTS, fullName, round1, subjById, subjColor, subjSoft } from "../data.js";

export function ScreenEvaluations({ period }) {
  const [subId, setSubId] = useState("math");
  const sub = subjById(subId);
  const list = EVAL_LIST[subId] || [];
  const [selId, setSelId] = useState(list[0] ? list[0].id : null);
  useEffect(() => { const l = EVAL_LIST[subId] || []; setSelId(l[0] ? l[0].id : null); }, [subId]);
  const sel = list.find((e) => e.id === selId);

  return (
    <div className="screen">
      {/* Sélecteur de matière */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: "var(--gap)", alignItems: "center" }}>
        {["math", "fr", "sci"].map((id) => {
          const s = subjById(id);
          return <button key={id} onClick={() => setSubId(id)} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer" }}>
            <SubjectChip sub={s} active={id === subId} />
          </button>;
        })}
        <span style={{ fontSize: 12.5, color: "var(--ink-soft)", marginLeft: 4 }}>· Période {period}</span>
        <div style={{ flex: 1 }} />
        <Btn kind="primary" icon="plus" size="sm">Nouvelle évaluation</Btn>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "330px minmax(0,1fr)", gap: "var(--gap)", alignItems: "start" }} className="eval-grid">
        {/* Liste évaluations */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {list.map((e) => {
            const active = e.id === selId;
            return (
              <button key={e.id} onClick={() => setSelId(e.id)} className="rowbtn" style={{ textAlign: "left", width: "100%",
                cursor: "pointer", background: "var(--surface)", borderRadius: "var(--radius)", padding: "13px 15px",
                border: active ? `1.5px solid ${subjColor(sub.hue)}` : "1px solid var(--border)",
                boxShadow: active ? `0 2px 10px ${subjSoft(sub.hue)}` : "none", fontFamily: "var(--font-ui)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 7 }}>
                  <TypeBadge type={e.type} />
                  {e.encode
                    ? <span style={{ fontSize: 11, fontWeight: 700, color: "oklch(0.5 0.12 150)", display: "inline-flex", alignItems: "center", gap: 3 }}><Icon name="check" size={12} stroke={2.5} />Encodée</span>
                    : <span style={{ fontSize: 11, fontWeight: 700, color: "oklch(0.6 0.13 60)" }}>À encoder</span>}
                </div>
                <div style={{ fontWeight: 700, fontSize: 14.5, color: "var(--ink)", marginBottom: 5 }}>{e.titre}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12, color: "var(--ink-soft)" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Icon name="clock" size={12} />{e.date}</span>
                  <span>/{e.bareme}</span>
                  <span>pond. {e.pond}%</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Détail évaluation sélectionnée */}
        {sel ? <EvalDetail key={sel.id} sub={sub} ev={sel} /> : <Card><p style={{ color: "var(--ink-soft)", margin: 0 }}>Aucune évaluation.</p></Card>}
      </div>
    </div>
  );
}

function EvalDetail({ sub, ev }) {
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
            <Meta label="Pondération" value={`${ev.pond}%`} />
          </div>
        </div>
      </Card>

      <ThemesIA sub={sub} ev={ev} />
      <GradeGrid ev={ev} />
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

/* ---------- Extraction IA des thèmes (scan du sujet) ---------- */
function ThemesIA({ sub, ev }) {
  const [themes, setThemes] = useState(ev.themes.map((t) => ({ t, source: "manuel" })));
  const [state, setState] = useState("idle"); // idle | loading | proposed
  const proposed = sub.id === "math"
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

/* ---------- Grille d'encodage des cotes ---------- */
function GradeGrid({ ev }) {
  const seedNote = (s, i) => ev.encode ? round1(Math.max(0, Math.min(ev.bareme, s.moy / 10 * ev.bareme + ((i * 37) % 7 - 3) * 0.4))) : null;
  const [notes, setNotes] = useState(() => {
    const o = {}; STUDENTS.forEach((s, i) => { o[s.id] = seedNote(s, i); }); return o;
  });
  const vals = Object.values(notes).filter((v) => v != null);
  const moy = vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length / ev.bareme * 10) : null;
  const done = vals.length;

  return (
    <Card pad={false}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 18px", flexWrap: "wrap", gap: 10 }}>
        <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Encodage des cotes</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{done}/{STUDENTS.length} encodées</span>
          <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Moyenne&nbsp;: <b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{moy != null ? moy.toFixed(1) : "—"}/10</b></span>
        </div>
      </div>
      <div className="grade-scroll" style={{ maxHeight: 360, overflowY: "auto" }}>
        {STUDENTS.map((s) => (
          <div key={s.id} style={{ display: "grid", gridTemplateColumns: "1fr 130px", alignItems: "center",
            padding: "8px 18px", borderTop: "1px solid var(--border)" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar student={s} size={30} />
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{fullName(s)}</span>
              {s.amenagements.includes("dyslex") && <span title="Tiers-temps" style={{ fontSize: 10.5, fontWeight: 700, color: "oklch(0.5 0.1 300)", background: "oklch(0.95 0.035 300)", padding: "1px 6px", borderRadius: 5 }}>+⅓</span>}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
              <input type="number" value={notes[s.id] ?? ""} min={0} max={ev.bareme} step={0.5}
                onChange={(e) => setNotes((n) => ({ ...n, [s.id]: e.target.value === "" ? null : Math.min(ev.bareme, Math.max(0, +e.target.value)) }))}
                placeholder="—"
                style={{ width: 62, textAlign: "center", border: "1px solid var(--border)", borderRadius: 9, padding: "7px 8px",
                  fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 14, color: "var(--ink)", background: "var(--surface)", outline: "none" }} />
              <span style={{ fontSize: 12.5, color: "var(--ink-soft)", width: 26, fontFamily: "var(--font-num)" }}>/{ev.bareme}</span>
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
