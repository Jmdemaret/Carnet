// AdminSections.jsx — Sections Administration : Classes, Référentiel, Motifs, Profils, Utilisateurs.
import { useEffect, useState } from "react";
import { Btn, Card, Drawer, FormField, Icon, SegTabs, SubjectChip, SubjectDot, Switch, TextInput, iconBtn, inputStyle } from "../components.jsx";
import { ROLES, subjColor, subjSoft } from "../data.js";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

function staffInitials(nom) { return nom.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase(); }

/* ============ Classes & cours ============ */
export function AdminClasses() {
  const canWrite = useAuth().user?.isAdmin;
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [add, setAdd] = useState(false);
  const [draft, setDraft] = useState({ nom: "", niveau: "3e" });
  const [saving, setSaving] = useState(false);
  const [rosterClass, setRosterClass] = useState(null); // class object for roster drawer
  const [delClass, setDelClass] = useState(null);
  const [delText, setDelText] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function deleteClass() {
    if (!canWrite || !delClass) return;
    setDeleting(true); setError(null);
    try {
      await api(`/admin/classes/${delClass.id}`, { method: "DELETE" });
      setDelClass(null); setDelText("");
      await loadClasses();
    } catch (e) { setError(e.message); } finally { setDeleting(false); }
  }

  function loadClasses() {
    return api("/admin/classes")
      .then((data) => setClasses(data))
      .catch((e) => setError(e.message));
  }

  useEffect(() => {
    loadClasses().finally(() => setLoading(false));
  }, []);

  async function save() {
    if (!canWrite) return;
    setSaving(true);
    setError(null);
    try {
      await api("/admin/classes", {
        method: "POST",
        body: JSON.stringify({ nom: draft.nom, niveau: draft.niveau, anneeScolaire: "2025-2026" }),
      });
      await loadClasses();
      setAdd(false);
      setDraft({ nom: "", niveau: "3e" });
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div>
          <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Classes & cours</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>{classes.filter((c) => c.active).length} classes actives · année 2025-2026</p>
        </div>
        {canWrite
          ? <Btn kind="primary" size="sm" icon="plus" onClick={() => setAdd(true)}>Nouvelle classe</Btn>
          : <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
      </div>
      {error && <div style={{ marginBottom: 10, color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
      {loading && <p style={{ color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: "var(--gap)" }}>
        {classes.map((c) => {
          const isOpen = open === c.id;
          return (
            <Card key={c.id} style={{ opacity: c.active ? 1 : 0.55 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 12 }}>
                <span style={{ width: 42, height: 42, borderRadius: 12, background: "var(--primary-soft)", color: "var(--primary-ink)", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 15, fontFamily: "var(--font-display)", flex: "none" }}>{c.nom.replace(/\s/g, "")}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 15.5, color: "var(--ink)" }}>{c.nom}</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Titulaire&nbsp;: {c.titulaire || "—"}</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 16, fontSize: 13, marginBottom: 12 }}>
                <span style={{ color: "var(--ink-soft)" }}>Effectif&nbsp;<b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{c.effectif ?? 0}</b></span>
                <span style={{ color: "var(--ink-soft)" }}>Cours&nbsp;<b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{(c.subjects || []).length}</b></span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(c.subjects || []).length > 0 && (
                  <button onClick={() => setOpen(isOpen ? null : c.id)} className="btn" style={{ display: "flex", alignItems: "center", gap: 6, border: "none", background: "transparent", color: "var(--primary-ink)", fontWeight: 600, fontSize: 13, cursor: "pointer", padding: 0, fontFamily: "var(--font-ui)" }}>
                    <Icon name={isOpen ? "chevD" : "chevR"} size={14} stroke={2.2} />{isOpen ? "Masquer" : "Voir les cours"}
                  </button>
                )}
                {canWrite && (
                  <button onClick={() => setRosterClass(c)} className="btn" style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--ink-soft)", fontWeight: 600, fontSize: 12.5, cursor: "pointer", padding: "5px 10px", borderRadius: 8, fontFamily: "var(--font-ui)" }}>
                    <Icon name="students" size={13} stroke={1.8} />Gérer les élèves
                  </button>
                )}
                {canWrite && (
                  <button onClick={() => { setDelClass(c); setDelText(""); }} className="btn" title="Supprimer la classe" style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid oklch(0.86 0.06 25)", background: "oklch(0.98 0.02 25)", color: "oklch(0.52 0.16 25)", fontWeight: 600, fontSize: 12.5, cursor: "pointer", padding: "5px 10px", borderRadius: 8, fontFamily: "var(--font-ui)" }}>
                    <Icon name="trash" size={13} />Supprimer
                  </button>
                )}
              </div>
              {isOpen && (c.subjects || []).length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 11, paddingTop: 11, borderTop: "1px solid var(--border)" }}>
                  {(c.subjects || []).map((s) => (
                    <span key={s.id} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, padding: "3px 9px", borderRadius: 999, background: subjSoft(s.hue ?? 200), color: subjColor(s.hue ?? 200, 0.38, 0.12) }}>
                      <SubjectDot sub={{ hue: s.hue ?? 200 }} size={7} />{s.nom}
                    </span>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Nouvelle classe drawer */}
      <Drawer open={add} onClose={() => setAdd(false)} title="Nouvelle classe"
        footer={<><Btn kind="quiet" onClick={() => setAdd(false)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save} disabled={saving}>{saving ? "…" : "Créer"}</Btn></>}>
        <FormField label="Nom de la classe"><TextInput value={draft.nom} placeholder="ex. 3e C" onChange={(e) => setDraft({ ...draft, nom: e.target.value })} /></FormField>
        <FormField label="Niveau"><SegTabs value={draft.niveau} onChange={(v) => setDraft({ ...draft, niveau: v })} tabs={["3e", "4e", "5e", "6e"]} /></FormField>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Les élèves et les cours pourront être ajoutés après la création.</p>
      </Drawer>

      {/* Roster drawer */}
      {rosterClass && (
        <RosterDrawer
          klass={rosterClass}
          onClose={() => { setRosterClass(null); loadClasses(); }}
        />
      )}

      {/* Confirmation de suppression (saisie du nom obligatoire) */}
      <Drawer open={!!delClass} onClose={() => { setDelClass(null); setDelText(""); }} title="Supprimer la classe" sub={delClass ? delClass.nom : ""}
        footer={<>
          <Btn kind="quiet" onClick={() => { setDelClass(null); setDelText(""); }}>Annuler</Btn>
          <Btn kind="primary" icon="trash" onClick={deleteClass} disabled={deleting || delText.trim() !== (delClass?.nom || "")}>{deleting ? "Suppression…" : "Supprimer définitivement"}</Btn>
        </>}>
        {delClass && (
          <div>
            <p style={{ fontSize: 14, color: "var(--ink)", margin: "0 0 10px" }}>
              Cette action <b>efface définitivement</b> la classe « <b>{delClass.nom}</b> » et <b>toutes ses données</b> : {delClass.effectif ?? 0} élève(s), leurs cotes, évaluations, séances et notes de comportement. <b style={{ color: "oklch(0.52 0.16 25)" }}>Irréversible.</b>
            </p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "0 0 8px" }}>Pour confirmer, tape le nom exact de la classe :</p>
            <TextInput value={delText} placeholder={delClass.nom} onChange={(e) => setDelText(e.target.value)} />
          </div>
        )}
      </Drawer>
    </div>
  );
}

/* ============ Roster Drawer ============ */
function RosterDrawer({ klass, onClose }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [addPrenom, setAddPrenom] = useState("");
  const [addNom, setAddNom] = useState("");
  const [adding, setAdding] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkMsg, setBulkMsg] = useState(null);
  const [importing, setImporting] = useState(false);
  const [troublesCat, setTroublesCat] = useState([]);
  const [stylesCat, setStylesCat] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [savingStudent, setSavingStudent] = useState(false);

  function loadStudents() {
    setLoading(true);
    return api(`/classes/${klass.id}/students?period=P2`)
      .then((data) => setStudents(data))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadStudents(); }, [klass.id]);
  useEffect(() => {
    Promise.all([api("/admin/troubles"), api("/admin/styles")])
      .then(([t, s]) => { setTroublesCat(t); setStylesCat(s); })
      .catch(() => {});
  }, []);

  async function putStudent(id, body) {
    setSavingStudent(true); setError(null);
    try { await api(`/admin/students/${id}`, { method: "PUT", body: JSON.stringify(body) }); await loadStudents(); }
    catch (e) { setError(e.message); } finally { setSavingStudent(false); }
  }
  function toggleStudentTrouble(s, code) {
    const next = new Set(s.amenagements || []);
    if (next.has(code)) next.delete(code); else next.add(code);
    putStudent(s.id, { troubles: [...next] });
  }

  async function addStudent() {
    if (!addPrenom.trim() || !addNom.trim()) return;
    setAdding(true);
    setError(null);
    try {
      await api(`/admin/classes/${klass.id}/students`, {
        method: "POST",
        body: JSON.stringify({ prenom: addPrenom.trim(), nom: addNom.trim() }),
      });
      setAddPrenom("");
      setAddNom("");
      await loadStudents();
    } catch (e) {
      setError(e.message);
    } finally {
      setAdding(false);
    }
  }

  async function deleteStudent(s) {
    if (!window.confirm(`Supprimer ${s.prenom} ${s.nom} ?`)) return;
    setError(null);
    try {
      await api(`/admin/students/${s.id}`, { method: "DELETE" });
      await loadStudents();
    } catch (e) {
      setError(e.message);
    }
  }

  async function importBulk() {
    if (!bulkText.trim()) return;
    setImporting(true);
    setBulkMsg(null);
    setError(null);
    try {
      const result = await api(`/admin/classes/${klass.id}/students/bulk`, {
        method: "POST",
        body: JSON.stringify({ text: bulkText }),
      });
      setBulkMsg(`${(result.created || []).length} élève(s) importé(s).`);
      setBulkText("");
      await loadStudents();
    } catch (e) {
      setError(e.message);
    } finally {
      setImporting(false);
    }
  }

  return (
    <Drawer open title={`Élèves — ${klass.nom}`} onClose={onClose}
      footer={<Btn kind="quiet" onClick={onClose}>Fermer</Btn>}>

      {error && <div style={{ marginBottom: 10, color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}

      {/* Student list */}
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 8 }}>
          {loading ? "Chargement…" : `${students.length} élève(s)`}
        </div>
        {!loading && students.length === 0 && (
          <p style={{ fontSize: 13.5, color: "var(--ink-soft)", margin: 0 }}>Aucun élève dans cette classe.</p>
        )}
        {students.map((s) => (
          <div key={s.id} style={{ borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0" }}>
              <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{s.prenom} {s.nom}</span>
              {(s.amenagements || []).length > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: "oklch(0.42 0.13 300)", background: "oklch(0.95 0.04 300)", padding: "2px 7px", borderRadius: 999 }}>{(s.amenagements || []).length} aménag.</span>}
              {s.style && <span style={{ fontSize: 11.5, color: "var(--ink-soft)", fontStyle: "italic" }}>{s.style}</span>}
              <button onClick={() => setEditingId(editingId === s.id ? null : s.id)} className="btn" style={iconBtn} title="Profil & aménagements">
                <Icon name="edit" size={14} />
              </button>
              <button onClick={() => deleteStudent(s)} className="btn" style={{ ...iconBtn, color: "oklch(0.52 0.16 25)" }}>
                <Icon name="trash" size={14} />
              </button>
            </div>
            {editingId === s.id && (
              <div style={{ padding: "2px 0 14px 2px", display: "flex", flexDirection: "column", gap: 11 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-soft)", width: 64 }}>Profil</span>
                  <select value={s.style || ""} disabled={savingStudent} onChange={(e) => putStudent(s.id, { style: e.target.value })}
                    style={{ fontFamily: "var(--font-ui)", fontSize: 13.5, padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)" }}>
                    <option value="">— Non défini —</option>
                    {stylesCat.map((st) => <option key={st.id} value={st.label}>{st.label}</option>)}
                    {s.style && !stylesCat.some((st) => st.label === s.style) && <option value={s.style}>{s.style}</option>}
                  </select>
                </div>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-soft)", marginBottom: 6 }}>Aménagements (cliquez pour activer)</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {troublesCat.map((t) => {
                      const on = (s.amenagements || []).includes(t.code);
                      return (
                        <button key={t.code} onClick={() => toggleStudentTrouble(s, t.code)} disabled={savingStudent}
                          style={{ fontSize: 12, fontWeight: 600, padding: "5px 10px", borderRadius: 999, cursor: "pointer", fontFamily: "var(--font-ui)",
                            border: on ? "1px solid oklch(0.7 0.1 300)" : "1px solid var(--border)",
                            background: on ? "oklch(0.95 0.04 300)" : "var(--surface)", color: on ? "oklch(0.4 0.13 300)" : "var(--ink-soft)" }}>
                          {on ? "✓ " : ""}{t.label}
                        </button>
                      );
                    })}
                    {troublesCat.length === 0 && <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Chargement…</span>}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add one student */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 8 }}>Ajouter un élève</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <TextInput value={addPrenom} placeholder="Prénom" onChange={(e) => setAddPrenom(e.target.value)}
            style={{ flex: "1 1 120px" }}
            onKeyDown={(e) => e.key === "Enter" && addStudent()} />
          <TextInput value={addNom} placeholder="Nom" onChange={(e) => setAddNom(e.target.value)}
            style={{ flex: "1 1 120px" }}
            onKeyDown={(e) => e.key === "Enter" && addStudent()} />
          <Btn kind="primary" size="sm" icon="plus" onClick={addStudent} disabled={adding}>
            {adding ? "…" : "Ajouter"}
          </Btn>
        </div>
      </div>

      {/* Bulk import */}
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Coller une liste</div>
        <p style={{ fontSize: 12, color: "var(--ink-soft)", margin: "0 0 8px" }}>Une ligne par élève : « Nom, Prénom » ou « Prénom Nom ».</p>
        <textarea
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={"Dupont, Marie\nMartin Jean\n…"}
          rows={5}
          style={{ ...inputStyle, width: "100%", resize: "vertical", fontSize: 13, fontFamily: "var(--font-num)", marginBottom: 8 }}
        />
        {bulkMsg && <p style={{ fontSize: 13, color: "oklch(0.52 0.13 150)", margin: "0 0 8px" }}>{bulkMsg}</p>}
        <Btn kind="soft" size="sm" onClick={importBulk} disabled={importing || !bulkText.trim()}>
          {importing ? "Import…" : "Importer"}
        </Btn>
      </div>
    </Drawer>
  );
}

/* ============ Référentiel de compétences ============ */
export function AdminReferentiel() {
  const canWrite = useAuth().user?.isAdmin;
  const [subjects, setSubjects] = useState([]);
  const [subId, setSubId] = useState(null);
  const [comps, setComps] = useState([]);
  const [loadingSubs, setLoadingSubs] = useState(true);
  const [loadingComps, setLoadingComps] = useState(false);
  const [error, setError] = useState(null);
  const [add, setAdd] = useState(false);
  const [draft, setDraft] = useState({ domaine: "", niveau: "", comp: "" });
  const [saving, setSaving] = useState(false);
  const [bulk, setBulk] = useState("");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    api("/admin/subjects")
      .then((data) => {
        setSubjects(data);
        if (data.length > 0) setSubId(data[0].id);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoadingSubs(false));
  }, []);

  useEffect(() => {
    if (subId == null) return;
    setLoadingComps(true);
    setComps([]);
    api(`/admin/competencies?subjectId=${subId}`)
      .then((data) => setComps(data))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingComps(false));
  }, [subId]);

  async function saveComp() {
    if (!canWrite) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api("/admin/competencies", {
        method: "POST",
        body: JSON.stringify({ subjectId: subId, domaine: draft.domaine, niveau: draft.niveau, theme: draft.domaine || "Général", comp: draft.comp }),
      });
      setComps((c) => [...c, created]);
      setAdd(false);
      setDraft({ domaine: "", niveau: "", comp: "" });
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function importBulk() {
    if (!canWrite || !bulk.trim()) return;
    setImporting(true); setError(null);
    try {
      const res = await api("/admin/competencies/bulk", { method: "POST", body: JSON.stringify({ subjectId: subId, text: bulk }) });
      setComps((c) => [...c, ...(res.created || [])]);
      setBulk("");
    } catch (e) { setError(e.message); } finally { setImporting(false); }
  }

  async function remove(comp) {
    if (!canWrite) return;
    try {
      await api(`/admin/competencies/${comp.id}`, { method: "DELETE" });
      setComps((c) => c.filter((x) => x.id !== comp.id));
    } catch (e) {
      setError(e.message);
    }
  }

  const activeSub = subjects.find((s) => s.id === subId);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
        <div>
          <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Référentiel de compétences</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>Socles encodés par matière — alimentent le module Programme.</p>
        </div>
        {canWrite
          ? <Btn kind="primary" size="sm" icon="plus" onClick={() => setAdd(true)}>Ajouter une compétence</Btn>
          : <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
      </div>
      {error && <div style={{ marginBottom: 10, color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
      {loadingSubs && <p style={{ color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {subjects.map((s) => (
          <button key={s.id} onClick={() => setSubId(s.id)} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer" }}>
            <SubjectChip sub={s} active={s.id === subId} />
          </button>
        ))}
      </div>
      <Card pad={false}>
        {loadingComps && <p style={{ padding: "18px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
        {comps.map((t, i) => (
          <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 13, padding: "12px 18px", borderTop: i ? "1px solid var(--border)" : "none" }}>
            <span style={{ width: 24, height: 24, borderRadius: 7, flex: "none", display: "grid", placeItems: "center", background: "var(--surface-2)", color: "var(--ink-soft)", fontSize: 12, fontWeight: 700, fontFamily: "var(--font-num)" }}>{i + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{t.comp}</div>
              {(t.domaine || t.niveau) && <div style={{ fontSize: 12, color: "var(--ink-soft)" }}>{[t.domaine, t.niveau].filter(Boolean).join(" · ")}</div>}
            </div>
            {canWrite && <button onClick={() => remove(t)} className="btn" style={iconBtn}><Icon name="trash" size={15} /></button>}
          </div>
        ))}
        {!loadingComps && comps.length === 0 && <p style={{ padding: "18px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Aucune compétence encodée pour cette matière.</p>}
      </Card>

      {canWrite && (
        <Card style={{ marginTop: "var(--gap)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Importer le programme (collage)</div>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>Une ligne par compétence : <b>Domaine | Niveau | Attendu</b> (ex. « Écouter | P3 | Comprendre des consignes simples »). Le domaine et le niveau sont optionnels.</p>
          <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={6}
            placeholder={"Écouter | P3 | Comprendre des consignes de classe simples\nLire | P4 | Comprendre un court texte illustré"}
            style={{ ...inputStyle, width: "100%", resize: "vertical", fontSize: 13, marginBottom: 8 }} />
          <Btn kind="soft" size="sm" icon="plus" onClick={importBulk} disabled={importing || !bulk.trim()}>{importing ? "Import…" : "Importer"}</Btn>
        </Card>
      )}

      <Drawer open={add} onClose={() => setAdd(false)} title="Nouvelle compétence" sub={activeSub ? activeSub.nom : ""}
        footer={<><Btn kind="quiet" onClick={() => setAdd(false)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={saveComp} disabled={saving || !draft.comp.trim()}>{saving ? "…" : "Ajouter"}</Btn></>}>
        <FormField label="Domaine" hint="Activité langagière (langues).">
          <select value={draft.domaine} onChange={(e) => setDraft({ ...draft, domaine: e.target.value })} style={{ fontFamily: "var(--font-ui)", fontSize: 14, padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)", width: "100%" }}>
            <option value="">—</option>
            {["Écouter", "Lire", "Parler", "Écrire"].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </FormField>
        <FormField label="Niveau">
          <select value={draft.niveau} onChange={(e) => setDraft({ ...draft, niveau: e.target.value })} style={{ fontFamily: "var(--font-ui)", fontSize: 14, padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)", width: 120 }}>
            <option value="">—</option>
            {["P3", "P4", "P5", "P6"].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </FormField>
        <FormField label="Attendu / compétence" hint="Ce que l'élève doit être capable de faire."><TextInput value={draft.comp} placeholder="Comprendre des consignes de classe simples" onChange={(e) => setDraft({ ...draft, comp: e.target.value })} /></FormField>
      </Drawer>
    </div>
  );
}

/* ============ Motifs de comportement ============ */
export function AdminMotifs() {
  const canWrite = useAuth().user?.isAdmin;
  const [motifs, setMotifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const blocks = [{ k: "pos", t: "Positifs", c: "150" }, { k: "neg", t: "À corriger", c: "25" }, { k: "neutre", t: "Neutres / info", c: "230" }];
  const [adding, setAdding] = useState(null);
  const [val, setVal] = useState("");

  useEffect(() => {
    api("/admin/motifs")
      .then((data) => setMotifs(data))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function add(k) {
    if (!canWrite || !val.trim()) return;
    setError(null);
    try {
      const created = await api("/admin/motifs", {
        method: "POST",
        body: JSON.stringify({ category: k, label: val.trim() }),
      });
      setMotifs((m) => [...m, created]);
      setVal("");
      setAdding(null);
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(motif) {
    if (!canWrite) return;
    try {
      await api(`/admin/motifs/${motif.id}`, { method: "DELETE" });
      setMotifs((m) => m.filter((x) => x.id !== motif.id));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: 0 }}>
        Motifs proposés dans le journal de classe lors de l'ajout d'une note de comportement.
        {!canWrite && <span style={{ marginLeft: 10, fontStyle: "italic" }}>Réservé aux administrateurs</span>}
      </p>
      {error && <div style={{ color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
      {loading && <p style={{ color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
      {blocks.map((b) => {
        const list = motifs.filter((m) => m.category === b.k);
        return (
          <Card key={b.k}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 13 }}>
              <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)", display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: `oklch(0.58 0.13 ${b.c})` }} />{b.t}</h3>
              {canWrite && <Btn kind="soft" size="sm" icon="plus" onClick={() => { setAdding(b.k); setVal(""); }}>Motif</Btn>}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {list.map((m) => (
                <span key={m.id} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 8px 6px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, color: `oklch(0.42 0.1 ${b.c})`, background: `oklch(0.96 0.035 ${b.c})`, border: `1px solid oklch(0.9 0.04 ${b.c})` }}>
                  {m.label}
                  {canWrite && <button onClick={() => remove(m)} className="btn" style={{ border: "none", background: "transparent", cursor: "pointer", color: "inherit", opacity: 0.5, padding: 0, display: "grid", placeItems: "center" }}><Icon name="close" size={13} stroke={2.4} /></button>}
                </span>
              ))}
              {adding === b.k && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add(b.k)} placeholder="Nouveau motif…"
                    style={{ ...inputStyle, width: 160, padding: "6px 11px", fontSize: 13 }} />
                  <Btn kind="primary" size="sm" icon="check" onClick={() => add(b.k)} />
                </span>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/* ============ Profils & aménagements ============ */
export function AdminProfils() {
  const canWrite = useAuth().user?.isAdmin;
  const [styles, setStyles] = useState([]);
  const [troubles, setTroubles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [val, setVal] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    Promise.all([api("/admin/styles"), api("/admin/troubles")])
      .then(([s, t]) => { setStyles(s); setTroubles(t); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function add() {
    if (!canWrite || !val.trim()) return;
    setError(null);
    try {
      const created = await api("/admin/styles", {
        method: "POST",
        body: JSON.stringify({ label: val.trim() }),
      });
      setStyles((s) => [...s, created]);
      setVal("");
      setAdding(false);
    } catch (e) {
      setError(e.message);
    }
  }

  async function removeStyle(style) {
    if (!canWrite) return;
    try {
      await api(`/admin/styles/${style.id}`, { method: "DELETE" });
      setStyles((s) => s.filter((x) => x.id !== style.id));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Styles d'élève</h3>
          {canWrite
            ? <Btn kind="soft" size="sm" icon="plus" onClick={() => { setAdding(true); setVal(""); }}>Style</Btn>
            : <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
        </div>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 13px" }}>Profils d'apprentissage prédéfinis, attribuables à chaque élève.</p>
        {error && <div style={{ marginBottom: 8, color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
        {loading && <p style={{ color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {styles.map((s) => (
            <span key={s.id} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 8px 6px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, color: "var(--ink)", background: "var(--surface-2)" }}>
              {s.label}
              {canWrite && <button onClick={() => removeStyle(s)} className="btn" style={{ border: "none", background: "transparent", cursor: "pointer", opacity: 0.45, padding: 0, color: "inherit" }}><Icon name="close" size={13} stroke={2.4} /></button>}
            </span>
          ))}
          {adding && (
            <span style={{ display: "inline-flex", gap: 4 }}>
              <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Nouveau style…" style={{ ...inputStyle, width: 150, padding: "6px 11px", fontSize: 13 }} />
              <Btn kind="primary" size="sm" icon="check" onClick={add} />
            </span>
          )}
        </div>
      </Card>
      <Card>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "var(--ink)" }}>Catalogue des aménagements</h3>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px", display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="lock" size={13} style={{ color: "oklch(0.55 0.1 300)" }} />Troubles & aménagements raisonnables — données sensibles, accès tracé (RGPD).
        </p>
        {loading && <p style={{ color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 10 }}>
          {troubles.map((t) => (
            <div key={t.code} style={{ border: "1px solid var(--border)", borderRadius: 11, padding: "12px 14px" }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)", fontFamily: "var(--font-display)" }}>{t.code}</div>
              <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 2 }}>{t.label}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ============ Utilisateurs & rôles ============ */
export function AdminUsers() {
  const canWrite = useAuth().user?.isAdmin;
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [add, setAdd] = useState(false);
  const [draft, setDraft] = useState({ nom: "", email: "", role: "enseignant", scope: "" });
  const [saving, setSaving] = useState(false);
  const [roles, setRoles] = useState([]);
  const [rolesError, setRolesError] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [edit, setEdit] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => {
    api("/admin/users")
      .then((data) => setStaff(data))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    api("/admin/roles")
      .then((data) => setRoles(data))
      .catch((e) => setRolesError(e.message));
    api("/admin/subjects").then(setSubjects).catch(() => {});
  }, []);

  async function save() {
    if (!canWrite) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api("/admin/users", {
        method: "POST",
        body: JSON.stringify({ nom: draft.nom, email: draft.email, role: draft.role, scope: draft.scope }),
      });
      setStaff((s) => [...s, created]);
      setAdd(false);
      setDraft({ nom: "", email: "", role: "enseignant", scope: "" });
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActif(user) {
    if (!canWrite) return;
    try {
      const updated = await api(`/admin/users/${user.id}`, {
        method: "PUT",
        body: JSON.stringify({ actif: !user.actif }),
      });
      setStaff((s) => s.map((x) => x.id === updated.id ? updated : x));
    } catch (e) {
      setError(e.message);
    }
  }

  async function toggleAdmin(user) {
    if (!canWrite) return;
    try {
      const updated = await api(`/admin/users/${user.id}`, {
        method: "PUT",
        body: JSON.stringify({ isAdmin: !user.isAdmin }),
      });
      setStaff((s) => s.map((x) => x.id === updated.id ? updated : x));
    } catch (e) {
      setError(e.message);
    }
  }

  async function toggleRole(r) {
    if (!canWrite) return;
    try {
      const updated = await api(`/admin/roles/${r.key}`, {
        method: "PUT",
        body: JSON.stringify({ active: !r.active }),
      });
      setRoles((prev) => prev.map((x) => x.key === updated.key ? updated : x));
    } catch (e) {
      setRolesError(e.message);
    }
  }

  function openEdit(u) {
    setEdit(u);
    setEditDraft({ nom: u.nom, role: u.role, scope: u.scope || "", subjectIds: u.subjectIds || [] });
  }
  async function saveEdit() {
    if (!canWrite || !edit) return;
    setEditSaving(true); setError(null);
    try {
      const updated = await api(`/admin/users/${edit.id}`, { method: "PUT", body: JSON.stringify(editDraft) });
      setStaff((s) => s.map((x) => x.id === updated.id ? updated : x));
      setEdit(null);
    } catch (e) { setError(e.message); } finally { setEditSaving(false); }
  }

  const perms = [
    { l: "Cotes & évaluations", r: ["direction", "titulaire", "enseignant"] },
    { l: "Bulletins", r: ["direction", "titulaire"] },
    { l: "Données sensibles (aménagements)", r: ["direction", "titulaire"] },
    { l: "Communication parents", r: ["direction", "titulaire", "educateur"] },
    { l: "Paramètres système", r: ["direction"] },
  ];
  const roleKeys = Object.keys(ROLES);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      {/* Users list */}
      <Card pad={false}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 18px" }}>
          <div>
            <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Utilisateurs</h3>
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>{staff.filter((s) => s.actif).length} comptes actifs</p>
          </div>
          {canWrite
            ? <Btn kind="primary" size="sm" icon="plus" onClick={() => setAdd(true)}>Inviter</Btn>
            : <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
        </div>
        {error && <div style={{ padding: "0 18px 8px", color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
        {loading && <p style={{ padding: "18px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
        {staff.map((u) => {
          const role = ROLES[u.role] || { label: u.role, c: "200" };
          return (
            <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 18px", borderTop: "1px solid var(--border)", opacity: u.actif ? 1 : 0.5 }}>
              <span style={{ width: 38, height: 38, borderRadius: "50%", flex: "none", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, background: `oklch(0.93 0.04 ${role.c})`, color: `oklch(0.4 0.11 ${role.c})` }}>{staffInitials(u.nom)}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{u.nom}</span>
                  {u.isAdmin && (
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 6, background: "oklch(0.92 0.05 270)", color: "oklch(0.42 0.14 270)" }}>Admin</span>
                  )}
                </div>
                <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{u.email}{u.scope ? ` · ${u.scope}` : ""}</div>
                {u.subjectIds?.length > 0 && (
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                    {u.subjectIds.map((sid) => { const sub = subjects.find((x) => x.id === sid); return sub ? <span key={sid} style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 6, background: "var(--surface-2)", color: "var(--ink-soft)" }}>{sub.abbr || sub.nom}</span> : null; })}
                  </div>
                )}
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, color: `oklch(0.4 0.12 ${role.c})`, background: `oklch(0.95 0.04 ${role.c})` }}>{role.label}</span>
              {canWrite && <button className="btn" style={iconBtn} title="Modifier le profil" onClick={() => openEdit(u)}><Icon name="edit" size={15} /></button>}
              {canWrite && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 11.5, color: "var(--ink-soft)", fontWeight: 600 }}>Admin</span>
                  <Switch on={!!u.isAdmin} onClick={() => toggleAdmin(u)} />
                </div>
              )}
              <Switch on={u.actif} onClick={() => toggleActif(u)} disabled={!canWrite} />
            </div>
          );
        })}
      </Card>

      {/* Rôles panel */}
      <Card>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "var(--ink)" }}>Rôles</h3>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px" }}>Un rôle désactivé bloque les actions associées.</p>
        {rolesError && <div style={{ marginBottom: 8, color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{rolesError}</div>}
        {roles.length === 0 && !rolesError && <p style={{ fontSize: 13.5, color: "var(--ink-soft)", margin: 0 }}>Chargement…</p>}
        {roles.map((r) => (
          <div key={r.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, padding: "10px 0", borderTop: "1px solid var(--border)" }}>
            <div>
              <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{r.label}</span>
              <span style={{ marginLeft: 8, fontSize: 11.5, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{r.key}</span>
            </div>
            <Switch on={r.active} onClick={() => toggleRole(r)} disabled={!canWrite} />
          </div>
        ))}
      </Card>

      {/* Matrice des permissions */}
      <Card style={{ overflowX: "auto" }}>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "var(--ink)" }}>Permissions par rôle</h3>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px" }}>Qui accède à quoi. Les données sensibles sont restreintes par défaut (RGPD).</p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 520 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "8px 6px", fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>Accès</th>
              {roleKeys.map((rk) => <th key={rk} style={{ padding: "8px 6px", fontSize: 11.5, fontWeight: 700, color: `oklch(0.42 0.12 ${ROLES[rk].c})`, textAlign: "center" }}>{ROLES[rk].label}</th>)}
            </tr>
          </thead>
          <tbody>
            {perms.map((p) => (
              <tr key={p.l} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "10px 6px", color: "var(--ink)", fontWeight: 500 }}>{p.l}</td>
                {roleKeys.map((rk) => (
                  <td key={rk} style={{ textAlign: "center", padding: "10px 6px" }}>
                    {p.r.includes(rk)
                      ? <span style={{ color: "oklch(0.52 0.13 150)", display: "inline-flex" }}><Icon name="check" size={16} stroke={2.4} /></span>
                      : <span style={{ color: "var(--border)" }}>—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Drawer open={add} onClose={() => setAdd(false)} title="Inviter un utilisateur"
        footer={<><Btn kind="quiet" onClick={() => setAdd(false)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save} disabled={saving}>{saving ? "…" : "Inviter"}</Btn></>}>
        <FormField label="Nom complet"><TextInput value={draft.nom} placeholder="Prénom Nom" onChange={(e) => setDraft({ ...draft, nom: e.target.value })} /></FormField>
        <FormField label="Email"><TextInput value={draft.email} placeholder="prenom.nom@etablissement.be" type="email" onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></FormField>
        <FormField label="Rôle" hint={ROLES[draft.role]?.desc || ""}>
          <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} style={inputStyle}>
            {Object.keys(ROLES).map((rk) => <option key={rk} value={rk}>{ROLES[rk].label}</option>)}
          </select>
        </FormField>
        <FormField label="Périmètre" hint="Classe ou matière concernée."><TextInput value={draft.scope} placeholder="ex. 3e B · Sciences" onChange={(e) => setDraft({ ...draft, scope: e.target.value })} /></FormField>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Mot de passe initial : <b>carnet2026</b></p>
      </Drawer>

      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit ? `Modifier ${edit.nom}` : ""}
        sub="Profil et matières couvertes (un professeur principal peut en couvrir plusieurs)."
        footer={<><Btn kind="quiet" onClick={() => setEdit(null)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={saveEdit} disabled={editSaving || !editDraft?.nom?.trim()}>{editSaving ? "…" : "Enregistrer"}</Btn></>}>
        {editDraft && (
          <div>
            <FormField label="Nom complet"><TextInput value={editDraft.nom} onChange={(e) => setEditDraft({ ...editDraft, nom: e.target.value })} /></FormField>
            <FormField label="Rôle" hint={ROLES[editDraft.role]?.desc || ""}>
              <select value={editDraft.role} onChange={(e) => setEditDraft({ ...editDraft, role: e.target.value })} style={inputStyle}>
                {Object.keys(ROLES).map((rk) => <option key={rk} value={rk}>{ROLES[rk].label}</option>)}
              </select>
            </FormField>
            <FormField label="Périmètre" hint="Classe ou matière concernée."><TextInput value={editDraft.scope} onChange={(e) => setEditDraft({ ...editDraft, scope: e.target.value })} /></FormField>
            <FormField label="Matières couvertes" hint="Coche toutes les matières enseignées par ce profil.">
              <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 4, maxHeight: 220, overflowY: "auto" }}>
                {subjects.length === 0 && <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: 8 }}>Aucune matière.</p>}
                {subjects.filter((sub) => sub.active !== false || editDraft.subjectIds.includes(sub.id)).map((sub) => {
                  const on = editDraft.subjectIds.includes(sub.id);
                  return (
                    <label key={sub.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 8px", cursor: "pointer", fontSize: 13.5 }}>
                      <input type="checkbox" checked={on} onChange={() => setEditDraft((d) => ({ ...d, subjectIds: on ? d.subjectIds.filter((x) => x !== sub.id) : [...d.subjectIds, sub.id] }))} />
                      <span style={{ color: "var(--ink)" }}>{sub.nom}</span>
                      {sub.active === false && <span style={{ fontSize: 11, color: "var(--ink-soft)" }}>(inactive)</span>}
                    </label>
                  );
                })}
              </div>
            </FormField>
          </div>
        )}
      </Drawer>
    </div>
  );
}
