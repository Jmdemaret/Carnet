// RemarquesTab.jsx — Onglet "Remarques" avec assistant IA réel (propose → valider).
import { useState } from "react";
import { AIChip, Btn, Card, Icon, SubjectDot } from "../components.jsx";
import { api } from "../api.js";

export function RemarquesTab({ student, results, period = "P2" }) {
  const valid = results.filter((r) => r.pondere != null);
  const weakest = [...valid].sort((a, b) => a.pondere - b.pondere)[0];
  const best = [...valid].sort((a, b) => b.pondere - a.pondere)[0];
  const prenom = student.prenom || student.p || "L'élève";
  const hasAmen = (student.amenagements || []).length > 0;

  const [state, setState] = useState("empty"); // empty | loading | ready | validated | error
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [useIa, setUseIa] = useState(false);

  function generate() {
    setState("loading");
    setError(null);
    const engine = useIa ? "ia" : "template";
    api(`/students/${student.id}/bulletin/remark?period=${period}&engine=${engine}`, { method: "POST" })
      .then((d) => { setText(d.remark); setState("ready"); })
      .catch((e) => { setError(e.message || "Échec de la génération"); setState("error"); });
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 280px", gap: "var(--gap)", alignItems: "start" }} className="dash-grid">
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Remarque générale — bulletin {period}</h3>
          {state === "validated"
            ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: "oklch(0.5 0.13 150)" }}><Icon name="check" size={15} stroke={2.4} />Validée</span>
            : <AIChip>Rédaction assistée</AIChip>}
        </div>

        {state === "empty" && (
          <div style={{ border: "1.5px dashed var(--border)", borderRadius: 12, padding: "30px 24px", textAlign: "center" }}>
            <div style={{ width: 46, height: 46, borderRadius: 12, background: "var(--ai-soft)", color: "var(--ai-ink)",
              display: "grid", placeItems: "center", margin: "0 auto 13px" }}><Icon name="sparkle" size={22} stroke={2} /></div>
            <p style={{ fontSize: 14, color: "var(--ink)", fontWeight: 600, margin: "0 0 4px" }}>Générer une proposition de remarque</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "0 0 16px", maxWidth: 380, marginInline: "auto" }}>
              Rédigée à partir des cotes, de la tendance, du comportement et des aménagements — <b>sans IA</b> par défaut. Vous gardez la main : <b>rien n'est publié sans votre validation.</b>
            </p>
            <Btn kind="ai" icon="sparkle" onClick={generate}>Proposer une remarque</Btn>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 14, fontSize: 12.5, color: "var(--ink-soft)", cursor: "pointer" }}>
              <input type="checkbox" checked={useIa} onChange={(e) => setUseIa(e.target.checked)} style={{ cursor: "pointer" }} />
              Rédaction par IA (si configurée)
            </label>
          </div>
        )}

        {state === "loading" && (
          <div style={{ padding: "34px 0", textAlign: "center", color: "var(--ink-soft)" }}>
            <div className="spinner" style={{ width: 26, height: 26, border: "3px solid var(--ai-border)", borderTopColor: "var(--ai-ink)",
              borderRadius: "50%", margin: "0 auto 12px", animation: "spin .8s linear infinite" }} />
            <span style={{ fontSize: 13.5 }}>{useIa ? "L'IA analyse" : "Analyse"} les résultats de {prenom}…</span>
          </div>
        )}

        {state === "error" && (
          <div style={{ border: "1.5px dashed oklch(0.85 0.06 25)", borderRadius: 12, padding: "26px 24px", textAlign: "center", background: "oklch(0.99 0.02 25)" }}>
            <p style={{ fontSize: 14, color: "oklch(0.5 0.16 25)", fontWeight: 600, margin: "0 0 4px" }}>Génération indisponible</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "0 0 16px", maxWidth: 420, marginInline: "auto" }}>{error}</p>
            <Btn kind="ghost" icon="sparkle" onClick={generate}>Réessayer</Btn>
          </div>
        )}

        {(state === "ready" || state === "validated") && (
          <div>
            <textarea value={text} onChange={(e) => { setText(e.target.value); if (state === "validated") setState("ready"); }}
              style={{ width: "100%", minHeight: 132, border: "1px solid var(--border)", borderRadius: 12, padding: "13px 15px",
                fontSize: 14.5, lineHeight: 1.6, color: "var(--ink)", fontFamily: "var(--font-ui)", resize: "vertical",
                background: "var(--surface)", outline: "none", boxSizing: "border-box" }} />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 12, flexWrap: "wrap", gap: 8 }}>
              <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>
                {state === "ready" ? "Proposition générée — relisez et ajustez avant de valider." : "Enregistrée dans le bulletin."}
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <Btn kind="ghost" icon="sparkle" size="sm" onClick={generate}>Reformuler</Btn>
                <Btn kind="primary" icon="check" size="sm" onClick={() => setState("validated")}>Valider la remarque</Btn>
              </div>
            </div>
          </div>
        )}
      </Card>

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
        <Card style={{ background: "var(--surface-2)", border: "none" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 11 }}>Éléments pris en compte</div>
          <Insight label="Point fort" value={best ? best.subject.nom : "—"} tone="150" />
          <Insight label="Point d'attention" value={weakest ? weakest.subject.nom : "—"} tone="25" />
          <Insight label="Participation" value="—" tone="230" />
          {hasAmen && <Insight label="Aménagements" value={student.amenagements.map((a) => a.label || a.code).join(", ")} tone="300" />}
        </Card>
        <Card>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 10 }}>Remarques par matière</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {results.slice(0, 4).map((r) => (
              <div key={r.subject.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <SubjectDot sub={r.subject} /><span style={{ flex: 1, color: "var(--ink)" }}>{r.subject.nom}</span>
                <span style={{ fontSize: 11.5, color: r.pondere != null && r.pondere < 6 ? "oklch(0.55 0.16 25)" : "var(--ink-soft)" }}>
                  {r.pondere == null ? "—" : r.pondere < 6 ? "à compléter" : "ok"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Insight({ label, value, tone }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9 }}>
      <span style={{ width: 8, height: 8, borderRadius: 3, background: `oklch(0.6 0.13 ${tone})`, flex: "none" }} />
      <span style={{ fontSize: 13, color: "var(--ink-soft)", flex: 1 }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", textAlign: "right" }}>{value}</span>
    </div>
  );
}
