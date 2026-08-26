// Eleve.jsx — Fiche élève : lit et édite l'API.
import { useEffect, useState } from "react";
import { AmenagementBadge, Avatar, Btn, Card, Cote, Drawer, FormField, Icon, SegTabs, SubjectDot, Switch, Tend, TextInput, TypeBadge } from "../components.jsx";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { RemarquesTab } from "./RemarquesTab.jsx";

export function ScreenEleve({ studentId, period }) {
  const [tab, setTab] = useState("resultats");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  function load() {
    if (!studentId) return;
    api(`/students/${studentId}?period=${period}`)
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }
  useEffect(() => { setLoading(true); load(); }, [studentId, period]);

  const tabs = [
    { v: "resultats", label: "Résultats" },
    { v: "comportement", label: "Comportement" },
    { v: "absences", label: "Absences" },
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
      {tab === "comportement" && <ComportementTab studentId={student.id} comportement={student.comportement} onChange={load} />}
      {tab === "absences" && <AbsencesTab student={student} onChange={load} />}
      {tab === "amenagements" && <AmenagementsTab studentId={student.id} student={student} onChange={load} />}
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

const TONE = {
  pos: { c: "oklch(0.5 0.13 150)", bg: "oklch(0.95 0.05 150)", t: "Positif" },
  neg: { c: "oklch(0.55 0.16 25)", bg: "oklch(0.95 0.05 25)", t: "À corriger" },
  neutre: { c: "oklch(0.5 0.04 255)", bg: "var(--surface-2)", t: "Info" },
};

// Absences de l'élève, regroupées par JOURNÉE : un justificatif couvre la
// journée, pas chaque heure de cours. Afficher sept lignes pour une seule
// journée manquée donnerait une image fausse de l'assiduité.
function AbsencesTab({ student, onChange }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const jours = (student.absences || []).filter((j) => j.absences > 0 || j.retards > 0);
  const jjmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

  async function basculer(j) {
    setBusy(j.date);
    setError(null);
    try {
      await api("/absences/justifie", {
        method: "PUT",
        body: JSON.stringify({ studentId: student.id, date: j.date, justifie: !j.justifie }),
      });
      onChange();
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  }

  const nonJustifiees = jours.filter((j) => j.absences > 0 && !j.justifie).length;

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Absences</h3>
        <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
          {jours.filter((j) => j.absences > 0).length} journée(s)
          {nonJustifiees > 0 && ` · ${nonJustifiees} non justifiée(s)`}
        </span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
          {student.contactTel || student.contactEmail
            ? `Contact : ${student.contactTel || student.contactEmail}`
            : "Aucun contact renseigné"}
        </span>
      </div>

      {error && <p style={{ color: "oklch(0.52 0.16 25)", fontSize: 13, margin: "0 0 12px" }}>{error}</p>}

      {jours.length === 0 ? (
        <p style={{ color: "var(--ink-soft)", fontSize: 14, margin: 0 }}>Aucune absence enregistrée.</p>
      ) : (
        <div style={{ position: "relative", paddingLeft: 22 }}>
          <div style={{ position: "absolute", left: 6, top: 6, bottom: 6, width: 2, background: "var(--border)" }} />
          {jours.map((j, i) => {
            const teinte = j.absences === 0 ? "70" : j.justifie ? "150" : "25";
            return (
              <div key={j.date} style={{ position: "relative", paddingBottom: i === jours.length - 1 ? 0 : 18 }}>
                <span style={{ position: "absolute", left: -22, top: 3, width: 14, height: 14, borderRadius: "50%",
                  background: `oklch(0.58 0.14 ${teinte})`, border: "3px solid var(--surface)", boxShadow: "0 0 0 1px var(--border)" }} />
                <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{jjmm(j.date)}</span>
                  <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>
                    {j.absences > 0 ? `${j.absences} heure(s) d'absence` : `${j.retards} retard(s)`}
                  </span>
                  {j.heures.map((h) => (
                    <span key={h.attendanceId} title={h.statut}
                      style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 6, fontFamily: "var(--font-num)",
                        color: h.statut === "absent" ? "oklch(0.48 0.16 25)" : "oklch(0.48 0.13 70)",
                        background: h.statut === "absent" ? "oklch(0.96 0.05 25)" : "oklch(0.96 0.06 70)" }}>
                      {h.startTime || "?"}
                    </span>
                  ))}
                  <span style={{ flex: 1 }} />
                  {j.absences > 0 && (
                    <button onClick={() => basculer(j)} disabled={busy === j.date}
                      title={j.justifie ? "Retirer la justification de la journée" : "Justifier toute la journée"}
                      style={{ minHeight: 30, padding: "4px 10px", borderRadius: 8, cursor: "pointer", fontFamily: "var(--font-ui)",
                        fontSize: 11.5, fontWeight: 700,
                        border: `1px solid ${j.justifie ? "oklch(0.85 0.08 150)" : "oklch(0.85 0.09 25)"}`,
                        background: j.justifie ? "oklch(0.96 0.05 150)" : "oklch(0.96 0.05 25)",
                        color: j.justifie ? "oklch(0.42 0.12 150)" : "oklch(0.48 0.16 25)" }}>
                      {j.justifie ? "Justifiée" : "À justifier"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function ComportementTab({ studentId, comportement, onChange }) {
  const entries = comportement || [];
  const [edit, setEdit] = useState(null); // { id } | { id: "new" }
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [motifs, setMotifs] = useState([]);
  const [customMotif, setCustomMotif] = useState(false);
  useEffect(() => { api("/admin/motifs").then(setMotifs).catch(() => {}); }, []);

  function openNew() { setEdit({ id: "new" }); setDraft({ date: "", type: "pos", motif: "", note: "" }); setCustomMotif(false); }
  function openEdit(e) {
    setEdit({ id: e.id });
    setDraft({ date: e.date || "", type: e.type, motif: e.motif, note: e.note || "" });
    setCustomMotif(!!e.motif && !motifs.some((m) => m.category === e.type && m.label === e.motif));
  }

  async function save() {
    setSaving(true); setError(null);
    try {
      const payload = { date: draft.date.trim(), type: draft.type, motif: draft.motif.trim(), note: draft.note };
      if (edit.id === "new") await api(`/students/${studentId}/behavior`, { method: "POST", body: JSON.stringify(payload) });
      else await api(`/behavior/${edit.id}`, { method: "PUT", body: JSON.stringify(payload) });
      setEdit(null); onChange();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  async function remove(e) {
    setError(null);
    try { await api(`/behavior/${e.id}`, { method: "DELETE" }); onChange(); }
    catch (err) { setError(err.message); }
  }

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Journal de classe — comportement & participation</h3>
        <Btn kind="soft" icon="plus" size="sm" onClick={openNew}>Ajouter une note</Btn>
      </div>
      {error && <p style={{ color: "oklch(0.52 0.16 25)", fontSize: 13, margin: "0 0 12px" }}>{error}</p>}
      {entries.length === 0 ? (
        <p style={{ color: "var(--ink-soft)", fontSize: 14, margin: 0 }}>Aucune note de comportement. Cliquez sur « Ajouter une note ».</p>
      ) : (
        <div style={{ position: "relative", paddingLeft: 22 }}>
          <div style={{ position: "absolute", left: 6, top: 6, bottom: 6, width: 2, background: "var(--border)" }} />
          {entries.map((e, i) => {
            const tn = TONE[e.type] || TONE.neutre;
            return (
              <div key={e.id ?? i} style={{ position: "relative", paddingBottom: i === entries.length - 1 ? 0 : 18 }}>
                <span style={{ position: "absolute", left: -22, top: 3, width: 14, height: 14, borderRadius: "50%",
                  background: tn.c, border: "3px solid var(--surface)", boxShadow: "0 0 0 1px var(--border)" }} />
                <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{e.date}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: tn.c, background: tn.bg, padding: "2px 8px", borderRadius: 6 }}>{tn.t}</span>
                  <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{e.motif}</span>
                  {e.matiere !== "—" && <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>· {e.matiere}</span>}
                  <span style={{ flex: 1 }} />
                  {e.id != null && <>
                    <button onClick={() => openEdit(e)} className="btn" style={iconBtnSm} title="Modifier"><Icon name="edit" size={13} /></button>
                    <button onClick={() => remove(e)} className="btn" style={iconBtnSm} title="Supprimer"><Icon name="trash" size={13} /></button>
                  </>}
                </div>
                {e.note && <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "4px 0 0" }}>{e.note}</p>}
              </div>
            );
          })}
        </div>
      )}

      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id === "new" ? "Nouvelle note" : "Modifier la note"}
        sub="Comportement & participation de l'élève."
        footer={<><Btn kind="quiet" onClick={() => setEdit(null)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save} disabled={saving || !draft?.date || !draft?.motif?.trim()}>{saving ? "…" : "Enregistrer"}</Btn></>}>
        {draft && (
          <div>
            <FormField label="Date">
              <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} style={selStyle} />
            </FormField>
            <FormField label="Type">
              <select value={draft.type} onChange={(e) => { setDraft({ ...draft, type: e.target.value, motif: "" }); setCustomMotif(false); }} style={{ ...selStyle, width: "100%" }}>
                <option value="pos">Positif</option>
                <option value="neg">À corriger</option>
                <option value="neutre">Information</option>
              </select>
            </FormField>
            <FormField label="Motif" hint="Motifs définis dans Administration → Motifs de comportement.">
              {customMotif ? (
                <div style={{ display: "flex", gap: 8 }}>
                  <TextInput value={draft.motif} placeholder="Motif personnalisé" onChange={(e) => setDraft({ ...draft, motif: e.target.value })} />
                  <Btn kind="quiet" size="sm" onClick={() => { setCustomMotif(false); setDraft({ ...draft, motif: "" }); }}>Liste</Btn>
                </div>
              ) : (
                <select value={draft.motif} style={{ ...selStyle, width: "100%" }}
                  onChange={(e) => { if (e.target.value === "__autre__") { setCustomMotif(true); setDraft({ ...draft, motif: "" }); } else setDraft({ ...draft, motif: e.target.value }); }}>
                  <option value="">— Choisir un motif —</option>
                  {motifs.filter((m) => m.category === draft.type).map((m) => <option key={m.id} value={m.label}>{m.label}</option>)}
                  <option value="__autre__">Autre (préciser)…</option>
                </select>
              )}
            </FormField>
            <FormField label="Détail (optionnel)">
              <textarea value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Précisions…"
                style={{ width: "100%", minHeight: 80, border: "1px solid var(--border)", borderRadius: 12, padding: "10px 12px", fontSize: 14, fontFamily: "var(--font-ui)", resize: "vertical", boxSizing: "border-box", outline: "none" }} />
            </FormField>
          </div>
        )}
      </Drawer>
    </Card>
  );
}

const iconBtnSm = { border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8, width: 28, height: 28, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)", flex: "none" };
const selStyle = { fontFamily: "var(--font-ui)", fontSize: 14, padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)" };

const AMENAGEMENT_TIPS = {
  tdah: ["Fractionner les consignes longues", "Placer au calme, près du tableau", "Pauses actives autorisées"],
  dyslex: ["Tiers-temps pour les évaluations écrites", "Police adaptée & textes aérés", "Lecture des consignes à voix haute"],
  dyscal: ["Calculatrice et tables autorisées", "Énoncés illustrés et concrets", "Moins d'exercices, plus de temps"],
  dysor: ["Ne pas pénaliser l'orthographe hors dictée", "Correcteur orthographique toléré"],
  dyspra: ["Photocopies plutôt que recopiage", "Quadrillage agrandi"],
  hp: ["Tâches d'approfondissement", "Tutorat entre pairs"],
};

function AmenagementsTab({ studentId, student, onChange }) {
  const canWrite = useAuth().user?.isAdmin;
  const amenagements = student.amenagements || [];
  const [troubles, setTroubles] = useState([]); // catalogue [{code,label}]
  const [styles, setStyles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!canWrite) return;
    Promise.all([api("/admin/troubles"), api("/admin/styles")])
      .then(([t, s]) => { setTroubles(t); setStyles(s); })
      .catch((e) => setError(e.message));
  }, [canWrite]);

  const current = new Set(amenagements.map((a) => a.code));

  async function put(body) {
    setSaving(true); setError(null);
    try { await api(`/admin/students/${studentId}`, { method: "PUT", body: JSON.stringify(body) }); onChange(); }
    catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  function toggleTrouble(code) {
    const next = new Set(current);
    if (next.has(code)) next.delete(code); else next.add(code);
    put({ troubles: [...next] });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>Profil d'apprentissage</div>
          {canWrite ? (
            <select value={student.style || ""} disabled={saving} onChange={(e) => put({ style: e.target.value })} style={selStyle}>
              <option value="">— Non défini —</option>
              {styles.map((s) => <option key={s.id} value={s.label}>{s.label}</option>)}
              {student.style && !styles.some((s) => s.label === student.style) && <option value={student.style}>{student.style}</option>}
            </select>
          ) : <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{student.style || "—"}</span>}
        </div>
      </Card>

      <Card>
        <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)", marginBottom: 4 }}>Aménagements raisonnables</div>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 12px" }}>
          {canWrite ? "Activez les aménagements applicables à cet élève." : "Information en lecture seule."}
        </p>
        {error && <p style={{ color: "oklch(0.52 0.16 25)", fontSize: 13, margin: "0 0 10px" }}>{error}</p>}
        {canWrite ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {troubles.map((t) => (
              <div key={t.code} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 4px", borderTop: "1px solid var(--border)" }}>
                <span style={{ flex: 1, fontSize: 14, color: "var(--ink)" }}>{t.label}</span>
                <Switch on={current.has(t.code)} onClick={() => toggleTrouble(t.code)} disabled={saving} />
              </div>
            ))}
            {troubles.length === 0 && <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>Chargement du catalogue…</span>}
          </div>
        ) : (
          amenagements.length === 0
            ? <p style={{ color: "var(--ink-soft)", fontSize: 14, margin: 0 }}>Aucun aménagement déclaré.</p>
            : <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{amenagements.map((a) => <AmenagementBadge key={a.code} code={a.code} />)}</div>
        )}
      </Card>

      {amenagements.map((a) => (
        <Card key={a.code}>
          <div style={{ fontWeight: 700, fontSize: 16, color: "var(--ink)", fontFamily: "var(--font-display)", marginBottom: 12 }}>{a.label}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 9 }}>Pistes d'aménagement</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {(AMENAGEMENT_TIPS[a.code] || ["À préciser avec l'élève."]).map((tip, i) => (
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
