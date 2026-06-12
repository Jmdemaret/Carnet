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
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

function AdminParams() {
  const canWrite = useAuth().user?.isAdmin;
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [edit, setEdit] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  function load() {
    setLoading(true);
    api("/admin/periods").then(setPeriods).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  // Config IA
  const [ai, setAi] = useState({ provider: "anthropic", model: "", enabled: false, hasKey: false, keyHint: "" });
  const [aiKey, setAiKey] = useState("");
  const [aiSaving, setAiSaving] = useState(false);
  const [aiMsg, setAiMsg] = useState(null);
  useEffect(() => { api("/admin/ai-config").then(setAi).catch(() => {}); }, []);
  async function saveAi() {
    if (!canWrite) return;
    setAiSaving(true); setAiMsg(null); setError(null);
    try {
      const payload = { provider: ai.provider, model: ai.model, enabled: ai.enabled };
      if (aiKey.trim()) payload.apiKey = aiKey.trim();
      const res = await api("/admin/ai-config", { method: "PUT", body: JSON.stringify(payload) });
      setAi(res); setAiKey(""); setAiMsg("Configuration enregistrée.");
    } catch (e) { setError(e.message); } finally { setAiSaving(false); }
  }

  function openEdit(p) {
    setEdit(p);
    setDraft({ label: p.label, debut: (p.debut || "").slice(0, 10), fin: (p.fin || "").slice(0, 10), anneeScolaire: p.anneeScolaire, courante: p.courante });
  }
  async function save() {
    if (!canWrite) return;
    setSaving(true); setError(null);
    try {
      await api(`/admin/periods/${edit.code}`, { method: "PUT", body: JSON.stringify({
        label: draft.label, debut: draft.debut, fin: draft.fin, anneeScolaire: draft.anneeScolaire, courante: draft.courante,
      }) });
      setEdit(null); load();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }

  const annee = periods[0]?.anneeScolaire || "—";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
      <Card pad={false}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px 6px", flexWrap: "wrap", gap: 8 }}>
          <div>
            <h3 style={{ font: "700 16px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Année scolaire & périodes</h3>
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>{annee} · {periods.length} période{periods.length > 1 ? "s" : ""}</p>
          </div>
          {!canWrite && <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
        </div>
        {error && <div style={{ padding: "0 18px 8px", color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
        {loading && <p style={{ padding: "0 18px 14px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
        {periods.map((p) => (
          <div key={p.code} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 18px", borderTop: "1px solid var(--border)" }}>
            <span style={{ width: 38, height: 38, borderRadius: 10, flex: "none", display: "grid", placeItems: "center", fontWeight: 800, fontFamily: "var(--font-display)",
              background: p.courante ? "var(--primary-soft)" : "var(--surface-2)", color: p.courante ? "var(--primary-ink)" : "var(--ink-soft)" }}>{p.code}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{p.label}</span>
                {p.courante && <span style={{ fontSize: 11, fontWeight: 700, color: "oklch(0.5 0.13 150)", background: "oklch(0.95 0.05 150)", padding: "2px 8px", borderRadius: 6 }}>En cours</span>}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 2, fontFamily: "var(--font-num)" }}>{dmy(p.debut)} → {dmy(p.fin)}</div>
            </div>
            {canWrite && <button className="btn" style={iconBtn} onClick={() => openEdit(p)} title="Modifier la période"><Icon name="edit" size={15} /></button>}
          </div>
        ))}
      </Card>

      <Card>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "var(--ink)" }}>Assistant IA</h3>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px" }}>
          Fournisseur et clé pour la génération des remarques. Par défaut, les remarques sont rédigées <b>sans IA</b> (gabarit) ; l'IA reste optionnelle. La clé est stockée localement sur ton serveur.
        </p>
        {!canWrite ? <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span> : (
          <div style={{ display: "flex", flexDirection: "column", gap: 13, maxWidth: 460 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-soft)", width: 110 }}>Fournisseur</span>
              <select value={ai.provider} onChange={(e) => setAi({ ...ai, provider: e.target.value })} style={{ ...paramDateStyle, width: 200 }}>
                <option value="anthropic">Anthropic (Claude)</option>
                <option value="gemini">Google Gemini</option>
              </select>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-soft)", width: 110 }}>Modèle</span>
              <TextInput value={ai.model} placeholder={ai.provider === "gemini" ? "gemini-2.0-flash" : "claude-haiku-4-5"} onChange={(e) => setAi({ ...ai, model: e.target.value })} style={{ width: 220 }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-soft)", width: 110 }}>Clé API</span>
              <input type="password" value={aiKey} onChange={(e) => setAiKey(e.target.value)}
                placeholder={ai.hasKey ? `Enregistrée (${ai.keyHint}) — saisir pour remplacer` : "Colle ta clé API"}
                style={{ ...paramDateStyle, width: 280 }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-soft)", width: 110 }}>Activer l'IA</span>
              <Switch on={ai.enabled} onClick={() => setAi({ ...ai, enabled: !ai.enabled })} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 4 }}>
              <Btn kind="primary" icon="check" onClick={saveAi} disabled={aiSaving}>{aiSaving ? "…" : "Enregistrer"}</Btn>
              {aiMsg && <span style={{ fontSize: 13, color: "oklch(0.5 0.13 150)" }}>{aiMsg}</span>}
            </div>
          </div>
        )}
      </Card>

      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit ? `Période ${edit.code}` : ""}
        sub="Dates et libellé de la période (utilisés pour les bulletins et l'agenda)."
        footer={<><Btn kind="quiet" onClick={() => setEdit(null)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save} disabled={saving || !draft?.label?.trim() || !draft?.debut || !draft?.fin}>{saving ? "…" : "Enregistrer"}</Btn></>}>
        {draft && (
          <div>
            <FormField label="Libellé"><TextInput value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></FormField>
            <FormField label="Année scolaire" hint="ex. 2025-2026"><TextInput value={draft.anneeScolaire} onChange={(e) => setDraft({ ...draft, anneeScolaire: e.target.value })} style={{ width: 160 }} /></FormField>
            <FormField label="Début">
              <input type="date" value={draft.debut} onChange={(e) => setDraft({ ...draft, debut: e.target.value })} style={paramDateStyle} />
            </FormField>
            <FormField label="Fin">
              <input type="date" value={draft.fin} onChange={(e) => setDraft({ ...draft, fin: e.target.value })} style={paramDateStyle} />
            </FormField>
            <FormField label="Période courante" hint="Une seule période peut être « en cours ».">
              <Switch on={!!draft.courante} onClick={() => setDraft({ ...draft, courante: !draft.courante })} />
            </FormField>
          </div>
        )}
      </Drawer>
    </div>
  );
}
const paramDateStyle = { fontFamily: "var(--font-ui)", fontSize: 14, padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)", width: 180 };
