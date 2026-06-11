// Admin.jsx — Administration : shell à sous-navigation + Matières + Paramètres.
import { useEffect, useState } from "react";
import { Btn, Card, Drawer, FormField, Icon, SectionTitle, SegTabs, SubjectDot, Switch, TextInput, iconBtn } from "../components.jsx";
import { subjColor, subjSoft } from "../data.js";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { AdminClasses, AdminMotifs, AdminProfils, AdminReferentiel, AdminUsers } from "./AdminSections.jsx";

const ADMIN_SECTIONS = [
  { id: "matieres", label: "Matières & pondérations", icon: "book" },
  { id: "classes", label: "Classes & cours", icon: "grid" },
  { id: "referentiel", label: "Référentiel de compétences", icon: "clipboard" },
  { id: "comportement", label: "Motifs de comportement", icon: "bell" },
  { id: "profils", label: "Profils & aménagements", icon: "user" },
  { id: "users", label: "Utilisateurs & rôles", icon: "shield" },
  { id: "params", label: "Paramètres", icon: "settings" },
];

export function ScreenAdmin() {
  const [sec, setSec] = useState("matieres");
  return (
    <div className="screen">
      <SectionTitle sub="Configuration de mes classes, de ma matière et des accès.">Administration</SectionTitle>
      <div style={{ display: "grid", gridTemplateColumns: "248px minmax(0,1fr)", gap: "var(--gap)", alignItems: "start" }} className="admin-grid">
        {/* Sous-navigation */}
        <nav className="admin-subnav" style={{ display: "flex", flexDirection: "column", gap: 3, position: "sticky", top: 0 }}>
          {ADMIN_SECTIONS.map((s) => {
            const active = s.id === sec;
            return (
              <button key={s.id} onClick={() => setSec(s.id)} className="navitem" style={{ display: "flex", alignItems: "center", gap: 11,
                border: "none", cursor: "pointer", padding: "10px 12px", borderRadius: 10, textAlign: "left", width: "100%",
                background: active ? "var(--primary-soft)" : "transparent", color: active ? "var(--primary-ink)" : "var(--ink-soft)",
                fontFamily: "var(--font-ui)", fontWeight: active ? 700 : 600, fontSize: 13.5, whiteSpace: "nowrap" }}>
                <Icon name={s.icon} size={17} stroke={active ? 2.1 : 1.8} />{s.label}
              </button>
            );
          })}
        </nav>

        <div style={{ minWidth: 0 }}>
          {sec === "matieres" && <AdminMatieres />}
          {sec === "classes" && <AdminClasses />}
          {sec === "referentiel" && <AdminReferentiel />}
          {sec === "comportement" && <AdminMotifs />}
          {sec === "profils" && <AdminProfils />}
          {sec === "users" && <AdminUsers />}
          {sec === "params" && <AdminParams />}
        </div>
      </div>
    </div>
  );
}

/* ============ Matières (éditable, tiroir) ============ */
function AdminMatieres() {
  const canWrite = useAuth().user?.isAdmin;
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [edit, setEdit] = useState(null); // {id} | {id:"new"}
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api("/admin/subjects")
      .then((data) => setSubs(data))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  function openEdit(sub) {
    setEdit({ id: sub ? sub.id : "new" });
    setDraft(sub
      ? { ...sub, pondForm: sub.pondForm, pondCert: sub.pondCert, certOnly: !!sub.certOnly }
      : { nom: "", abbr: "", hue: 200, pondForm: 40, pondCert: 60, certOnly: false });
  }

  async function save() {
    if (!canWrite) return;
    setSaving(true);
    setError(null);
    try {
      if (edit.id === "new") {
        const created = await api("/admin/subjects", {
          method: "POST",
          body: JSON.stringify({ nom: draft.nom, abbr: draft.abbr, hue: draft.hue, pondForm: draft.pondForm, pondCert: draft.pondCert, certOnly: !!draft.certOnly }),
        });
        setSubs((cur) => [...cur, created]);
      } else {
        const updated = await api(`/admin/subjects/${draft.id}`, {
          method: "PUT",
          body: JSON.stringify({ nom: draft.nom, abbr: draft.abbr, hue: draft.hue, pondForm: draft.pondForm, pondCert: draft.pondCert, certOnly: !!draft.certOnly }),
        });
        setSubs((cur) => cur.map((s) => s.id === updated.id ? updated : s));
      }
      setEdit(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(sub) {
    if (!canWrite) return;
    try {
      const updated = await api(`/admin/subjects/${sub.id}`, {
        method: "PUT",
        body: JSON.stringify({ active: !sub.active }),
      });
      setSubs((cur) => cur.map((s) => s.id === updated.id ? updated : s));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <Card pad={false}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 18px" }}>
        <div>
          <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Matières & pondérations</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>Répartition formatif / certificatif appliquée au calcul des moyennes.</p>
        </div>
        {canWrite
          ? <Btn kind="primary" size="sm" icon="plus" onClick={() => openEdit(null)}>Ajouter</Btn>
          : <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
      </div>
      {error && <div style={{ padding: "8px 18px", color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 70px 1fr 96px 80px", padding: "0 18px 8px", fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
        <span>Matière</span><span>Sigle</span><span>Pondération</span><span style={{ textAlign: "center" }}>Active</span><span />
      </div>
      {loading && <p style={{ padding: "18px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
      {subs.map((s) => (
        <div key={s.id} style={{ display: "grid", gridTemplateColumns: "1fr 70px 1fr 96px 80px", alignItems: "center", padding: "11px 18px", borderTop: "1px solid var(--border)", opacity: s.active ? 1 : 0.5 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 11 }}><SubjectDot sub={s} size={13} /><span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{s.nom}</span>
            {s.certOnly && <span style={{ fontSize: 10.5, fontWeight: 700, color: "oklch(0.45 0.13 285)", background: "oklch(0.95 0.04 285)", padding: "2px 6px", borderRadius: 6, whiteSpace: "nowrap" }}>Cert. seul</span>}</span>
          <span style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{s.abbr}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 8, paddingRight: 16 }}>
            <span style={{ fontSize: 11.5, color: "var(--ink-soft)", width: 60 }}>F {s.pondForm}%</span>
            <span style={{ flex: 1, height: 7, borderRadius: 999, background: subjColor(s.hue), position: "relative", overflow: "hidden", maxWidth: 120 }}>
              <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${s.pondForm}%`, background: subjSoft(s.hue) }} />
            </span>
            <span style={{ fontSize: 11.5, color: "var(--ink-soft)", width: 56, textAlign: "right" }}>C {s.pondCert}%</span>
          </span>
          <span style={{ display: "flex", justifyContent: "center" }}>
            <Switch on={s.active} onClick={() => toggle(s)} disabled={!canWrite} />
          </span>
          <span style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
            {canWrite && <button onClick={() => openEdit(s)} className="btn" style={iconBtn}><Icon name="edit" size={15} /></button>}
          </span>
        </div>
      ))}

      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id === "new" ? "Nouvelle matière" : "Modifier la matière"}
        sub="Les modifications s'appliquent au calcul des bulletins."
        footer={<><Btn kind="quiet" onClick={() => setEdit(null)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save} disabled={saving}>{saving ? "…" : "Enregistrer"}</Btn></>}>
        {draft && (
          <div>
            <FormField label="Nom de la matière"><TextInput value={draft.nom} placeholder="ex. Géographie" onChange={(e) => setDraft({ ...draft, nom: e.target.value })} /></FormField>
            <FormField label="Sigle"><TextInput value={draft.abbr} maxLength={3} placeholder="GE" onChange={(e) => setDraft({ ...draft, abbr: e.target.value.toUpperCase() })} style={{ width: 120 }} /></FormField>
            <FormField label="Couleur" hint="Sert au repérage visuel partout dans l'application.">
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span style={{ width: 38, height: 38, borderRadius: 11, background: subjColor(draft.hue), flex: "none" }} />
                <input type="range" min={0} max={360} value={draft.hue} onChange={(e) => setDraft({ ...draft, hue: +e.target.value })} style={{ flex: 1, accentColor: subjColor(draft.hue) }} />
              </div>
            </FormField>
            <FormField label={`Pondération — formatif ${draft.pondForm}% / certificatif ${draft.pondCert}%`} hint="Le certificatif s'ajuste automatiquement.">
              <input type="range" min={0} max={100} step={5} value={draft.pondForm}
                onChange={(e) => { const f = +e.target.value; setDraft({ ...draft, pondForm: f, pondCert: 100 - f }); }} style={{ width: "100%", accentColor: "var(--primary)" }} />
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "oklch(0.48 0.1 200)" }}>Formatif {draft.pondForm}%</span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "oklch(0.45 0.13 285)" }}>Certificatif {draft.pondCert}%</span>
              </div>
            </FormField>
            <FormField label="Moyenne sur le certificatif seulement"
              hint="Si activé, seules les cotes certificatives comptent dans la moyenne. Les formatives restent affichées mais n'entrent pas dans la pondérée (la pondération ci-dessus est alors ignorée).">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Switch on={!!draft.certOnly} onClick={() => setDraft({ ...draft, certOnly: !draft.certOnly })} />
                <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
                  {draft.certOnly ? "Certificatif seulement (formatif exclu)" : "Pondération formatif / certificatif"}
                </span>
              </div>
            </FormField>
          </div>
        )}
      </Drawer>
    </Card>
  );
}

/* ============ Paramètres ============ */
function AdminParams() {
  const [seuil, setSeuil] = useState(6);
  const [echelle, setEchelle] = useState("10");
  const [arrondi, setArrondi] = useState("0.5");
  const periodes = [
    { p: "1", d: "01/09 → 30/11", b: "Remis le 05/12", on: false },
    { p: "2", d: "01/12 → 15/03", b: "Remis le 20/03", on: true },
    { p: "3", d: "16/03 → 30/06", b: "Remis le 28/06", on: false }];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "var(--ink)" }}>Cotation</h3>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 6px" }}>Règles de notation par défaut de l'établissement.</p>
        <ParamRow label="Échelle de cotation" hint="Note maximale par défaut des évaluations.">
          <SegTabs size="sm" value={echelle} onChange={setEchelle} tabs={[{ v: "10", label: "/10" }, { v: "20", label: "/20" }, { v: "comp", label: "Compétences" }]} />
        </ParamRow>
        <ParamRow label="Arrondi des moyennes" hint="Pas d'arrondi appliqué.">
          <SegTabs size="sm" value={arrondi} onChange={setArrondi} tabs={[{ v: "0.1", label: "0,1" }, { v: "0.5", label: "0,5" }, { v: "1", label: "1,0" }]} />
        </ParamRow>
        <ParamRow label={`Seuil de difficulté : ${seuil},0/10`} hint="En dessous, l'élève est signalé « en difficulté ».">
          <input type="range" min={3} max={8} step={1} value={seuil} onChange={(e) => setSeuil(+e.target.value)} style={{ width: 180, accentColor: "var(--primary)" }} />
        </ParamRow>
      </Card>

      <Card pad={false}>
        <div style={{ padding: "16px 18px 6px" }}>
          <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Année scolaire & périodes</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>2025-2026 · 3 périodes</p>
        </div>
        {periodes.map((r) => (
          <div key={r.p} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 18px", borderTop: "1px solid var(--border)" }}>
            <span style={{ width: 38, height: 38, borderRadius: 10, flex: "none", display: "grid", placeItems: "center", fontWeight: 800, fontFamily: "var(--font-display)",
              background: r.on ? "var(--primary-soft)" : "var(--surface-2)", color: r.on ? "var(--primary-ink)" : "var(--ink-soft)" }}>P{r.p}</span>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>Période {r.p}</span>
                {r.on && <span style={{ fontSize: 11, fontWeight: 700, color: "oklch(0.5 0.13 150)", background: "oklch(0.95 0.05 150)", padding: "2px 8px", borderRadius: 6 }}>En cours</span>}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 2 }}>{r.d} · {r.b}</div>
            </div>
            <button className="btn" style={iconBtn}><Icon name="edit" size={15} /></button>
          </div>
        ))}
      </Card>

      <Card>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 6px", color: "var(--ink)" }}>Assistant IA & confidentialité</h3>
        <ToggleRow label="Suggestions IA (remarques, thèmes)" desc="L'IA propose, l'enseignant valide systématiquement." on />
        <ToggleRow label="Extraction par scan (bêta)" desc="OCR des sujets et copies — fiabilité variable, validation obligatoire." on={false} />
        <ToggleRow label="Journalisation des accès (RGPD)" desc="Trace les consultations des données sensibles." on locked />
        <ToggleRow label="Anonymisation des rapports direction" desc="Masque les noms dans les statistiques agrégées." on />
      </Card>
    </div>
  );
}
function ParamRow({ label, hint, children }) {
  return <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "12px 0", borderTop: "1px solid var(--border)", flexWrap: "wrap" }}>
    <div><div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{label}</div><div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 2 }}>{hint}</div></div>{children}
  </div>;
}
function ToggleRow({ label, desc, on, locked }) {
  const [v, setV] = useState(on);
  return <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "12px 0", borderTop: "1px solid var(--border)" }}>
    <div><div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", display: "flex", alignItems: "center", gap: 7 }}>{label}{locked && <Icon name="lock" size={12} style={{ color: "var(--ink-soft)" }} />}</div><div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 2 }}>{desc}</div></div>
    <Switch on={v} onClick={() => setV((x) => !x)} disabled={locked} />
  </div>;
}
