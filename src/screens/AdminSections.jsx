// AdminSections.jsx — Sections Administration : Classes, Référentiel, Motifs, Profils, Utilisateurs.
import { useState } from "react";
import { Btn, Card, Drawer, FormField, Icon, SegTabs, SubjectChip, SubjectDot, Switch, TextInput, iconBtn, inputStyle } from "../components.jsx";
import { CLASSES, MOTIFS, PROGRAMME, ROLES, STAFF, STYLES, TROUBLES, subjById, subjColor, subjSoft } from "../data.js";

function staffInitials(nom) { return nom.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase(); }

/* ============ Classes & cours ============ */
export function AdminClasses() {
  const [classes, setClasses] = useState(() => CLASSES.map((c) => ({ ...c })));
  const [open, setOpen] = useState(null);
  const [add, setAdd] = useState(false);
  const [draft, setDraft] = useState({ nom: "", niveau: "3e", titulaire: "" });

  function save() {
    setClasses((c) => [...c, { id: "n" + Date.now(), effectif: 0, cours: [], active: true, ...draft }]);
    setAdd(false); setDraft({ nom: "", niveau: "3e", titulaire: "" });
  }
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div><h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Classes & cours</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>{classes.filter((c) => c.active).length} classes actives · année 2025-2026</p></div>
        <Btn kind="primary" size="sm" icon="plus" onClick={() => setAdd(true)}>Nouvelle classe</Btn>
      </div>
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
                <span style={{ color: "var(--ink-soft)" }}>Effectif&nbsp;<b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{c.effectif}</b></span>
                <span style={{ color: "var(--ink-soft)" }}>Cours&nbsp;<b style={{ color: "var(--ink)", fontFamily: "var(--font-num)" }}>{c.cours.length}</b></span>
              </div>
              <button onClick={() => setOpen(isOpen ? null : c.id)} className="btn" style={{ display: "flex", alignItems: "center", gap: 6, border: "none", background: "transparent", color: "var(--primary-ink)", fontWeight: 600, fontSize: 13, cursor: "pointer", padding: 0, fontFamily: "var(--font-ui)" }}>
                <Icon name={isOpen ? "chevD" : "chevR"} size={14} stroke={2.2} />{isOpen ? "Masquer" : "Voir les cours"}
              </button>
              {isOpen && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 11, paddingTop: 11, borderTop: "1px solid var(--border)" }}>
                  {c.cours.map((cid) => { const s = subjById(cid); return s ? <span key={cid} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, padding: "3px 9px", borderRadius: 999, background: subjSoft(s.hue), color: subjColor(s.hue, 0.38, 0.12) }}><SubjectDot sub={s} size={7} />{s.nom}</span> : null; })}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Drawer open={add} onClose={() => setAdd(false)} title="Nouvelle classe"
        footer={<><Btn kind="quiet" onClick={() => setAdd(false)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save}>Créer</Btn></>}>
        <FormField label="Nom de la classe"><TextInput value={draft.nom} placeholder="ex. 3e C" onChange={(e) => setDraft({ ...draft, nom: e.target.value })} /></FormField>
        <FormField label="Niveau"><SegTabs value={draft.niveau} onChange={(v) => setDraft({ ...draft, niveau: v })} tabs={["3e", "4e", "5e", "6e"]} /></FormField>
        <FormField label="Titulaire"><TextInput value={draft.titulaire} placeholder="Nom de l'enseignant·e" onChange={(e) => setDraft({ ...draft, titulaire: e.target.value })} /></FormField>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Les élèves et les cours pourront être ajoutés après la création.</p>
      </Drawer>
    </div>
  );
}

/* ============ Référentiel de compétences ============ */
export function AdminReferentiel() {
  const [refs, setRefs] = useState(() => JSON.parse(JSON.stringify(PROGRAMME)));
  const [subId, setSubId] = useState("math");
  const [add, setAdd] = useState(false);
  const [draft, setDraft] = useState({ theme: "", comp: "" });
  const list = refs[subId] || [];

  function save() { setRefs((r) => ({ ...r, [subId]: [...(r[subId] || []), { ...draft, evals: 0 }] })); setAdd(false); setDraft({ theme: "", comp: "" }); }
  function remove(i) { setRefs((r) => ({ ...r, [subId]: r[subId].filter((_, j) => j !== i) })); }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
        <div><h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Référentiel de compétences</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>Socles encodés par matière — alimentent le module Programme.</p></div>
        <Btn kind="primary" size="sm" icon="plus" onClick={() => setAdd(true)}>Ajouter une compétence</Btn>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {Object.keys(refs).map((id) => <button key={id} onClick={() => setSubId(id)} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer" }}><SubjectChip sub={subjById(id)} active={id === subId} /></button>)}
      </div>
      <Card pad={false}>
        {list.map((t, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 13, padding: "12px 18px", borderTop: i ? "1px solid var(--border)" : "none" }}>
            <span style={{ width: 24, height: 24, borderRadius: 7, flex: "none", display: "grid", placeItems: "center", background: "var(--surface-2)", color: "var(--ink-soft)", fontSize: 12, fontWeight: 700, fontFamily: "var(--font-num)" }}>{i + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{t.theme}</div>
              <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{t.comp}</div>
            </div>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: t.evals ? "oklch(0.5 0.12 150)" : "oklch(0.6 0.13 60)" }}>{t.evals ? `${t.evals} éval${t.evals > 1 ? "s" : ""}` : "non évaluée"}</span>
            <button onClick={() => remove(i)} className="btn" style={iconBtn}><Icon name="trash" size={15} /></button>
          </div>
        ))}
        {list.length === 0 && <p style={{ padding: "18px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Aucune compétence encodée pour cette matière.</p>}
      </Card>

      <Drawer open={add} onClose={() => setAdd(false)} title="Nouvelle compétence" sub={subjById(subId).nom}
        footer={<><Btn kind="quiet" onClick={() => setAdd(false)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save}>Ajouter</Btn></>}>
        <FormField label="Thème"><TextInput value={draft.theme} placeholder="ex. Géométrie — triangles" onChange={(e) => setDraft({ ...draft, theme: e.target.value })} /></FormField>
        <FormField label="Compétence visée" hint="Formulée en « être capable de… »."><TextInput value={draft.comp} placeholder="Appliquer le théorème de Pythagore" onChange={(e) => setDraft({ ...draft, comp: e.target.value })} /></FormField>
      </Drawer>
    </div>
  );
}

/* ============ Motifs de comportement ============ */
export function AdminMotifs() {
  const [motifs, setMotifs] = useState(() => JSON.parse(JSON.stringify(MOTIFS)));
  const blocks = [{ k: "pos", t: "Positifs", c: "150" }, { k: "neg", t: "À corriger", c: "25" }, { k: "neutre", t: "Neutres / info", c: "230" }];
  const [adding, setAdding] = useState(null);
  const [val, setVal] = useState("");
  function add(k) { if (val.trim()) { setMotifs((m) => ({ ...m, [k]: [...m[k], val.trim()] })); setVal(""); setAdding(null); } }
  function remove(k, i) { setMotifs((m) => ({ ...m, [k]: m[k].filter((_, j) => j !== i) })); }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: 0 }}>Motifs proposés dans le journal de classe lors de l'ajout d'une note de comportement.</p>
      {blocks.map((b) => (
        <Card key={b.k}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 13 }}>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)", display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: `oklch(0.58 0.13 ${b.c})` }} />{b.t}</h3>
            <Btn kind="soft" size="sm" icon="plus" onClick={() => { setAdding(b.k); setVal(""); }}>Motif</Btn>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {motifs[b.k].map((m, i) => (
              <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 8px 6px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, color: `oklch(0.42 0.1 ${b.c})`, background: `oklch(0.96 0.035 ${b.c})`, border: `1px solid oklch(0.9 0.04 ${b.c})` }}>
                {m}<button onClick={() => remove(b.k, i)} className="btn" style={{ border: "none", background: "transparent", cursor: "pointer", color: "inherit", opacity: 0.5, padding: 0, display: "grid", placeItems: "center" }}><Icon name="close" size={13} stroke={2.4} /></button>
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
      ))}
    </div>
  );
}

/* ============ Profils & aménagements ============ */
export function AdminProfils() {
  const [styles, setStyles] = useState(() => [...STYLES]);
  const [val, setVal] = useState(""); const [adding, setAdding] = useState(false);
  function add() { if (val.trim()) { setStyles((s) => [...s, val.trim()]); setVal(""); setAdding(false); } }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Styles d'élève</h3>
          <Btn kind="soft" size="sm" icon="plus" onClick={() => { setAdding(true); setVal(""); }}>Style</Btn>
        </div>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 13px" }}>Profils d'apprentissage prédéfinis, attribuables à chaque élève.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {styles.map((s, i) => (
            <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 8px 6px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, color: "var(--ink)", background: "var(--surface-2)" }}>
              {s}<button onClick={() => setStyles((x) => x.filter((_, j) => j !== i))} className="btn" style={{ border: "none", background: "transparent", cursor: "pointer", opacity: 0.45, padding: 0, color: "inherit" }}><Icon name="close" size={13} stroke={2.4} /></button>
            </span>
          ))}
          {adding && <span style={{ display: "inline-flex", gap: 4 }}>
            <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Nouveau style…" style={{ ...inputStyle, width: 150, padding: "6px 11px", fontSize: 13 }} />
            <Btn kind="primary" size="sm" icon="check" onClick={add} />
          </span>}
        </div>
      </Card>
      <Card>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "var(--ink)" }}>Catalogue des aménagements</h3>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px", display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="lock" size={13} style={{ color: "oklch(0.55 0.1 300)" }} />Troubles & aménagements raisonnables — données sensibles, accès tracé (RGPD).
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 10 }}>
          {Object.values(TROUBLES).map((t) => (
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
  const [staff, setStaff] = useState(() => STAFF.map((s) => ({ ...s })));
  const [add, setAdd] = useState(false);
  const [draft, setDraft] = useState({ nom: "", role: "enseignant", scope: "" });
  function save() { setStaff((s) => [...s, { id: Date.now(), actif: true, ...draft }]); setAdd(false); setDraft({ nom: "", role: "enseignant", scope: "" }); }
  function toggle(id) { setStaff((s) => s.map((x) => x.id === id ? { ...x, actif: !x.actif } : x)); }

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
      <Card pad={false}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 18px" }}>
          <div><h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Utilisateurs</h3>
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>{staff.filter((s) => s.actif).length} comptes actifs</p></div>
          <Btn kind="primary" size="sm" icon="plus" onClick={() => setAdd(true)}>Inviter</Btn>
        </div>
        {staff.map((u) => {
          const role = ROLES[u.role];
          return (
            <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 18px", borderTop: "1px solid var(--border)", opacity: u.actif ? 1 : 0.5 }}>
              <span style={{ width: 38, height: 38, borderRadius: "50%", flex: "none", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, background: `oklch(0.93 0.04 ${role.c})`, color: `oklch(0.4 0.11 ${role.c})` }}>{staffInitials(u.nom)}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{u.nom}</div>
                <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{u.scope}</div>
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, color: `oklch(0.4 0.12 ${role.c})`, background: `oklch(0.95 0.04 ${role.c})` }}>{role.label}</span>
              <Switch on={u.actif} onClick={() => toggle(u.id)} />
            </div>
          );
        })}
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
        footer={<><Btn kind="quiet" onClick={() => setAdd(false)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save}>Inviter</Btn></>}>
        <FormField label="Nom complet"><TextInput value={draft.nom} placeholder="Prénom Nom" onChange={(e) => setDraft({ ...draft, nom: e.target.value })} /></FormField>
        <FormField label="Rôle" hint={ROLES[draft.role].desc}>
          <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} style={inputStyle}>
            {Object.keys(ROLES).map((rk) => <option key={rk} value={rk}>{ROLES[rk].label}</option>)}
          </select>
        </FormField>
        <FormField label="Périmètre" hint="Classe ou matière concernée."><TextInput value={draft.scope} placeholder="ex. 3e B · Sciences" onChange={(e) => setDraft({ ...draft, scope: e.target.value })} /></FormField>
      </Drawer>
    </div>
  );
}
