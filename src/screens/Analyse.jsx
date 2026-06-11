// Analyse.jsx — Analyse : élèves en difficulté, lacunes, rapport direction.
import { AIChip, Avatar, Bar, Btn, Card, Cote, Icon, SectionTitle, StatCard, SubjectDot, coteTone } from "../components.jsx";
import { PROGRAMME, STUDENTS, SUBJECTS, fullName, round1, subjColor } from "../data.js";

export function ScreenAnalyse({ period, onOpenEleve }) {
  const moyClasse = round1(STUDENTS.reduce((a, s) => a + s.moy, 0) / STUDENTS.length);
  const enDiff = STUDENTS.filter((s) => s.moy < 6).sort((a, b) => a.moy - b.moy);
  const lacunesTot = Object.values(PROGRAMME).flat().filter((p) => p.evals === 0).length;

  // Distribution par tranche de moyenne
  const buckets = [["0-4", 0, 4], ["4-5", 4, 5], ["5-6", 5, 6], ["6-7", 6, 7], ["7-8", 7, 8], ["8-10", 8, 10]];
  const dist = buckets.map(([lab, lo, hi]) => ({ lab, n: STUDENTS.filter((s) => s.moy >= lo && s.moy < hi).length, lo }));
  const maxN = Math.max(...dist.map((d) => d.n));

  // Moyenne par matière (agrégat plausible)
  const parMatiere = SUBJECTS.map((sub) => {
    let seed = sub.hue; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    return { sub, moy: round1(5.5 + rnd() * 2.6) };
  });

  return (
    <div className="screen">
      <SectionTitle sub={`Période ${period} · classe 3e B`} action={<Btn kind="ai" icon="doc">Générer le rapport direction</Btn>}>Analyse de la classe</SectionTitle>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: "var(--gap)", marginBottom: "var(--gap)" }}>
        <StatCard label="Moyenne de classe" value={moyClasse.toFixed(1)} unit="/10" icon="chart" />
        <StatCard label="Élèves en difficulté" value={enDiff.length} tone="oklch(0.55 0.16 25)" icon="alert" foot={<span style={{ color: "oklch(0.55 0.16 25)", fontWeight: 600 }}>Seuil &lt; 6,0</span>} />
        <StatCard label="Lacunes d'évaluation" value={lacunesTot} tone="oklch(0.55 0.13 60)" icon="book" foot={<span style={{ color: "var(--ink-soft)" }}>thèmes non évalués</span>} />
        <StatCard label="Écart-type" value="1.4" icon="filter" foot={<span style={{ color: "var(--ink-soft)" }}>dispersion modérée</span>} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 360px", gap: "var(--gap)", alignItems: "start" }} className="dash-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          {/* Distribution */}
          <Card>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: "0 0 18px", color: "var(--ink)" }}>Distribution des moyennes</h3>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 14, height: 150, padding: "0 4px" }}>
              {dist.map((d) => (
                <div key={d.lab} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, height: "100%", justifyContent: "flex-end" }}>
                  <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "var(--font-num)", color: "var(--ink)" }}>{d.n}</span>
                  <div style={{ width: "100%", maxWidth: 46, height: `${(d.n / maxN) * 110}px`, borderRadius: "7px 7px 3px 3px",
                    background: d.lo < 6 ? "oklch(0.65 0.15 30)" : "var(--primary)", transition: "height .5s" }} />
                  <span style={{ fontSize: 11.5, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{d.lab}</span>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 16, marginTop: 14, fontSize: 12, color: "var(--ink-soft)" }}>
              <Legend c="oklch(0.65 0.15 30)" t="Sous le seuil" /><Legend c="var(--primary)" t="Au-dessus du seuil" />
            </div>
          </Card>

          {/* Élèves en difficulté */}
          <Card pad={false}>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)", padding: "16px 18px 12px" }}>Élèves en difficulté</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 86px 1fr 40px", padding: "0 18px 8px", fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
              <span>Élève</span><span style={{ textAlign: "center" }}>Moyenne</span><span>Motif</span><span />
            </div>
            {enDiff.map((s) => (
              <button key={s.id} onClick={() => onOpenEleve(s)} className="rowbtn" style={{ display: "grid", gridTemplateColumns: "1fr 86px 1fr 40px",
                alignItems: "center", width: "100%", border: "none", borderTop: "1px solid var(--border)", background: "transparent",
                cursor: "pointer", padding: "10px 18px", textAlign: "left", fontFamily: "var(--font-ui)" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar student={s} size={32} /><span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{fullName(s)}</span></span>
                <span style={{ textAlign: "center" }}><Cote v={s.moy} size={13} /></span>
                <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{s.tend < -0.4 ? "Baisse marquée" : s.amenagements.length ? "Aménagements + cotes" : "Participation faible"}</span>
                <span style={{ display: "flex", justifyContent: "flex-end", color: "var(--ink-soft)" }}><Icon name="chevR" size={16} /></span>
              </button>
            ))}
          </Card>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          {/* Moyenne par matière */}
          <Card>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: "0 0 14px", color: "var(--ink)" }}>Moyenne par matière</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              {parMatiere.map((m) => (
                <div key={m.sub.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5, fontSize: 13 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 7, color: "var(--ink)" }}><SubjectDot sub={m.sub} />{m.sub.nom}</span>
                    <span style={{ fontFamily: "var(--font-num)", fontWeight: 700, color: coteTone(m.moy).c }}>{m.moy.toFixed(1)}</span>
                  </div>
                  <Bar pct={m.moy * 10} tone={subjColor(m.sub.hue)} h={7} />
                </div>
              ))}
            </div>
          </Card>

          {/* Lacunes */}
          <Card style={{ borderColor: "var(--ai-border)", background: "var(--ai-bg)" }}>
            <AIChip>Synthèse IA</AIChip>
            <h3 style={{ font: "700 15px/1.2 var(--font-display)", margin: "11px 0 4px", color: "var(--ink)" }}>Points d'attention détectés</h3>
            <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 9 }}>
              <PtItem t="5 thèmes du programme non encore évalués (Maths, Sciences, Français)." />
              <PtItem t="Baisse de moyenne marquée pour 3 élèves depuis P1." />
              <PtItem t="Participation orale faible concentrée sur 4 élèves." />
            </ul>
            <p style={{ fontSize: 11.5, color: "var(--ink-soft)", margin: "12px 0 0" }}>Suggestions à valider par l'équipe pédagogique.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
function Legend({ c, t }) { return <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: c }} />{t}</span>; }
function PtItem({ t }) {
  return <li style={{ display: "flex", gap: 9, fontSize: 13, color: "var(--ink)", alignItems: "flex-start" }}>
    <span style={{ color: "var(--ai-ink)", marginTop: 2 }}><Icon name="sparkle" size={13} stroke={2} /></span>{t}</li>;
}
