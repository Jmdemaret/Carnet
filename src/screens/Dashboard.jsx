// Dashboard.jsx — Tableau de bord classe.
import { useEffect, useState } from "react";
import { AIChip, Avatar, Bar, Card, Cote, Icon, SegTabs, StatCard, Tend } from "../components.jsx";
import { api } from "../api.js";
import { progNiveau } from "./Evaluations.jsx";

function round1(x) { return Math.round(x * 10) / 10; }

export function ScreenDashboard({ period, klassId, klass, onOpenEleve }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState("alpha");
  const [prog, setProg] = useState(null);       // couverture du programme du niveau
  const [encodes, setEncodes] = useState(null);  // évaluations encodées de la période

  useEffect(() => {
    if (!klassId) return;
    setLoading(true);
    api(`/classes/${klassId}/students?period=${period}`)
      .then((rows) => setStudents(rows))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  }, [klassId, period]);

  // Valeurs réelles : couverture du programme (du niveau de la classe) + évaluations encodées.
  useEffect(() => {
    if (!klassId) { setProg(null); setEncodes(null); return; }
    const subId = klass?.subjects?.[0]?.id;
    const pn = progNiveau(klass?.niveau);
    if (subId) {
      api(`/classes/${klassId}/coverage?subjectId=${subId}`)
        .then((d) => {
          const comps = d.competencies || [];
          const rel = pn && comps.some((c) => c.niveau === pn) ? comps.filter((c) => c.niveau === pn) : comps;
          const covered = rel.filter((c) => c.evalCount > 0).length;
          setProg({ pct: rel.length ? Math.round((covered / rel.length) * 100) : 0, covered, total: rel.length });
        })
        .catch(() => setProg(null));
    } else setProg(null);
    api(`/classes/${klassId}/evaluations?period=${period}`)
      .then((evs) => setEncodes({ done: evs.filter((e) => e.encoded).length, total: evs.length }))
      .catch(() => setEncodes(null));
  }, [klassId, period, klass]);

  const moyClasse = students.length ? round1(students.reduce((a, s) => a + s.moy, 0) / students.length) : 0;
  const enDiff = students.filter((s) => s.moy < 6).length;

  const sorted = [...students].sort((a, b) =>
    sort === "alpha" ? a.nom.localeCompare(b.nom) :
    sort === "moy" ? a.moy - b.moy : b.comp - a.comp);

  const aRisque = students.filter((s) => s.risk || s.moy < 6).sort((a, b) => a.moy - b.moy);

  if (loading) return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;

  return (
    <div className="screen">
      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--gap)", marginBottom: "var(--gap)" }}>
        <StatCard label="Moyenne de classe" value={moyClasse.toFixed(1)} unit="/10" icon="chart"
          foot={<span style={{ color: "var(--ink-soft)" }}>Période {period} · {students.length} élèves</span>} />
        <StatCard label="Élèves en difficulté" value={enDiff} tone="oklch(0.55 0.16 25)" icon="alert"
          foot={<span style={{ color: "oklch(0.55 0.16 25)", fontWeight: 600 }}>Seuil &lt; 6,0/10</span>} />
        <StatCard label="Évaluations encodées" value={encodes ? String(encodes.done) : "—"} unit={encodes ? `/ ${encodes.total}` : ""} tone="oklch(0.5 0.13 230)" icon="clipboard"
          foot={<Bar pct={encodes && encodes.total ? Math.round((encodes.done / encodes.total) * 100) : 0} tone="oklch(0.55 0.12 230)" h={6} />} />
        <StatCard label={`Couverture programme${prog && klass?.niveau ? ` (${progNiveau(klass.niveau)})` : ""}`} value={prog ? String(prog.pct) : "—"} unit={prog ? "%" : ""} tone="oklch(0.5 0.13 150)" icon="book"
          foot={<Bar pct={prog ? prog.pct : 0} tone="oklch(0.55 0.12 150)" h={6} />} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: "var(--gap)", alignItems: "start" }} className="dash-grid">
        {/* Liste élèves */}
        <Card pad={false}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px 14px" }}>
            <h2 style={{ font: "700 var(--h2)/1 var(--font-display)", margin: 0, color: "var(--ink)", letterSpacing: "-0.01em" }}>Élèves de la classe</h2>
            <SegTabs size="sm" value={sort} onChange={setSort}
              tabs={[{ v: "alpha", label: "A→Z" }, { v: "moy", label: "Moyenne" }, { v: "comp", label: "Comport." }]} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 96px 90px 96px 40px", gap: 0, padding: "0 18px 6px",
            fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
            <span>Élève</span><span style={{ textAlign: "center" }}>Moyenne</span>
            <span style={{ textAlign: "center" }}>Tendance</span><span style={{ textAlign: "center" }}>Comport.</span><span />
          </div>
          <div>
            {sorted.map((s) => (
              <button key={s.id} onClick={() => onOpenEleve(s)} className="rowbtn" style={{ display: "grid",
                gridTemplateColumns: "1fr 96px 90px 96px 40px", alignItems: "center", gap: 0, width: "100%",
                border: "none", borderTop: "1px solid var(--border)", background: "transparent", cursor: "pointer",
                padding: "10px 18px", textAlign: "left", fontFamily: "var(--font-ui)" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                  <Avatar student={s} size={34} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <span style={{ fontWeight: 600, color: "var(--ink)", fontSize: 14 }}>{s.prenom} {s.nom}</span>
                      {s.amenagements.length > 0 && <Icon name="lock" size={12} stroke={2} style={{ color: "oklch(0.6 0.09 300)" }} />}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>{s.style}</span>
                  </span>
                </span>
                <span style={{ textAlign: "center" }}><Cote v={s.moy} size={14} /></span>
                <span style={{ textAlign: "center" }}><Tend v={s.tend} /></span>
                <span style={{ display: "flex", justifyContent: "center" }}>
                  <CompDots v={s.comp} />
                </span>
                <span style={{ display: "flex", justifyContent: "flex-end", color: "var(--ink-soft)" }}><Icon name="chevR" size={16} /></span>
              </button>
            ))}
          </div>
        </Card>

        {/* Colonne droite */}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          {/* Alertes IA */}
          <Card style={{ borderColor: "var(--ai-border)", background: "var(--ai-bg)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <AIChip>Détection IA</AIChip>
            </div>
            <h3 style={{ font: "700 15px/1.2 var(--font-display)", margin: "0 0 3px", color: "var(--ink)" }}>Élèves à suivre cette période</h3>
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 13px" }}>
              Signalés sur base des cotes, de la tendance et de la participation. <b>À valider par vos soins.</b>
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {aRisque.slice(0, 4).map((s) => (
                <button key={s.id} onClick={() => onOpenEleve(s)} className="rowbtn" style={{ display: "flex", alignItems: "center",
                  gap: 10, width: "100%", border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 10,
                  padding: "9px 11px", cursor: "pointer", textAlign: "left", fontFamily: "var(--font-ui)" }}>
                  <Avatar student={s} size={32} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, fontSize: 13.5, color: "var(--ink)", display: "block" }}>{s.prenom} {s.nom}</span>
                    <span style={{ fontSize: 11.5, color: "oklch(0.55 0.16 25)" }}>
                      {s.tend < -0.4 ? "Baisse marquée" : "Sous le seuil"} · {s.amenagements.length ? "aménagements" : "participation faible"}
                    </span>
                  </span>
                  <Cote v={s.moy} size={13} />
                </button>
              ))}
            </div>
          </Card>

          {/* À faire */}
          <Card>
            <h3 style={{ font: "700 15px/1.2 var(--font-display)", margin: "0 0 12px", color: "var(--ink)" }}>À faire</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              <Todo icon="clipboard" tone="230" label="Encoder Pythagore (3e B)" meta="Échéance 20/02 · 0/18 cotes" />
              <Todo icon="doc" tone="285" label="Finaliser 5 bulletins P2" meta="Remarques manquantes" />
              <Todo icon="book" tone="150" label="Compléter le programme — Maths" meta="2 thèmes non évalués" />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function CompDots({ v }) {
  const n = Math.round(v);
  return (
    <span style={{ display: "inline-flex", gap: 3 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} style={{ width: 7, height: 14, borderRadius: 3,
          background: i <= n ? (v >= 4 ? "oklch(0.6 0.13 150)" : v >= 3 ? "oklch(0.7 0.13 80)" : "oklch(0.62 0.16 25)") : "var(--surface-2)" }} />
      ))}
    </span>
  );
}

function Todo({ icon, tone, label, meta }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
      <div style={{ width: 34, height: 34, borderRadius: 9, flex: "none", display: "grid", placeItems: "center",
        background: `oklch(0.95 0.04 ${tone})`, color: `oklch(0.5 0.12 ${tone})` }}>
        <Icon name={icon} size={16} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{label}</div>
        <div style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>{meta}</div>
      </div>
    </div>
  );
}
