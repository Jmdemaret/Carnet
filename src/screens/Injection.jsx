// Injection.jsx — Injection des évaluations : lecture LOCALE des copies
// manuscrites (Ollama vision, RGPD) → rapprochement élève → cotes proposées.
// Rien n'est enregistré sans validation du prof. La classe + la période
// proviennent du sélecteur global (TopBar) via les props klass / period.
import { Fragment, useState, useEffect } from "react";
import { Avatar, Btn, Card, Icon, SectionTitle, SegTabs, FormField, TextInput, inputStyle } from "../components.jsx";
import { api } from "../api.js";

// Lit un fichier image et renvoie { filename, dataUrl, imageBase64 }.
// imageBase64 = contenu pur (sans le préfixe "data:image/...;base64,") car
// c'est ce qu'attend Ollama côté serveur.
function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const comma = dataUrl.indexOf(",");
      resolve({ filename: file.name, dataUrl, imageBase64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// État d'affichage d'une ligne, calculé à partir de l'assignation COURANTE
// (studentId actuel) et du statut d'origine renvoyé par le scan.
function rowState(r) {
  if (!r.include) return { c: "0", t: "Ignorée", muted: true };
  if (!r.studentId) return { c: "25", t: "À assigner" };
  if (r.status === "matched" && (r.matchScore ?? 0) >= 0.85) return { c: "150", t: "Fiable" };
  if (r.status === "error") return { c: "25", t: "Illisible" };
  return { c: "60", t: "À confirmer" };
}

export function ScreenInjection({ klass, period }) {
  const subjects = klass?.subjects || [];

  const [step, setStep] = useState(1); // 1 paramètres · 2 copies · 3 traitement · 4 validation

  // Étape 1 — métadonnées de l'évaluation
  const [subjectId, setSubjectId] = useState(null);
  const [titre, setTitre] = useState("");
  const [type, setType] = useState("form");
  const [date, setDate] = useState("");
  const [ponderation, setPonderation] = useState("10");
  const [bareme, setBareme] = useState("20");

  // Étape 2 — copies importées
  const [copies, setCopies] = useState([]); // [{filename, dataUrl, imageBase64}]

  // Étape 3/4 — traitement + résultats
  const [rows, setRows] = useState(null); // lignes éditables
  const [roster, setRoster] = useState([]); // élèves de la classe (réassignation)
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null); // { saved, ignored }

  // Matière par défaut = première de la classe
  useEffect(() => {
    if (subjects.length && subjectId == null) setSubjectId(subjects[0].id);
  }, [subjects, subjectId]);

  if (!klass) {
    return (
      <div className="screen" style={{ maxWidth: 980 }}>
        <SectionTitle sub="Importer des copies manuscrites et en extraire les cotes (lecture locale).">Injection des évaluations</SectionTitle>
        <Card style={{ textAlign: "center", padding: "40px 24px", color: "var(--ink-soft)" }}>
          Sélectionnez d'abord une classe dans la barre du haut.
        </Card>
      </div>
    );
  }

  function addFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    Promise.all(files.map(readAsBase64)).then((news) => setCopies((prev) => [...prev, ...news]));
  }
  function removeCopy(idx) {
    setCopies((prev) => prev.filter((_, i) => i !== idx));
  }

  async function launch() {
    setError(null);
    setStep(3);
    try {
      const payload = { copies: copies.map((c) => ({ filename: c.filename, imageBase64: c.imageBase64 })) };
      const res = await api(`/classes/${klass.id}/injection/scan`, { method: "POST", body: JSON.stringify(payload) });
      const students = await api(`/classes/${klass.id}/students?period=${period}`);
      setRoster(students.sort((a, b) => a.nom.localeCompare(b.nom)));
      setRows(
        res.rows.map((r) => ({
          ...r,
          include: r.status !== "error",
          studentId: r.studentId, // peut être null
          note: r.note, // peut être null
        }))
      );
      setStep(4);
    } catch (e) {
      setError(e.message || "Échec du traitement. Vérifiez qu'Ollama tourne (voir docs/INJECTION-SCAN.md).");
      setStep(2);
    }
  }

  function updateRow(idx, patch) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  // Élèves assignés à plusieurs copies (à corriger avant enregistrement)
  function duplicateIds(rs) {
    const count = new Map();
    for (const r of rs) if (r.include && r.studentId) count.set(r.studentId, (count.get(r.studentId) || 0) + 1);
    return new Set([...count.entries()].filter(([, n]) => n > 1).map(([id]) => id));
  }

  function validate() {
    if (!subjectId) return "Choisissez une matière.";
    if (!titre.trim()) return "Le titre de l'évaluation est obligatoire.";
    const b = Number(bareme);
    if (!b || b <= 0) return "Barème invalide.";
    const kept = rows.filter((r) => r.include && r.studentId);
    if (!kept.length) return "Assignez au moins une copie à un élève.";
    if (duplicateIds(rows).size) return "Un même élève est assigné à plusieurs copies — corrigez avant d'enregistrer.";
    for (const r of kept) {
      if (r.note != null && r.note !== "") {
        const n = Number(r.note);
        if (Number.isNaN(n) || n < 0 || n > b) return `Cote hors barème (0…${b}) pour « ${r.rawName || r.filename} ».`;
      }
    }
    return null;
  }

  async function commit() {
    const msg = validate();
    if (msg) { setError(msg); return; }
    setSaving(true);
    setError(null);
    try {
      const ev = await api(`/classes/${klass.id}/evaluations`, {
        method: "POST",
        body: JSON.stringify({
          subjectId,
          periodCode: period,
          titre: titre.trim(),
          type,
          date: date.trim(),
          ponderation: Number(ponderation),
          bareme: Number(bareme),
        }),
      });
      const kept = rows.filter((r) => r.include && r.studentId);
      const grades = kept.map((r) => ({
        studentId: r.studentId,
        note: r.note == null || r.note === "" ? null : Number(r.note),
      }));
      await api(`/evaluations/${ev.id}/grades`, { method: "PUT", body: JSON.stringify({ grades }) });
      const ignored = rows.filter((r) => !r.include || !r.studentId).length;
      setDone({ saved: grades.length, ignored, evalId: ev.id });
    } catch (e) {
      setError(e.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  function restart() {
    setStep(1);
    setCopies([]);
    setRows(null);
    setRoster([]);
    setError(null);
    setDone(null);
    setTitre("");
    setDate("");
  }

  const steps = [["1", "Paramètres"], ["2", "Copies des élèves"], ["3", "Traitement"], ["4", "Validation"]];
  const subjName = subjects.find((s) => s.id === subjectId)?.nom;

  return (
    <div className="screen" style={{ maxWidth: 980 }}>
      <SectionTitle sub={`Classe ${klass.nom} · période ${period} — lecture locale des copies manuscrites, cotes proposées à valider.`}>
        Injection des évaluations
      </SectionTitle>

      {/* Stepper */}
      <div style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: "var(--gap)", flexWrap: "wrap" }}>
        {steps.map(([n, lab], i) => {
          const done2 = +n < step, cur = +n === step;
          return (
            <Fragment key={n}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span style={{ width: 28, height: 28, borderRadius: "50%", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, flex: "none",
                  background: done2 ? "var(--primary)" : cur ? "var(--primary-soft)" : "var(--surface-2)",
                  color: done2 ? "var(--on-primary)" : cur ? "var(--primary-ink)" : "var(--ink-soft)" }}>
                  {done2 ? <Icon name="check" size={15} stroke={2.5} /> : n}
                </span>
                <span style={{ fontSize: 13, fontWeight: cur ? 700 : 600, color: cur ? "var(--ink)" : "var(--ink-soft)" }}>{lab}</span>
              </div>
              {i < steps.length - 1 && <div style={{ flex: 1, minWidth: 24, height: 2, background: "var(--border)", margin: "0 12px" }} />}
            </Fragment>
          );
        })}
      </div>

      {/* Bandeau honnêteté */}
      <Card style={{ marginBottom: "var(--gap)", display: "flex", gap: 12, alignItems: "flex-start", borderColor: "oklch(0.88 0.05 60)", background: "oklch(0.99 0.02 75)" }}>
        <span style={{ color: "oklch(0.6 0.13 60)", marginTop: 1 }}><Icon name="alert" size={18} stroke={2} /></span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>Fiabilité de l'extraction</div>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0", lineHeight: 1.5 }}>
            La lecture des <b>copies manuscrites</b> donne un résultat <b>indicatif, à vérifier ligne par ligne</b>. Aucune cote n'est enregistrée sans votre validation. Le traitement reste <b>local</b> (aucune donnée ne quitte la machine).
          </p>
        </div>
      </Card>

      {error && step !== 4 && (
        <Card style={{ marginBottom: "var(--gap)", borderColor: "oklch(0.8 0.1 25)", background: "oklch(0.98 0.02 25)", color: "oklch(0.45 0.16 25)", fontSize: 13 }}>
          {error}
        </Card>
      )}

      {/* Étape 1 — paramètres de l'évaluation */}
      {step === 1 && (
        <Card>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 18px" }}>
            <FormField label="Matière">
              <select value={subjectId ?? ""} onChange={(e) => setSubjectId(Number(e.target.value))} style={inputStyle}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
              </select>
            </FormField>
            <FormField label="Type">
              <SegTabs tabs={[{ v: "form", label: "Formatif" }, { v: "cert", label: "Certificatif" }]} value={type} onChange={setType} size="sm" />
            </FormField>
            <FormField label="Titre">
              <TextInput value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ex. : Interrogation woordenschat ch. 3" />
            </FormField>
            <FormField label="Date (JJ/MM)">
              <TextInput value={date} onChange={(e) => setDate(e.target.value)} placeholder="Ex. : 15/03" style={{ width: 120 }} />
            </FormField>
            <FormField label="Pondération (%)" hint="Part de cette évaluation dans la moyenne de la période.">
              <TextInput type="number" value={ponderation} onChange={(e) => setPonderation(e.target.value)} min={0} max={100} step={1} style={{ width: 100 }} />
            </FormField>
            <FormField label="Barème (points)" hint="Total sur lequel les copies sont notées.">
              <TextInput type="number" value={bareme} onChange={(e) => setBareme(e.target.value)} min={1} step={1} style={{ width: 100 }} />
            </FormField>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
            <Btn kind="primary" icon="arrow" onClick={() => { setError(null); setStep(2); }}
              disabled={!subjectId || !titre.trim()}>Étape suivante</Btn>
          </div>
        </Card>
      )}

      {/* Étape 2 — copies */}
      {step === 2 && (
        <Card>
          <label style={{ display: "block", width: "100%", border: `1.5px dashed ${copies.length ? "var(--primary)" : "var(--border)"}`, borderRadius: 14,
            padding: "34px 24px", background: copies.length ? "var(--primary-soft)" : "var(--surface-2)", cursor: "pointer", textAlign: "center", transition: "all .15s" }}>
            <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <div style={{ width: 50, height: 50, borderRadius: 13, background: "var(--surface)", color: copies.length ? "var(--primary)" : "var(--ink-soft)", display: "grid", placeItems: "center", margin: "0 auto 13px", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
              <Icon name={copies.length ? "check" : "scan"} size={24} stroke={2} />
            </div>
            <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--ink)" }}>
              {copies.length ? `${copies.length} copie${copies.length > 1 ? "s" : ""} importée${copies.length > 1 ? "s" : ""}` : "Cliquez pour choisir les copies (images)"}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 4 }}>JPG / PNG · une copie par image · jusqu'à 60</div>
          </label>

          {copies.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
              {copies.map((c, i) => (
                <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "5px 9px", borderRadius: 9, background: "var(--surface-2)", border: "1px solid var(--border)", fontSize: 12.5 }}>
                  <Icon name="doc" size={13} stroke={2} />
                  <span style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.filename}</span>
                  <button onClick={() => removeCopy(i)} style={{ border: "none", background: "none", cursor: "pointer", color: "var(--ink-soft)", display: "grid", placeItems: "center" }} title="Retirer">
                    <Icon name="close" size={13} stroke={2} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
            <Btn kind="quiet" onClick={() => setStep(1)}>Retour</Btn>
            <Btn kind="ai" icon="sparkle" onClick={launch} disabled={!copies.length}>Lancer la lecture</Btn>
          </div>
        </Card>
      )}

      {/* Étape 3 — traitement */}
      {step === 3 && (
        <Card style={{ textAlign: "center", padding: "44px 24px" }}>
          <div className="spinner" style={{ width: 34, height: 34, border: "3.5px solid var(--ai-border)", borderTopColor: "var(--ai-ink)", borderRadius: "50%", margin: "0 auto 16px", animation: "spin .8s linear infinite" }} />
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>Lecture des copies en cours…</div>
          <div style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 5 }}>
            {copies.length} copie{copies.length > 1 ? "s" : ""} · traitement local (peut prendre un moment sans GPU)
          </div>
        </Card>
      )}

      {/* Étape 4 — validation */}
      {step === 4 && rows && (
        <ValidationTable
          rows={rows}
          roster={roster}
          bareme={Number(bareme)}
          subjName={subjName}
          titre={titre}
          dupes={duplicateIds(rows)}
          error={error}
          saving={saving}
          done={done}
          onUpdate={updateRow}
          onCommit={commit}
          onRestart={restart}
        />
      )}
    </div>
  );
}

function ValidationTable({ rows, roster, bareme, subjName, titre, dupes, error, saving, done, onUpdate, onCommit, onRestart }) {
  if (done) {
    return (
      <Card style={{ textAlign: "center", padding: "40px 24px" }}>
        <div style={{ width: 52, height: 52, borderRadius: "50%", background: "oklch(0.95 0.05 150)", color: "oklch(0.5 0.13 150)", display: "grid", placeItems: "center", margin: "0 auto 14px" }}>
          <Icon name="check" size={26} stroke={2.5} />
        </div>
        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>Évaluation enregistrée</div>
        <p style={{ fontSize: 13.5, color: "var(--ink-soft)", margin: "6px 0 18px" }}>
          {done.saved} cote{done.saved > 1 ? "s" : ""} enregistrée{done.saved > 1 ? "s" : ""}
          {done.ignored > 0 ? ` · ${done.ignored} copie(s) ignorée(s) (non assignées).` : "."}
        </p>
        <Btn kind="primary" icon="plus" onClick={onRestart}>Nouvelle injection</Btn>
      </Card>
    );
  }

  const aVerif = rows.filter((r) => r.include && rowState(r).t !== "Fiable").length;

  return (
    <Card pad={false}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Cotes proposées — à valider</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>
            {titre ? `${titre} · ` : ""}{subjName ? `${subjName} · ` : ""}barème /{bareme} · {rows.length} copie{rows.length > 1 ? "s" : ""}
            {aVerif === 0 ? " · toutes prêtes" : ` · ${aVerif} à vérifier`}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn kind="quiet" size="sm" onClick={onRestart}>Recommencer</Btn>
          <Btn kind="primary" size="sm" icon="check" onClick={onCommit} disabled={saving}>
            {saving ? "Enregistrement…" : "Valider & enregistrer"}
          </Btn>
        </div>
      </div>

      {(error || dupes.size > 0) && (
        <div style={{ margin: "0 18px 10px", padding: "9px 12px", borderRadius: 9, fontSize: 12.5, color: "oklch(0.45 0.16 25)", background: "oklch(0.97 0.03 25)", border: "1px solid oklch(0.85 0.08 25)" }}>
          {error || "Un même élève est assigné à plusieurs copies — corrigez les lignes en rouge."}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.6fr) 96px 130px 40px", padding: "0 18px 8px", fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
        <span>Nom lu</span><span>Élève</span><span style={{ textAlign: "center" }}>Cote</span><span style={{ textAlign: "center" }}>État</span><span />
      </div>

      {rows.map((r, idx) => {
        const st = rowState(r);
        const isDupe = r.include && r.studentId && dupes.has(r.studentId);
        return (
          <div key={idx} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.6fr) 96px 130px 40px", alignItems: "center", gap: 8, padding: "9px 18px", borderTop: "1px solid var(--border)",
            opacity: r.include ? 1 : 0.5, background: isDupe ? "oklch(0.97 0.03 25)" : st.t === "À assigner" ? "oklch(0.985 0.02 25)" : "transparent" }}>
            {/* Nom lu sur la copie */}
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.rawName || "—"}</span>
              <span style={{ display: "block", fontSize: 11.5, color: "var(--ink-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.filename}>{r.filename}</span>
            </span>

            {/* Élève assigné */}
            <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              {r.studentId && <Avatar student={roster.find((s) => s.id === r.studentId) || { id: r.studentId, prenom: "", nom: "" }} size={26} />}
              <select value={r.studentId ?? ""} onChange={(e) => onUpdate(idx, { studentId: e.target.value ? Number(e.target.value) : null })}
                style={{ ...inputStyle, padding: "7px 10px", borderColor: isDupe ? "oklch(0.7 0.15 25)" : !r.studentId ? "oklch(0.8 0.1 40)" : "var(--border)" }}>
                <option value="">— non assigné —</option>
                {roster.map((s) => <option key={s.id} value={s.id}>{s.prenom} {s.nom}</option>)}
              </select>
            </span>

            {/* Cote éditable */}
            <span style={{ display: "flex", justifyContent: "center" }}>
              <input type="number" min={0} max={bareme} step={0.5}
                value={r.note ?? ""} onChange={(e) => onUpdate(idx, { note: e.target.value })}
                placeholder="—"
                style={{ width: 70, textAlign: "center", border: `1px solid ${r.note == null || r.note === "" ? "oklch(0.8 0.1 40)" : "var(--border)"}`, borderRadius: 8, padding: "6px 6px", fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 13.5, color: "var(--ink)", background: "var(--surface)", outline: "none" }} />
            </span>

            {/* État */}
            <span style={{ display: "flex", justifyContent: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999,
                color: st.muted ? "var(--ink-soft)" : `oklch(0.45 0.12 ${st.c})`, background: st.muted ? "var(--surface-2)" : `oklch(0.95 0.04 ${st.c})` }}>
                {!st.muted && <span style={{ width: 6, height: 6, borderRadius: "50%", background: `oklch(0.58 0.14 ${st.c})` }} />}{st.t}
              </span>
            </span>

            {/* Inclure / exclure */}
            <span style={{ display: "flex", justifyContent: "center" }}>
              <button onClick={() => onUpdate(idx, { include: !r.include })} title={r.include ? "Exclure cette copie" : "Réinclure"}
                style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8, width: 30, height: 30, display: "grid", placeItems: "center", cursor: "pointer", color: r.include ? "var(--ink-soft)" : "oklch(0.55 0.14 150)" }}>
                <Icon name={r.include ? "trash" : "plus"} size={14} stroke={2} />
              </button>
            </span>
          </div>
        );
      })}
    </Card>
  );
}
