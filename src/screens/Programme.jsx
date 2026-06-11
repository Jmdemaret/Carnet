// Programme.jsx — couverture réelle du programme par les évaluations de la classe.
import { useEffect, useState } from "react";
import { Card, Icon, SectionTitle } from "../components.jsx";
import { api } from "../api.js";

const subjColor = (hue, l = 0.55, c = 0.14) => `oklch(${l} ${c} ${hue ?? 200})`;
const subjSoft = (hue) => `oklch(0.95 0.04 ${hue ?? 200})`;

export function ScreenProgramme({ klassId }) {
  const [subjects, setSubjects] = useState([]);
  const [subId, setSubId] = useState(null);
  const [data, setData] = useState({ subject: null, competencies: [] });
  const [loading, setLoading] = useState(true);
  const [niveau, setNiveau] = useState("tous");

  useEffect(() => {
    api("/subjects")
      .then((s) => { setSubjects(s); setSubId((cur) => cur || s.find((x) => x.nom === "Néerlandais")?.id || s[0]?.id || null); })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!klassId || !subId) return;
    setLoading(true);
    api(`/classes/${klassId}/coverage?subjectId=${subId}`)
      .then(setData).catch(() => setData({ subject: null, competencies: [] })).finally(() => setLoading(false));
  }, [klassId, subId]);

  const comps = data.competencies || [];
  const niveaux = [...new Set(comps.map((c) => c.niveau).filter(Boolean))].sort();
  const filtered = niveau === "tous" ? comps : comps.filter((c) => c.niveau === niveau);
  const couverts = filtered.filter((c) => c.evalCount > 0).length;
  const pct = filtered.length ? Math.round((couverts / filtered.length) * 100) : 0;
  const sub = subjects.find((s) => s.id === subId);
  const hue = sub?.hue ?? 200;

  const byDomaine = {};
  for (const c of filtered) { const d = c.domaine || "Autres"; (byDomaine[d] ||= []).push(c); }
  const gaps = filtered.filter((c) => c.evalCount === 0);

  return (
    <div className="screen">
      <SectionTitle sub="Visibilité de la couverture du programme par tes évaluations.">Programme & couverture</SectionTitle>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {subjects.map((s) => (
          <button key={s.id} onClick={() => setSubId(s.id)}
            style={{ display: "inline-flex", alignItems: "center", gap: 7, border: s.id === subId ? `1px solid ${subjColor(s.hue)}` : "1px solid var(--border)",
              background: s.id === subId ? subjSoft(s.hue) : "var(--surface)", color: s.id === subId ? subjColor(s.hue, 0.4, 0.13) : "var(--ink-soft)",
              padding: "6px 12px", borderRadius: 999, cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: "var(--font-ui)" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: subjColor(s.hue) }} />{s.nom}
          </button>
        ))}
      </div>

      {niveaux.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: "var(--gap)" }}>
          {["tous", ...niveaux].map((n) => (
            <button key={n} onClick={() => setNiveau(n)}
              style={{ border: "1px solid var(--border)", background: niveau === n ? "var(--primary-soft)" : "var(--surface)", color: niveau === n ? "var(--primary-ink)" : "var(--ink-soft)",
                padding: "5px 11px", borderRadius: 8, cursor: "pointer", fontSize: 12.5, fontWeight: 700, fontFamily: "var(--font-ui)" }}>
              {n === "tous" ? "Tous niveaux" : n}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: "var(--gap)", alignItems: "start" }} className="dash-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          {loading && <Card><p style={{ color: "var(--ink-soft)", margin: 0 }}>Chargement…</p></Card>}
          {!loading && comps.length === 0 && (
            <Card><p style={{ fontSize: 14, color: "var(--ink-soft)", margin: 0 }}>
              Aucune compétence pour cette matière. Ajoute le programme dans <b>Administration → Référentiel de compétences</b> (création ou import).
            </p></Card>
          )}
          {!loading && Object.entries(byDomaine).map(([dom, list]) => (
            <Card key={dom} pad={false}>
              <div style={{ padding: "12px 18px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>{dom}</h3>
                <span style={{ fontSize: 12, color: "var(--ink-soft)", fontWeight: 600 }}>{list.filter((c) => c.evalCount > 0).length}/{list.length} couvert{list.length > 1 ? "s" : ""}</span>
              </div>
              {list.map((c) => {
                const ok = c.evalCount > 0;
                return (
                  <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 13, padding: "12px 18px", borderTop: "1px solid var(--border)" }}>
                    <span style={{ width: 26, height: 26, borderRadius: 8, flex: "none", display: "grid", placeItems: "center",
                      background: ok ? "oklch(0.95 0.05 150)" : "oklch(0.96 0.03 60)", color: ok ? "oklch(0.5 0.13 150)" : "oklch(0.62 0.12 60)" }}>
                      <Icon name={ok ? "check" : "alert"} size={15} stroke={2.2} />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{c.comp}</div>
                      {c.niveau && <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2 }}>{c.niveau}</div>}
                    </div>
                    {ok ? (
                      <span title={c.evals.map((e) => e.titre).join(", ")} style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-soft)", display: "inline-flex", alignItems: "center", gap: 6, flex: "none" }}>
                        <Icon name="clipboard" size={13} />{c.evalCount} éval{c.evalCount > 1 ? "s" : ""}
                      </span>
                    ) : (
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: "oklch(0.6 0.13 60)", flex: "none" }}>Non couvert</span>
                    )}
                  </div>
                );
              })}
            </Card>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          <Card style={{ textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 14 }}>Couverture{sub ? ` — ${sub.nom}` : ""}{niveau !== "tous" ? ` · ${niveau}` : ""}</div>
            <Donut pct={pct} hue={hue} />
            <div style={{ fontSize: 13.5, color: "var(--ink-soft)", marginTop: 14 }}>{couverts}/{filtered.length} compétences évaluées</div>
          </Card>
          <Card>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 10 }}>À évaluer ({gaps.length})</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {gaps.map((c) => (
                <div key={c.id} style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: 13, color: "var(--ink)" }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "oklch(0.62 0.13 60)", flex: "none", marginTop: 6 }} />
                  <span>{c.comp}{c.niveau ? ` · ${c.niveau}` : ""}</span>
                </div>
              ))}
              {gaps.length === 0 && filtered.length > 0 && <span style={{ fontSize: 13, color: "oklch(0.5 0.13 150)", fontWeight: 600 }}>Tout est couvert 🎉</span>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Donut({ pct, hue }) {
  const r = 52, circ = 2 * Math.PI * r;
  const tone = pct >= 80 ? "oklch(0.55 0.13 150)" : pct >= 50 ? subjColor(hue) : "oklch(0.62 0.15 40)";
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
