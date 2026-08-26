// AnswerKeyDrawer.jsx — Saisie du CORRIGÉ d'une évaluation (Phase 2).
// Le prof définit les questions + réponses attendues ; la correction
// (grade-evaluation côté serveur) s'en sert ensuite. Charge/sauve via
// GET/PUT /api/evaluations/:id/answer-key. Rien n'est noté automatiquement.
import { useEffect, useState } from "react";
import { Drawer, Btn, Icon, FormField, TextInput, SegTabs, inputStyle } from "../components.jsx";
import { api } from "../api.js";

const splitLines = (s) => String(s || "").split(/\n/).map((x) => x.trim()).filter(Boolean);
const splitList = (s) => String(s || "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

const blankQuestion = (type = "closed") => ({
  type,
  prompt: "",
  points: type === "open" ? 4 : 2,
  accepted: "", // une variante par ligne (closed)
  tolerance: 0.85,
  modelAnswer: "", // open
  keywords: "", // séparés par des virgules (open)
});

// Réponse API (désérialisée) -> état éditable du formulaire.
function fromApi(q) {
  return {
    type: q.type === "open" ? "open" : "closed",
    prompt: q.prompt || "",
    points: q.points ?? (q.type === "open" ? 4 : 2),
    accepted: Array.isArray(q.accepted) ? q.accepted.join("\n") : "",
    tolerance: q.tolerance ?? 0.85,
    modelAnswer: q.modelAnswer || "",
    keywords: Array.isArray(q.keywords) ? q.keywords.join(", ") : "",
  };
}

// État éditable -> charge utile API.
function toApi(q) {
  const points = Number(q.points) || 0;
  if (q.type === "open") {
    return { type: "open", prompt: q.prompt || "", points, modelAnswer: (q.modelAnswer || "").trim() || null, keywords: splitList(q.keywords) };
  }
  return { type: "closed", prompt: q.prompt || "", points, tolerance: Number(q.tolerance) || 0.85, accepted: splitLines(q.accepted) };
}

export function AnswerKeyDrawer({ open, ev, onClose }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !ev) return;
    setError(null);
    setLoading(true);
    api(`/evaluations/${ev.id}/answer-key`)
      .then((qs) => setQuestions(qs.length ? qs.map(fromApi) : [blankQuestion()]))
      .catch((e) => { setError(e.message || "Chargement impossible."); setQuestions([blankQuestion()]); })
      .finally(() => setLoading(false));
  }, [open, ev]);

  function update(i, patch) {
    setQuestions((prev) => prev.map((q, idx) => (idx === i ? { ...q, ...patch } : q)));
  }
  function addQuestion() {
    setQuestions((prev) => [...prev, blankQuestion()]);
  }
  function removeQuestion(i) {
    setQuestions((prev) => prev.filter((_, idx) => idx !== i));
  }

  function validate() {
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if ((Number(q.points) || 0) < 0) return `Question ${i + 1} : points invalide.`;
      if (q.type === "closed" && splitLines(q.accepted).length === 0) return `Question ${i + 1} (fermée) : au moins une réponse acceptée.`;
      if (q.type === "open" && !((q.modelAnswer || "").trim() || splitList(q.keywords).length)) {
        return `Question ${i + 1} (ouverte) : fournir une réponse de référence ou des mots-clés.`;
      }
    }
    return null;
  }

  async function save() {
    const msg = validate();
    if (msg) { setError(msg); return; }
    setSaving(true);
    setError(null);
    try {
      await api(`/evaluations/${ev.id}/answer-key`, { method: "PUT", body: JSON.stringify({ questions: questions.map(toApi) }) });
      onClose();
    } catch (e) {
      setError(e.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  const total = questions.reduce((s, q) => s + (Number(q.points) || 0), 0);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Corrigé de l'évaluation"
      sub={ev ? `${ev.titre} · barème /${ev.bareme}` : undefined}
      width={520}
      footer={
        <>
          {error && <span style={{ fontSize: 12.5, color: "oklch(0.55 0.16 25)", marginRight: "auto" }}>{error}</span>}
          {!error && <span style={{ fontSize: 12.5, color: "var(--ink-soft)", marginRight: "auto" }}>Total corrigé : {total} pt{total > 1 ? "s" : ""}</span>}
          <Btn kind="ghost" onClick={onClose}>Annuler</Btn>
          <Btn kind="primary" icon="check" onClick={save} disabled={saving || loading}>
            {saving ? "Enregistrement…" : "Enregistrer le corrigé"}
          </Btn>
        </>
      }
    >
      <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginBottom: 16, lineHeight: 1.5 }}>
        Définissez les questions et leurs réponses attendues. Les questions <b>fermées</b> sont corrigées
        automatiquement (réponse exacte ou proche). Les questions <b>ouvertes</b> reçoivent une note
        <b> proposée</b> (assistée localement), toujours à valider.
      </div>

      {loading ? (
        <p style={{ color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>
      ) : (
        <>
          {questions.map((q, i) => (
            <div key={i} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 14, marginBottom: 14, background: "var(--surface-2)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>Question {i + 1}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <SegTabs size="sm" value={q.type} onChange={(v) => update(i, { type: v })}
                    tabs={[{ v: "closed", label: "Fermée" }, { v: "open", label: "Ouverte" }]} />
                  <button title="Retirer" onClick={() => removeQuestion(i)}
                    style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8, width: 30, height: 30, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)" }}>
                    <Icon name="trash" size={14} stroke={2} />
                  </button>
                </div>
              </div>

              <FormField label="Énoncé (optionnel)">
                <TextInput value={q.prompt} onChange={(e) => update(i, { prompt: e.target.value })} placeholder="Ex. : Vertaal « het huis »" />
              </FormField>

              <FormField label="Points">
                <TextInput type="number" min={0} step={0.5} value={q.points} onChange={(e) => update(i, { points: e.target.value })} style={{ width: 100 }} />
              </FormField>

              {q.type === "closed" ? (
                <>
                  <FormField label="Réponses acceptées" hint="Une par ligne (variantes / synonymes).">
                    <textarea value={q.accepted} onChange={(e) => update(i, { accepted: e.target.value })} rows={3}
                      placeholder={"het huis\nhuis"} style={{ ...inputStyle, resize: "vertical", fontFamily: "var(--font-ui)" }} />
                  </FormField>
                  <FormField label="Tolérance fautes de frappe" hint="1 = strict ; 0.85 par défaut (tolère ~1 lettre sur 7).">
                    <TextInput type="number" min={0} max={1} step={0.05} value={q.tolerance} onChange={(e) => update(i, { tolerance: e.target.value })} style={{ width: 100 }} />
                  </FormField>
                </>
              ) : (
                <>
                  <FormField label="Réponse de référence (optionnel)" hint="Sert de repère au modèle local.">
                    <textarea value={q.modelAnswer} onChange={(e) => update(i, { modelAnswer: e.target.value })} rows={3}
                      placeholder="Ik ging naar zee in het weekend." style={{ ...inputStyle, resize: "vertical", fontFamily: "var(--font-ui)" }} />
                  </FormField>
                  <FormField label="Mots-clés attendus" hint="Séparés par des virgules. Servent de repli si le modèle local est absent.">
                    <TextInput value={q.keywords} onChange={(e) => update(i, { keywords: e.target.value })} placeholder="zee, weekend" />
                  </FormField>
                </>
              )}
            </div>
          ))}

          <Btn kind="soft" icon="plus" onClick={addQuestion}>Ajouter une question</Btn>
        </>
      )}
    </Drawer>
  );
}
