// Programme.jsx — Module Programme : couverture du curriculum + matching IA.
import { useState } from "react";
import { AIChip, Btn, Card, Icon, SectionTitle, SubjectChip } from "../components.jsx";
import { PROGRAMME, subjById, subjColor } from "../data.js";

export function ScreenProgramme({ period }) {
  const [subId, setSubId] = useState("math");
  const sub = subjById(subId);
  const themes = PROGRAMME[subId] || [];
  const couverts = themes.filter((t) => t.evals > 0).length;
  const pct = Math.round((couverts / themes.length) * 100);
  const [matched, setMatched] = useState(false);

  return (
    <div className="screen">
      <SectionTitle sub={`Vérification que toute la matière a été évaluée · période ${period}`}>Programme & couverture</SectionTitle>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: "var(--gap)" }}>
        {Object.keys(PROGRAMME).map((id) => (
          <button key={id} onClick={() => setSubId(id)} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer" }}>
            <SubjectChip sub={subjById(id)} active={id === subId} />
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: "var(--gap)", alignItems: "start" }} className="dash-grid">
        <Card pad={false}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px", flexWrap: "wrap", gap: 10 }}>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Compétences du référentiel — {sub.nom}</h3>
            <Btn kind="ai" icon="sparkle" size="sm" onClick={() => setMatched(true)}>Rattacher les évals (IA)</Btn>
          </div>
          {themes.map((th, i) => {
            const ok = th.evals > 0;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 13, padding: "13px 18px", borderTop: "1px solid var(--border)" }}>
                <span style={{ width: 26, height: 26, borderRadius: 8, flex: "none", display: "grid", placeItems: "center",
                  background: ok ? "oklch(0.95 0.05 150)" : "oklch(0.96 0.04 60)", color: ok ? "oklch(0.5 0.13 150)" : "oklch(0.6 0.13 60)" }}>
                  <Icon name={ok ? "check" : "alert"} size={15} stroke={2.2} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{th.theme}</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{th.comp}</div>
                </div>
                {ok ? (
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-soft)", display: "flex", alignItems: "center", gap: 6 }}>
                    <Icon name="clipboard" size={13} />{th.evals} éval{th.evals > 1 ? "s" : ""}
                    {matched && <span style={{ color: "var(--ai-ink)", fontSize: 11 }}>• auto</span>}
                  </span>
                ) : (
                  <Btn kind="soft" size="sm" icon="plus">Planifier</Btn>
                )}
              </div>
            );
          })}
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          <Card style={{ textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 14 }}>Couverture — {sub.nom}</div>
            <Donut pct={pct} sub={sub} />
            <div style={{ fontSize: 13.5, color: "var(--ink-soft)", marginTop: 14 }}>{couverts}/{themes.length} compétences évaluées</div>
          </Card>

          {matched && (
            <Card style={{ borderColor: "var(--ai-border)", background: "var(--ai-bg)" }}>
              <AIChip>Rattachement IA</AIChip>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: "10px 0 0", lineHeight: 1.5 }}>
                Les évaluations existantes ont été associées aux compétences correspondantes. <b>Vérifiez les correspondances</b> avant de valider la couverture.
              </p>
            </Card>
          )}

          <Card>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 10 }}>À planifier</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {themes.filter((t) => t.evals === 0).map((t, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13.5, color: "var(--ink)" }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "oklch(0.6 0.13 60)", flex: "none" }} />{t.theme}
                </div>
              ))}
              {themes.every((t) => t.evals > 0) && <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>Tout est couvert 🎉</span>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Donut({ pct, sub }) {
  const r = 52, circ = 2 * Math.PI * r;
  const tone = pct >= 80 ? "oklch(0.55 0.13 150)" : pct >= 50 ? subjColor(sub.hue) : "oklch(0.62 0.15 40)";
  return (
    <div style={{ position: "relative", width: 140, height: 140, margin: "0 auto" }}>
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="14" />
        <circle cx="70" cy="70" r={r} fill="none" stroke={tone} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={`${circ * pct / 100} ${circ}`} transform="rotate(-90 70 70)" style={{ transition: "stroke-dasharray .6s" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
        <div style={{ font: "800 30px/1 var(--font-num)", color: "var(--ink)" }}>{pct}<span style={{ fontSize: 16, color: "var(--ink-soft)" }}>%</span></div>
      </div>
    </div>
  );
}
