// Analyse.jsx — Analyse : élèves en difficulté, lacunes, rapport direction.
import { useEffect, useState } from "react";
import { AIChip, Avatar, Bar, Btn, Card, Cote, Icon, SectionTitle, StatCard, SubjectDot, coteTone } from "../components.jsx";
import { subjColor } from "../data.js";
import { api } from "../api.js";

export function ScreenAnalyse({ period, klassId, onOpenEleve }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!klassId) return;
    setLoading(true);
    setData(null);
    api(`/classes/${klassId}/analyse?period=${period}`)
      .then((d) => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [klassId, period]);

  if (loading) return <div className="screen"><p style={{ padding: "var(--gap)", color: "var(--ink-soft)" }}>Chargement…</p></div>;

  const moyClasse = data?.moyClasse ?? 0;
  const enDiff = data?.enDiff ?? [];
  const lacunesCount = data?.lacunesCount ?? 0;
  const ecartType = data?.ecartType ?? 0;
  const seuil = data?.seuil ?? 6;
  const distribution = data?.distribution ?? [];
  const parMatiere = data?.parMatiere ?? [];

  const maxN = distribution.length ? Math.max(...distribution.map((d) => d.n), 1) : 1;

  // Bucket labels considered below the seuil
  const BELOW_SEUIL_LABELS = new Set(["0-4", "4-5", "5-6"]);

  return (
    <div className="screen">
      <SectionTitle sub={`Période ${period} · classe 3e B`} action={<Btn kind="ai" icon="doc">Générer le rapport direction</Btn>}>Analyse de la classe</SectionTitle>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: "var(--gap)", marginBottom: "var(--gap)" }}>
        <StatCard label="Moyenne de classe" value={moyClasse.toFixed(1)} unit="/10" icon="chart" />
        <StatCard label="Élèves en difficulté" value={enDiff.length} tone="oklch(0.55 0.16 25)" icon="alert" foot={<span style={{ color: "oklch(0.55 0.16 25)", fontWeight: 600 }}>Seuil &lt; {seuil},0</span>} />
        <StatCard label="Lacunes d'évaluation" value={lacunesCount} tone="oklch(0.55 0.13 60)" icon="book" foot={<span style={{ color: "var(--ink-soft)" }}>thèmes non évalués</span>} />
        <StatCard label="Écart-type" value={ecartType.toFixed(1)} icon="filter" foot={<span style={{ color: "var(--ink-soft)" }}>dispersion modérée</span>} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 360px", gap: "var(--gap)", alignItems: "start" }} className="dash-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          {/* Distribution */}
          <Card>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: "0 0 18px", color: "var(--ink)" }}>Distribution des moyennes</h3>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 14, height: 150, padding: "0 4px" }}>
              {distribution.map((d) => (
                <div key={d.lab} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, height: "100%", justifyContent: "flex-end" }}>
                  <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "var(--font-num)", color: "var(--ink)" }}>{d.n}</span>
                  <div style={{ width: "100%", maxWidth: 46, height: `${(d.n / maxN) * 110}px`, borderRadius: "7px 7px 3px 3px",
                    background: BELOW_SEUIL_LABELS.has(d.lab) ? "oklch(0.65 0.15 30)" : "var(--primary)", transition: "height .5s" }} />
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
            {enDiff.length === 0 && (
              <p style={{ padding: "14px 18px", fontSize: 13.5, color: "var(--ink-soft)", margin: 0 }}>Aucun élève en difficulté.</p>
            )}
            {enDiff.map((s) => (
              <button key={s.id} onClick={() => onOpenEleve({ id: s.id, prenom: s.prenom, nom: s.nom })} className="rowbtn" style={{ display: "grid", gridTemplateColumns: "1fr 86px 1fr 40px",
                alignItems: "center", width: "100%", border: "none", borderTop: "1px solid var(--border)", background: "transparent",
                cursor: "pointer", padding: "10px 18px", textAlign: "left", fontFamily: "var(--font-ui)" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar student={s} size={32} /><span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{s.prenom} {s.nom}</span></span>
                <span style={{ textAlign: "center" }}><Cote v={s.moy} size={13} /></span>
                <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{s.motif}</span>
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
                <div key={m.subject.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5, fontSize: 13 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 7, color: "var(--ink)" }}><SubjectDot sub={m.subject} />{m.subject.nom}</span>
                    <span style={{ fontFamily: "var(--font-num)", fontWeight: 700, color: m.moy != null ? coteTone(m.moy).c : "var(--ink-soft)" }}>{m.moy?.toFixed(1) ?? "—"}</span>
                  </div>
                  <Bar pct={(m.moy ?? 0) * 10} tone={subjColor(m.subject.hue)} h={7} />
                </div>
              ))}
            </div>
          </Card>

          {/* Synthèse IA — contenu statique/simulé */}
          <Card style={{ borderColor: "var(--ai-border)", background: "var(--ai-bg)" }}>
            <AIChip>Synthèse IA</AIChip>
            <h3 style={{ font: "700 15px/1.2 var(--font-display)", margin: "11px 0 4px", color: "var(--ink)" }}>Points d'attention détectés</h3>
            <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 9 }}>
              <PtItem t="Thèmes du programme non encore évalués dans certaines matières." />
              <PtItem t="Baisse de moyenne marquée pour plusieurs élèves depuis la période précédente." />
              <PtItem t="Participation orale faible concentrée sur quelques élèves." />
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
