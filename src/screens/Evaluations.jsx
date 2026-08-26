// Evaluations.jsx — Saisie & gestion des évaluations (lit/écrit l'API).
import { useEffect, useMemo, useState } from "react";
import { AIChip, Avatar, Btn, Card, Drawer, FormField, Icon, SegTabs, SubjectChip, SubjectDot, Switch, TextInput, TypeBadge } from "../components.jsx";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { round1, subjColor, subjSoft } from "../data.js";
import { AnswerKeyDrawer } from "./AnswerKeyDrawer.jsx";
import { CorrectionDrawer } from "./CorrectionDrawer.jsx";

const WRITE_ROLES = ["direction", "titulaire", "enseignant"];

// Niveau de classe ("3e") -> niveau de programme ("P3"). null si indéterminé.
export const progNiveau = (niv) => { const m = String(niv || "").match(/\d/); return m ? "P" + m[0] : null; };

export function ScreenEvaluations({ period, klassId, klassNiveau }) {
  const { user } = useAuth();
  const canWrite = WRITE_ROLES.includes(user?.role);

  const [subjects, setSubjects] = useState([]);
  const [evals, setEvals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subId, setSubId] = useState(null);
  const [selId, setSelId] = useState(null);

  // Drawer création/édition
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingEval, setEditingEval] = useState(null); // null = création, objet = édition

  // Drawer corrigé (Phase 2)
  const [akOpen, setAkOpen] = useState(false);
  const [akEval, setAkEval] = useState(null);

  // Drawer correction des copies (Phase 2)
  const [corrOpen, setCorrOpen] = useState(false);
  const [corrEval, setCorrEval] = useState(null);

  // Charge matières + évaluations de la période.
  function loadEvals() {
    if (!klassId) return;
    return Promise.all([
      api("/subjects"),
      api(`/classes/${klassId}/evaluations?period=${period}`),
    ])
      .then(([subs, evList]) => {
        setSubjects(subs);
        setEvals(evList);
      })
      .catch(() => { setSubjects([]); setEvals([]); });
  }

  useEffect(() => {
    setLoading(true);
    loadEvals()?.finally(() => setLoading(false));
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

  function openCreate() {
    setEditingEval(null);
    setDrawerOpen(true);
  }

  function openEdit(ev) {
    setEditingEval(ev);
    setDrawerOpen(true);
  }

  function openAnswerKey(ev) {
    setAkEval(ev);
    setAkOpen(true);
  }

  function openCorrection(ev) {
    setCorrEval(ev);
    setCorrOpen(true);
  }

  async function handleDelete(ev) {
    if (!window.confirm(`Supprimer l'évaluation "${ev.titre}" ? Cette action est irréversible.`)) return;
    try {
      await api(`/evaluations/${ev.id}`, { method: "DELETE" });
      setSelId(null);
      await loadEvals();
    } catch (e) {
      alert("Erreur lors de la suppression : " + (e.message || "inconnue"));
    }
  }

  async function handleSaved(newId) {
    setDrawerOpen(false);
    await loadEvals();
    if (newId) setSelId(newId);
  }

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
        {canWrite && <Btn kind="primary" icon="plus" size="sm" onClick={openCreate}>Nouvelle évaluation</Btn>}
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
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <TypeBadge type={e.type} />
                    {e.sectionsCount > 0 && (
                      <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 6,
                        color: "oklch(0.46 0.11 260)", background: "oklch(0.95 0.04 260)" }}>
                        {e.sectionsCount} sections
                      </span>
                    )}
                  </div>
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
        {sel && sub
          ? <EvalDetail key={sel.id} sub={sub} ev={sel} canWrite={canWrite} onEdit={openEdit} onDelete={handleDelete} onAnswerKey={openAnswerKey} onCorrection={openCorrection} />
          : <Card><p style={{ color: "var(--ink-soft)", margin: 0 }}>Sélectionnez une évaluation.</p></Card>}
      </div>

      {/* Drawer création / édition */}
      {canWrite && (
        <EvalDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onSaved={handleSaved}
          editingEval={editingEval}
          subId={subId}
          period={period}
          klassId={klassId}
          klassNiveau={klassNiveau}
        />
      )}

      {/* Drawer corrigé (Phase 2) */}
      {canWrite && <AnswerKeyDrawer open={akOpen} ev={akEval} onClose={() => setAkOpen(false)} />}

      {/* Drawer correction des copies (Phase 2) */}
      {canWrite && <CorrectionDrawer open={corrOpen} ev={corrEval} klassId={klassId} period={period} onClose={() => setCorrOpen(false)} onCommitted={loadEvals} />}
    </div>
  );
}

/* ---------- Drawer création / édition d'évaluation ---------- */
function EvalDrawer({ open, onClose, onSaved, editingEval, subId, period, klassId, klassNiveau }) {
  const isEdit = !!editingEval;

  // Champs du formulaire
  const [titre, setTitre] = useState("");
  const [type, setType] = useState("form");
  const [date, setDate] = useState("");
  const [ponderation, setPonderation] = useState("10");
  const [bareme, setBareme] = useState("20");
  const [sectionsOn, setSectionsOn] = useState(false);
  const [sections, setSections] = useState([{ titre: "", pointsMax: "" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [competencyIds, setCompetencyIds] = useState([]);
  const [comps, setComps] = useState([]);

  // Catalogue des compétences de la matière (programme)
  useEffect(() => {
    if (!open || !subId) return;
    api(`/admin/competencies?subjectId=${subId}`).then(setComps).catch(() => setComps([]));
  }, [open, subId]);

  // Initialiser le formulaire quand le drawer s'ouvre
  useEffect(() => {
    if (!open) return;
    setError(null);
    setCompetencyIds(isEdit ? (editingEval.competencyIds || []) : []);
    if (isEdit) {
      setTitre(editingEval.titre || "");
      setType(editingEval.type || "form");
      setDate(editingEval.date || "");
      setPonderation(String(editingEval.ponderation ?? "10"));
      const hasSections = (editingEval.sectionsCount || 0) > 0;
      setSectionsOn(hasSections);
      if (hasSections && editingEval.sections) {
        setSections(editingEval.sections.map((s) => ({ titre: s.titre, pointsMax: String(s.pointsMax) })));
      } else {
        setSections([{ titre: "", pointsMax: "" }]);
        setBareme(String(editingEval.bareme ?? "20"));
      }
    } else {
      setTitre("");
      setType("form");
      setDate("");
      setPonderation("10");
      setBareme("20");
      setSectionsOn(false);
      setSections([{ titre: "", pointsMax: "" }]);
    }
  }, [open, isEdit, editingEval]);

  const sectionsBareme = sections.reduce((acc, s) => acc + (Number(s.pointsMax) || 0), 0);

  // On ne propose que le programme du niveau de la classe (+ compétences déjà cochées).
  const prog = progNiveau(klassNiveau);
  const shownComps = comps.filter((c) => !prog || !c.niveau || c.niveau === prog || competencyIds.includes(c.id));

  function addSection() {
    setSections((prev) => [...prev, { titre: "", pointsMax: "" }]);
  }

  function removeSection(idx) {
    setSections((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateSection(idx, field, value) {
    setSections((prev) => prev.map((s, i) => i === idx ? { ...s, [field]: value } : s));
  }

  async function handleSubmit() {
    if (!titre.trim()) { setError("Le titre est obligatoire."); return; }
    setSaving(true);
    setError(null);
    try {
      const body = {
        titre: titre.trim(),
        type,
        date: date.trim(),
        ponderation: Number(ponderation),
        competencyIds,
      };
      if (sectionsOn) {
        const validSections = sections
          .filter((s) => s.titre.trim())
          .map((s) => ({ titre: s.titre.trim(), pointsMax: Number(s.pointsMax) || 0 }));
        if (validSections.length === 0) { setError("Ajoutez au moins une section avec un titre."); setSaving(false); return; }
        body.sections = validSections;
      } else {
        body.bareme = Number(bareme) || 20;
      }

      let result;
      if (isEdit) {
        result = await api(`/evaluations/${editingEval.id}`, { method: "PUT", body: JSON.stringify(body) });
        onSaved(null);
      } else {
        body.subjectId = subId;
        body.periodCode = period;
        result = await api(`/classes/${klassId}/evaluations`, { method: "POST", body: JSON.stringify(body) });
        onSaved(result.id);
      }
    } catch (e) {
      setError(e.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEdit ? "Modifier l'évaluation" : "Nouvelle évaluation"}
      sub={isEdit ? editingEval.titre : undefined}
      footer={
        <>
          {error && <span style={{ fontSize: 12.5, color: "oklch(0.55 0.16 25)", marginRight: "auto" }}>{error}</span>}
          <Btn kind="ghost" onClick={onClose}>Annuler</Btn>
          <Btn kind="primary" icon="check" onClick={handleSubmit} style={{ opacity: saving ? 0.6 : 1, pointerEvents: saving ? "none" : "auto" }}>
            {saving ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer"}
          </Btn>
        </>
      }
    >
      <FormField label="Titre">
        <TextInput value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ex. : Interrogation chapitre 3" />
      </FormField>

      <FormField label="Type">
        <SegTabs
          tabs={[{ v: "form", label: "Formatif" }, { v: "cert", label: "Certificatif" }]}
          value={type}
          onChange={setType}
          size="sm"
        />
      </FormField>

      <FormField label="Date (JJ/MM)">
        <TextInput value={date} onChange={(e) => setDate(e.target.value)} placeholder="Ex. : 15/03" style={{ width: 120 }} />
      </FormField>

      <FormField label="Pondération (%)" hint="Part de cette évaluation dans la moyenne de la période.">
        <TextInput type="number" value={ponderation} onChange={(e) => setPonderation(e.target.value)} min={0} max={100} step={1} style={{ width: 100 }} />
      </FormField>

      {shownComps.length > 0 && (
        <FormField label={`Programme couvert${prog ? ` — ${prog}` : ""}`} hint="Seules les compétences du niveau de la classe sont proposées. Coche celles que cette évaluation évalue (visible dans Programme & couverture).">
          <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 10, padding: "4px 4px" }}>
            {shownComps.map((c) => {
              const on = competencyIds.includes(c.id);
              return (
                <label key={c.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "6px 8px", cursor: "pointer", fontSize: 13 }}>
                  <input type="checkbox" checked={on} onChange={() => setCompetencyIds((prev) => on ? prev.filter((x) => x !== c.id) : [...prev, c.id])} style={{ marginTop: 2 }} />
                  <span>
                    <span style={{ color: "var(--ink)" }}>{c.comp}</span>
                    {(c.domaine || c.niveau) && <span style={{ color: "var(--ink-soft)", fontSize: 11.5 }}> · {[c.domaine, c.niveau].filter(Boolean).join(" ")}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </FormField>
      )}

      {/* Toggle sections */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
        <Switch on={sectionsOn} onClick={() => setSectionsOn((v) => !v)} />
        <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>Évaluation en sections</span>
      </div>

      {!sectionsOn && (
        <FormField label="Barème (total des points)">
          <TextInput type="number" value={bareme} onChange={(e) => setBareme(e.target.value)} min={1} step={1} style={{ width: 100 }} />
        </FormField>
      )}

      {sectionsOn && (
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <label style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>Sections</label>
            <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
              Barème total : <b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{sectionsBareme}</b> pts
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
            {sections.map((sec, idx) => (
              <div key={idx} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <TextInput
                  value={sec.titre}
                  onChange={(e) => updateSection(idx, "titre", e.target.value)}
                  placeholder={`Section ${idx + 1}`}
                  style={{ flex: 1 }}
                />
                <TextInput
                  type="number"
                  value={sec.pointsMax}
                  onChange={(e) => updateSection(idx, "pointsMax", e.target.value)}
                  min={0}
                  step={0.5}
                  placeholder="pts"
                  style={{ width: 72 }}
                />
                <button
                  onClick={() => removeSection(idx)}
                  disabled={sections.length <= 1}
                  style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8,
                    width: 32, height: 32, display: "grid", placeItems: "center", cursor: sections.length <= 1 ? "not-allowed" : "pointer",
                    color: "var(--ink-soft)", opacity: sections.length <= 1 ? 0.4 : 1 }}>
                  <Icon name="trash" size={14} stroke={2} />
                </button>
              </div>
            ))}
          </div>
          <Btn kind="ghost" icon="plus" size="sm" onClick={addSection}>Ajouter une section</Btn>
        </div>
      )}
    </Drawer>
  );
}

function EvalDetail({ sub, ev, canWrite, onEdit, onDelete, onAnswerKey, onCorrection }) {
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
          <div style={{ display: "flex", gap: 18, alignItems: "flex-start" }}>
            <Meta label="Date" value={ev.date} />
            <Meta label="Barème" value={`/${ev.bareme}`} />
            <Meta label="Pondération" value={`${ev.ponderation}%`} />
            {canWrite && (
              <div style={{ display: "flex", gap: 7, marginLeft: 8 }}>
                <button title="Définir le corrigé (Phase 2)" onClick={() => onAnswerKey(ev)}
                  style={{ border: "1px solid var(--ai-border)", background: "var(--ai-soft)", color: "var(--ai-ink)", borderRadius: 8,
                    height: 34, padding: "0 11px", display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", fontWeight: 600, fontSize: 13, fontFamily: "var(--font-ui)" }}>
                  <Icon name="clipboard" size={15} stroke={2} />Corrigé
                </button>
                <button title="Corriger les copies (Phase 2)" onClick={() => onCorrection(ev)}
                  style={{ border: "1px solid var(--ai-ink)", background: "var(--ai-ink)", color: "#fff", borderRadius: 8,
                    height: 34, padding: "0 11px", display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", fontWeight: 600, fontSize: 13, fontFamily: "var(--font-ui)" }}>
                  <Icon name="scan" size={15} stroke={2} />Corriger
                </button>
                <button title="Modifier" onClick={() => onEdit(ev)}
                  style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8,
                    width: 34, height: 34, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)" }}>
                  <Icon name="edit" size={15} stroke={2} />
                </button>
                <button title="Supprimer" onClick={() => onDelete(ev)}
                  style={{ border: "1px solid oklch(0.88 0.05 25)", background: "oklch(0.97 0.02 25)", borderRadius: 8,
                    width: 34, height: 34, display: "grid", placeItems: "center", cursor: "pointer", color: "oklch(0.55 0.15 25)" }}>
                  <Icon name="trash" size={15} stroke={2} />
                </button>
              </div>
            )}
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

/* ---------- Pill affichage absence ---------- */
function AbsPill({ status }) {
  if (status === "abs_just") {
    return (
      <span style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        padding: "4px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 700,
        background: "oklch(0.93 0.01 240)", color: "oklch(0.46 0.06 240)",
        border: "1px solid oklch(0.84 0.03 240)", whiteSpace: "nowrap",
        title: "Absent justifié — non pris en compte dans la moyenne",
      }}>AJ</span>
    );
  }
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      padding: "4px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 700,
      background: "oklch(0.94 0.05 25)", color: "oklch(0.52 0.16 25)",
      border: "1px solid oklch(0.86 0.08 25)", whiteSpace: "nowrap",
      title: "Absent non justifié — compte comme 0",
    }}>ANJ</span>
  );
}

/* ---------- Sélecteur de statut compact ---------- */
function StatusSelect({ value, onChange, disabled }) {
  const selectStyle = {
    fontSize: 11.5, fontWeight: 600, border: "1px solid var(--border)",
    borderRadius: 7, padding: "4px 5px", background: disabled ? "var(--surface-2)" : "var(--surface)",
    color: value === "abs_nonjust" ? "oklch(0.52 0.16 25)" : value === "abs_just" ? "oklch(0.46 0.06 240)" : "var(--ink-soft)",
    fontFamily: "var(--font-ui)", cursor: disabled ? "default" : "pointer", outline: "none",
    appearance: "none", WebkitAppearance: "none", paddingRight: 18,
    backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23888'/%3E%3C/svg%3E\")",
    backgroundRepeat: "no-repeat", backgroundPosition: "right 4px center",
  };
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} style={selectStyle}>
      <option value="note">Noté</option>
      <option value="abs_just">Abs. justifié</option>
      <option value="abs_nonjust">Abs. non justifié</option>
    </select>
  );
}

/* ---------- Grille d'encodage des cotes (lit/écrit l'API) ---------- */
// Indice LECTURE SEULE relevé depuis l'appel de présence : cet élève était
// absent le jour de l'évaluation. N'écrit JAMAIS le statut de la cote — c'est
// au professeur de trancher (abs_nonjust vaut un 0 à poids plein).
function IndiceAbsence({ indice }) {
  if (!indice) return null;
  const just = indice === "abs_just";
  return (
    <span title="Relevé depuis l'appel de présence — à confirmer"
      style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 7px", borderRadius: 999, whiteSpace: "nowrap",
        color: just ? "oklch(0.46 0.08 240)" : "oklch(0.52 0.14 25)",
        background: just ? "oklch(0.95 0.03 240)" : "oklch(0.96 0.04 25)",
        border: "1px dashed currentColor" }}>
      absent {just ? "justifié" : "non justifié"}
    </span>
  );
}

function GradeGrid({ ev, canWrite }) {
  const [grid, setGrid] = useState(null);          // {students, sections, moyenne, bareme}
  const [notes, setNotes] = useState({});          // studentId -> number|null  (flat)
  const [secPts, setSecPts] = useState({});        // studentId -> {sectionId -> number|null}  (sections)
  const [statuses, setStatuses] = useState({});    // studentId -> "note"|"abs_just"|"abs_nonjust"
  const [baseline, setBaseline] = useState(null);  // JSON snapshot for dirty-check
  const [moyenne, setMoyenne] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  function buildBaseline(hasSections, sp, m, st) {
    return JSON.stringify({ grades: hasSections ? sp : m, statuses: st });
  }

  useEffect(() => {
    let alive = true;
    api(`/evaluations/${ev.id}/grades`).then((data) => {
      if (!alive) return;
      const hasSections = data.sections && data.sections.length > 0;
      const st = {};
      data.students.forEach((s) => {
        st[s.studentId] = s.status || "note";
        // Pré-remplissage depuis l'appel de présence — PROPOSÉ, pas écrit :
        // rien ne part en base tant que le professeur n'enregistre pas.
        // Deux garde-fous délibérés :
        //  • seulement si l'élève a manqué TOUTE la journée (une évaluation ne
        //    porte pas d'heure : absent en 1re heure ne dit rien de l'interro
        //    de 4e heure) ;
        //  • toujours « absence justifiée », jamais abs_nonjust qui vaut un 0 à
        //    poids plein — un zéro posé par la machine ne se rattrape pas.
        const vide = s.note == null && Object.values(s.sectionPoints || {}).every((p) => p == null);
        if (s.absenceJournee && st[s.studentId] === "note" && vide) st[s.studentId] = "abs_just";
      });
      if (hasSections) {
        const sp = {};
        data.students.forEach((s) => {
          sp[s.studentId] = {};
          data.sections.forEach((sec) => {
            sp[s.studentId][sec.id] = s.sectionPoints ? (s.sectionPoints[sec.id] ?? null) : null;
          });
        });
        setSecPts(sp);
        setStatuses(st);
        setBaseline(buildBaseline(true, sp, {}, st));
        setNotes({});
      } else {
        const m = {};
        data.students.forEach((s) => { m[s.studentId] = s.note; });
        setNotes(m);
        setStatuses(st);
        setBaseline(buildBaseline(false, {}, m, st));
        setSecPts({});
      }
      setGrid(data);
      setMoyenne(data.moyenne);
      setSaved(false);
      setError(null);
    }).catch(() => { if (alive) setGrid({ students: [], sections: [] }); });
    return () => { alive = false; };
  }, [ev.id]);

  if (!grid) return <Card><p style={{ color: "var(--ink-soft)", margin: 0 }}>Chargement des cotes…</p></Card>;

  const hasSections = grid.sections && grid.sections.length > 0;

  // Dirty check (notes/sections + statuses)
  const currentSnap = buildBaseline(hasSections, secPts, notes, statuses);
  const dirty = currentSnap !== baseline;

  // Stats affichées
  const rows = grid.students;
  let done = 0;
  let localMoy = null;
  if (hasSections) {
    const bareme = ev.bareme || grid.bareme || 1;
    const totals = rows.map((s) => {
      const st = statuses[s.studentId] || "note";
      // abs_nonjust counts as 0 (graded)
      if (st === "abs_nonjust") { done++; return 0; }
      if (st === "abs_just") return null; // not counted
      const pts = secPts[s.studentId] || {};
      const allNull = grid.sections.every((sec) => pts[sec.id] == null);
      if (allNull) return null;
      done++;
      return grid.sections.reduce((acc, sec) => acc + (Number(pts[sec.id]) || 0), 0);
    });
    const vals = totals.filter((v) => v != null);
    if (vals.length) localMoy = round1((vals.reduce((a, b) => a + b, 0) / vals.length / bareme) * 10);
  } else {
    rows.forEach((s) => {
      const st = statuses[s.studentId] || "note";
      if (st === "abs_nonjust") { done++; return; }
      if (st === "abs_just") return;
      if (notes[s.studentId] != null) done++;
    });
    const noteVals = rows.flatMap((s) => {
      const st = statuses[s.studentId] || "note";
      if (st === "abs_nonjust") return [0];
      if (st === "note" && notes[s.studentId] != null) return [notes[s.studentId]];
      return [];
    });
    if (noteVals.length) localMoy = round1((noteVals.reduce((a, b) => a + b, 0) / noteVals.length / ev.bareme) * 10);
  }

  function setNote(id, raw) {
    setNotes((n) => ({ ...n, [id]: raw === "" ? null : Math.min(ev.bareme, Math.max(0, Number(raw))) }));
    setSaved(false);
  }

  function setSecNote(studentId, sectionId, raw) {
    const sec = grid.sections.find((s) => s.id === sectionId);
    const cap = sec ? sec.pointsMax : Infinity;
    setSecPts((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [sectionId]: raw === "" ? null : Math.min(cap, Math.max(0, Number(raw))),
      },
    }));
    setSaved(false);
  }

  function setStatus(studentId, val) {
    setStatuses((prev) => ({ ...prev, [studentId]: val }));
    setSaved(false);
  }

  function rowTotal(studentId) {
    const pts = secPts[studentId] || {};
    const allNull = grid.sections.every((sec) => pts[sec.id] == null);
    if (allNull) return null;
    return grid.sections.reduce((acc, sec) => acc + (Number(pts[sec.id]) || 0), 0);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      let grades;
      if (hasSections) {
        grades = rows.map((s) => {
          const st = statuses[s.studentId] || "note";
          if (st !== "note") return { studentId: s.studentId, status: st };
          return {
            studentId: s.studentId,
            sections: grid.sections.map((sec) => ({
              sectionId: sec.id,
              points: secPts[s.studentId]?.[sec.id] ?? null,
            })),
          };
        });
      } else {
        grades = rows.map((s) => {
          const st = statuses[s.studentId] || "note";
          if (st !== "note") return { studentId: s.studentId, status: st };
          return { studentId: s.studentId, note: notes[s.studentId] ?? null };
        });
      }
      const res = await api(`/evaluations/${ev.id}/grades`, { method: "PUT", body: JSON.stringify({ grades }) });
      setBaseline(buildBaseline(hasSections, secPts, notes, statuses));
      setMoyenne(res.moyenne);
      setSaved(true);
    } catch (e) {
      setError(e.message || "Échec de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }

  const bareme = ev.bareme || grid.bareme || "?";

  return (
    <Card pad={false}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 18px", flexWrap: "wrap", gap: 10 }}>
        <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Encodage des cotes</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{done}/{rows.length} encodées</span>
          <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Moyenne&nbsp;: <b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{localMoy != null ? localMoy.toFixed(1) : (moyenne != null ? moyenne.toFixed(1) : "—")}/10</b></span>
        </div>
      </div>

      <div className="grade-scroll" style={{ maxHeight: 400, overflowX: hasSections ? "auto" : "visible", overflowY: "auto" }}>
        {hasSections ? (
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 500 }}>
            <thead>
              <tr style={{ borderTop: "1px solid var(--border)" }}>
                <th style={{ textAlign: "left", padding: "7px 18px", fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", background: "var(--surface-2)", width: 200 }}>Élève</th>
                <th style={{ textAlign: "center", padding: "7px 10px", fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", background: "var(--surface-2)", whiteSpace: "nowrap", width: 120 }}>Statut</th>
                {grid.sections.map((sec) => (
                  <th key={sec.id} style={{ textAlign: "center", padding: "7px 10px", fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", background: "var(--surface-2)", whiteSpace: "nowrap" }}>
                    {sec.titre}<br />
                    <span style={{ fontWeight: 500, fontSize: 11 }}>/{sec.pointsMax}</span>
                  </th>
                ))}
                <th style={{ textAlign: "center", padding: "7px 10px", fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", background: "var(--surface-2)", whiteSpace: "nowrap" }}>
                  Total<br /><span style={{ fontWeight: 500, fontSize: 11 }}>/{bareme}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const total = rowTotal(s.studentId);
                const st = statuses[s.studentId] || "note";
                const isAbs = st !== "note";
                return (
                  <tr key={s.studentId} style={{ borderTop: "1px solid var(--border)", background: isAbs ? "var(--surface-2)" : undefined }}>
                    <td style={{ padding: "8px 18px" }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <Avatar student={s} size={28} />
                        <span style={{ fontSize: 13, fontWeight: 600, color: isAbs ? "var(--ink-soft)" : "var(--ink)" }}>{s.prenom} {s.nom}</span>
                        {!isAbs && <IndiceAbsence indice={s.absenceIndice} />}
                      </span>
                    </td>
                    <td style={{ padding: "8px 10px", textAlign: "center" }}>
                      <StatusSelect value={st} onChange={(val) => setStatus(s.studentId, val)} disabled={!canWrite} />
                    </td>
                    {grid.sections.map((sec) => (
                      <td key={sec.id} style={{ padding: "8px 10px", textAlign: "center" }}>
                        {isAbs ? (
                          <AbsPill status={st} />
                        ) : (
                          <input
                            type="number"
                            value={secPts[s.studentId]?.[sec.id] ?? ""}
                            min={0}
                            max={sec.pointsMax}
                            step={0.5}
                            disabled={!canWrite}
                            onChange={(e) => setSecNote(s.studentId, sec.id, e.target.value)}
                            placeholder="—"
                            style={{ width: 58, textAlign: "center", border: "1px solid var(--border)", borderRadius: 9, padding: "6px 6px",
                              fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 13.5, color: "var(--ink)",
                              background: canWrite ? "var(--surface)" : "var(--surface-2)", outline: "none" }}
                          />
                        )}
                      </td>
                    ))}
                    <td style={{ padding: "8px 10px", textAlign: "center" }}>
                      {isAbs ? (
                        <AbsPill status={st} />
                      ) : (
                        <span style={{ fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 14, color: total != null ? "var(--ink)" : "var(--ink-soft)" }}>
                          {total != null ? total : "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          rows.map((s) => {
            const st = statuses[s.studentId] || "note";
            const isAbs = st !== "note";
            return (
              <div key={s.studentId} style={{ display: "grid", gridTemplateColumns: "1fr auto 130px", alignItems: "center", gap: 10,
                padding: "8px 18px", borderTop: "1px solid var(--border)", background: isAbs ? "var(--surface-2)" : undefined }}>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar student={s} size={30} />
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: isAbs ? "var(--ink-soft)" : "var(--ink)" }}>{s.prenom} {s.nom}</span>
                  {!isAbs && <IndiceAbsence indice={s.absenceIndice} />}
                </span>
                <StatusSelect value={st} onChange={(val) => setStatus(s.studentId, val)} disabled={!canWrite} />
                <span style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
                  {isAbs ? (
                    <AbsPill status={st} />
                  ) : (
                    <>
                      <input type="number" value={notes[s.studentId] ?? ""} min={0} max={ev.bareme} step={0.5} disabled={!canWrite}
                        onChange={(e) => setNote(s.studentId, e.target.value)}
                        placeholder="—"
                        style={{ width: 62, textAlign: "center", border: "1px solid var(--border)", borderRadius: 9, padding: "7px 8px",
                          fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 14, color: "var(--ink)",
                          background: canWrite ? "var(--surface)" : "var(--surface-2)", outline: "none" }} />
                      <span style={{ fontSize: 12.5, color: "var(--ink-soft)", width: 26, fontFamily: "var(--font-num)" }}>/{ev.bareme}</span>
                    </>
                  )}
                </span>
              </div>
            );
          })
        )}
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
