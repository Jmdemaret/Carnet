// Eleve.jsx — Fiche élève : lit l'API.
import { useEffect, useState } from "react";
import { AmenagementBadge, Avatar, Btn, Card, Cote, Icon, SegTabs, SubjectDot, Tend, TypeBadge } from "../components.jsx";
import { api } from "../api.js";
import { RemarquesTab } from "./RemarquesTab.jsx";

export function ScreenEleve({ studentId, period }) {
  const [tab, setTab] = useState("resultats");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    api(`/students/${studentId}?period=${period}`)
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [studentId, period]);

  const tabs = [
    { v: "resultats", label: "Résultats" },
    { v: "comportement", label: "Comportement" },
    { v: "amenagements", label: "Aménagements" },
    { v: "remarques", label: "Remarques" },
  ];

  if (loading || !data) return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;
  const student = data;

  return (
    <div className="screen" style={{ maxWidth: 1080 }}>
      <Card style={{ marginBottom: "var(--gap)", padding: "20px 22px" }}>
        <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
          <Avatar student={student} size={68} />
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ font: "700 26px/1 var(--font-display)", margin: 0, color: "var(--ink)", letterSpacing: "-0.02em" }}>{student.prenom} {student.nom}</h1>
              <span style={{ fontSize: 13, color: "var(--ink-soft)", fontWeight: 600 }}>{student.klass} · n° {student.id}</span>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 11, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600,
                color: "var(--ink-soft)", background: "var(--surface-2)", padding: "4px 11px", borderRadius: 999 }}>
                Style&nbsp;: <b style={{ color: "var(--ink)" }}>{student.style}</b>
              </span>
              {student.amenagements.map((a) => <AmenagementBadge key={a.code} code={a.code} />)}
              {student.amenagements.length === 0 && <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Aucun aménagement déclaré</span>}
            </div>
          </div>
          <div style={{ textAlign: "center", paddingLeft: 18, borderLeft: "1px solid var(--border)" }}>
            <div style={{ fontSize: 11.5, color: "var(--ink-soft)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Moyenne {period}</div>
            <Cote v={student.moy} size={22} />
            <div style={{ marginTop: 7 }}><Tend v={student.tend} /> <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>vs préc.</span></div>
          </div>
        </div>
      </Card>

      <div style={{ marginBottom: "var(--gap)" }}><SegTabs tabs={tabs} value={tab} onChange={setTab} /></div>

      {tab === "resultats" && <ResultatsTab results={student.results} />}
      {tab === "comportement" && <ComportementTab comportement={student.comportement} />}
      {tab === "amenagements" && <AmenagementsTab amenagements={student.amenagements} />}
      {tab === "remarques" && <RemarquesTab student={student} results={student.results} period={period} />}
    </div>
  );
}

function ResultatsTab({ results }) {
  const [open, setOpen] = useState(null);
  return (
    <Card pad={false}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 110px 110px 92px 90px 40px", padding: "13px 18px",
        fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
        <span>Matière</span>
        <span style={{ textAlign: "center" }}>Formatif</span>
        <span style={{ textAlign: "center" }}>Certificatif</span>
        <span style={{ textAlign: "center" }}>Pondérée</span>
        <span style={{ textAlign: "center" }}>Tend.</span><span />
      </div>
      {results.map((r) => {
        const isOpen = open === r.subject.id;
        return (
          <div key={r.subject.id} style={{ borderTop: "1px solid var(--border)" }}>
            <button onClick={() => setOpen(isOpen ? null : r.subject.id)} className="rowbtn" style={{ display: "grid",
              gridTemplateColumns: "1fr 110px 110px 92px 90px 40px", alignItems: "center", width: "100%", border: "none",
              background: "transparent", cursor: "pointer", padding: "12px 18px", textAlign: "left", fontFamily: "var(--font-ui)" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <SubjectDot sub={r.subject} size={12} />
                <span style={{ fontWeight: 600, color: "var(--ink)", fontSize: 14 }}>{r.subject.nom}</span>
                <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>pond. {r.subject.pondForm}/{r.subject.pondCert}</span>
              </span>
              <span style={{ textAlign: "center" }}><Cote v={r.form} size={13.5} /></span>
              <span style={{ textAlign: "center" }}><Cote v={r.cert} size={13.5} /></span>
              <span style={{ textAlign: "center" }}><Cote v={r.pondere} size={13.5} /></span>
              <span style={{ textAlign: "center", color: "var(--ink-soft)", fontSize: 12 }}>—</span>
              <span style={{ display: "flex", justifyContent: "flex-end", color: "var(--ink-soft)" }}>
                <Icon name={isOpen ? "chevD" : "chevR"} size={16} />
              </span>
            </button>
            {isOpen && (
              <div style={{ padding: "4px 18px 16px 41px", background: "var(--surface-2)" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 12 }}>
                  {r.evals.map((e, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--surface)",
                      borderRadius: 9, padding: "9px 13px", border: "1px solid var(--border)" }}>
                      <span style={{ fontSize: 12.5, color: "var(--ink-soft)", fontFamily: "var(--font-num)", width: 42 }}>{e.date}</span>
                      <TypeBadge type={e.type} />
                      <span style={{ fontWeight: 600, fontSize: 13.5, color: "var(--ink)", flex: 1 }}>{e.titre}</span>
                      <Cote v={e.note} sur={e.bareme} size={13} />
                    </div>
                  ))}
                  {r.evals.length === 0 && <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>Aucune évaluation encodée.</span>}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function ComportementTab({ comportement }) {
  const tone = { pos: { c: "oklch(0.5 0.13 150)", bg: "oklch(0.95 0.05 150)", t: "Positif" },
    neg: { c: "oklch(0.55 0.16 25)", bg: "oklch(0.95 0.05 25)", t: "À corriger" },
    neutre: { c: "oklch(0.5 0.04 255)", bg: "var(--surface-2)", t: "Info" } };
  const entries = comportement || [];
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Journal de classe — comportement & participation</h3>
        <Btn kind="soft" icon="plus" size="sm">Ajouter une note</Btn>
      </div>
      {entries.length === 0 ? (
        <p style={{ color: "var(--ink-soft)", fontSize: 14, margin: 0 }}>Aucune note de comportement sur la période.</p>
      ) : (
        <div style={{ position: "relative", paddingLeft: 22 }}>
          <div style={{ position: "absolute", left: 6, top: 6, bottom: 6, width: 2, background: "var(--border)" }} />
          {entries.map((e, i) => {
            const tn = tone[e.type];
            return (
              <div key={i} style={{ position: "relative", paddingBottom: i === entries.length - 1 ? 0 : 18 }}>
                <span style={{ position: "absolute", left: -22, top: 3, width: 14, height: 14, borderRadius: "50%",
                  background: tn.c, border: "3px solid var(--surface)", boxShadow: "0 0 0 1px var(--border)" }} />
                <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{e.date}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: tn.c, background: tn.bg, padding: "2px 8px", borderRadius: 6 }}>{tn.t}</span>
                  <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{e.motif}</span>
                  {e.matiere !== "—" && <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>· {e.matiere}</span>}
                </div>
                <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "4px 0 0" }}>{e.note}</p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function AmenagementsTab({ amenagements }) {
  const tips = {
    tdah: ["Fractionner les consignes longues", "Placer au calme, près du tableau", "Pauses actives autorisées"],
    dyslex: ["Tiers-temps pour les évaluations écrites", "Police adaptée & textes aérés", "Lecture des consignes à voix haute"],
    dyscal: ["Calculatrice et tables autorisées", "Énoncés illustrés et concrets", "Moins d'exercices, plus de temps"],
    dysor: ["Ne pas pénaliser l'orthographe hors dictée", "Correcteur orthographique toléré"],
    dyspra: ["Photocopies plutôt que recopiage", "Quadrillage agrandi"],
    hp: ["Tâches d'approfondissement", "Tutorat entre pairs"],
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card style={{ display: "flex", alignItems: "flex-start", gap: 12, borderColor: "oklch(0.88 0.04 300)", background: "oklch(0.985 0.012 300)" }}>
        <span style={{ color: "oklch(0.5 0.1 300)", marginTop: 1 }}><Icon name="lock" size={18} stroke={2} /></span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>Données sensibles — accès restreint (RGPD)</div>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>
            Visibles uniquement par l'équipe éducative concernée. Consultation tracée. Non communiquées aux parents sans accord.
          </p>
        </div>
      </Card>
      {amenagements.length === 0 ? (
        <Card><p style={{ color: "var(--ink-soft)", fontSize: 14, margin: 0 }}>Aucun aménagement raisonnable déclaré pour cet élève.</p></Card>
      ) : amenagements.map((a) => (
        <Card key={a.code}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <span style={{ fontWeight: 700, fontSize: 16, color: "var(--ink)", fontFamily: "var(--font-display)" }}>{a.label}</span>
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 9 }}>Aménagements appliqués</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {(tips[a.code] || []).map((tip, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13.5, color: "var(--ink)" }}>
                <span style={{ color: "oklch(0.55 0.1 300)" }}><Icon name="check" size={15} stroke={2.2} /></span>{tip}
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
