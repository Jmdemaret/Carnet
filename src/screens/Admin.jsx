// Admin.jsx — Administration : shell à sous-navigation + Matières + Paramètres.
import { useEffect, useState } from "react";
import { Btn, Card, Drawer, FormField, Icon, SectionTitle, SegTabs, SubjectDot, Switch, TextInput, iconBtn } from "../components.jsx";
import { subjColor, subjSoft } from "../data.js";
import { api, getToken } from "../api.js";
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

      <SnapshotsCard canWrite={canWrite} />
      <ResetCard canWrite={canWrite} />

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

const fmtSize = (b) => (b == null ? "" : b < 1024 ? `${b} o` : b < 1048576 ? `${Math.round(b / 1024)} Ko` : `${(b / 1048576).toFixed(1)} Mo`);
const fmtWhen = (iso) => (iso ? `${dmy(iso)} à ${String(iso).slice(11, 16)}` : "—");
const countsLine = (c) => {
  if (!c) return "";
  const parts = [];
  if (c.eleves != null) parts.push(`${c.eleves} élèves`);
  if (c.evaluations != null) parts.push(`${c.evaluations} évals`);
  if (c.cotes != null) parts.push(`${c.cotes} cotes`);
  return parts.join(" · ");
};

// Sauvegardes complètes : enregistrer un instantané, restaurer (retour arrière),
// télécharger un fichier de backup, ré-importer un fichier.
// Repartir d'une base vierge (passage de la démonstration aux données réelles,
// ou nouvelle année scolaire). Opération destructive : confirmation tapée
// obligatoire, et une sauvegarde automatique est créée AVANT tout effacement,
// ce qui rend l'opération réversible depuis la carte « Sauvegardes ».
function ResetCard({ canWrite }) {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);

  async function effacer() {
    setBusy(true);
    setError(null);
    try {
      const res = await api("/admin/reset", { method: "POST", body: JSON.stringify({ confirm: "EFFACER" }) });
      setMsg(`Données effacées. Sauvegarde de secours créée : « ${res.snapshotLabel} ».`);
      setOuvert(false);
      setTexte("");
    } catch (e) {
      setError(e.message || "Effacement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ borderColor: "oklch(0.85 0.08 25)" }}>
      <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "oklch(0.48 0.16 25)" }}>
        Repartir de zéro
      </h3>
      <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 12px", lineHeight: 1.55 }}>
        Efface <b>classes, élèves, horaire, séances, présences, évaluations, cotes, corrigés,
        comportement et messages</b>. Conserve les <b>comptes</b>, les rôles, les périodes, les
        matières, le référentiel de compétences et vos réglages — vous restez connecté et
        l'application reste configurée. Une <b>sauvegarde automatique</b> est créée avant
        l'effacement : l'opération s'annule depuis la carte ci-dessus.
      </p>

      {msg && <div style={{ fontSize: 13, color: "oklch(0.42 0.12 150)", marginBottom: 10 }}>{msg}</div>}
      {error && <div style={{ fontSize: 13, color: "oklch(0.52 0.16 25)", marginBottom: 10 }}>{error}</div>}

      {!canWrite ? (
        <div style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</div>
      ) : !ouvert ? (
        <Btn kind="danger" icon="trash" onClick={() => { setOuvert(true); setMsg(null); }}>
          Effacer les données
        </Btn>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <TextInput value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Tapez EFFACER pour confirmer"
            style={{ width: 260 }} />
          <Btn kind="danger" icon="trash" onClick={effacer} disabled={busy || texte !== "EFFACER"}>
            {busy ? "Effacement…" : "Confirmer l'effacement"}
          </Btn>
          <Btn kind="ghost" onClick={() => { setOuvert(false); setTexte(""); }}>Annuler</Btn>
        </div>
      )}
    </Card>
  );
}

function SnapshotsCard({ canWrite }) {
  const [snaps, setSnaps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoreText, setRestoreText] = useState("");
  const [restoring, setRestoring] = useState(false);

  function load() {
    setLoading(true);
    api("/admin/snapshots").then(setSnaps).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  async function createSnap() {
    if (!canWrite || !label.trim()) return;
    setBusy(true); setError(null); setMsg(null);
    try { await api("/admin/snapshots", { method: "POST", body: JSON.stringify({ label: label.trim() }) }); setLabel(""); setMsg("Sauvegarde enregistrée."); load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function download(s) {
    try {
      const res = await fetch(`/api/admin/snapshots/${s.id}/download`, { headers: { authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `carnet-sauvegarde-${s.id}.json`; document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e.message); }
  }

  function onImportFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setError(null); setMsg(null);
      try {
        const data = JSON.parse(String(reader.result));
        await api("/admin/snapshots/import", { method: "POST", body: JSON.stringify({ label: file.name.replace(/\.json$/i, ""), data }) });
        setMsg("Fichier importé — disponible ci-dessous, prêt à être restauré."); load();
      } catch (err) { setError("Import impossible : " + err.message); }
    };
    reader.readAsText(file);
  }

  async function doRestore() {
    if (!restoreTarget || restoreText.trim().toUpperCase() !== "RESTAURER") return;
    setRestoring(true); setError(null);
    try {
      await api(`/admin/snapshots/${restoreTarget.id}/restore`, { method: "POST" });
      // Les données en mémoire (classes, élèves…) sont obsolètes : on recharge l'app.
      window.location.reload();
    } catch (e) { setError(e.message); setRestoring(false); }
  }

  async function deleteSnap(s) {
    setError(null);
    try { await api(`/admin/snapshots/${s.id}`, { method: "DELETE" }); load(); }
    catch (e) { setError(e.message); }
  }

  return (
    <Card pad={false}>
      <div style={{ padding: "16px 18px 6px" }}>
        <h3 style={{ font: "700 16px/1 var(--font-display)", margin: "0 0 4px", color: "var(--ink)" }}>Sauvegardes & restauration</h3>
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: 0 }}>
          Une sauvegarde est un instantané <b>complet</b> de la base. Restaurer remplace toutes les données par celles de la sauvegarde (retour arrière). Une sauvegarde automatique « avant restauration » est toujours créée d'abord.
        </p>
      </div>
      {!canWrite ? <div style={{ padding: "4px 18px 16px", fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</div> : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 18px 14px", flexWrap: "wrap" }}>
            <TextInput value={label} placeholder="Nom de la sauvegarde (ex. « avant import P4 »)" onChange={(e) => setLabel(e.target.value)} style={{ flex: 1, minWidth: 240 }} />
            <Btn kind="primary" icon="check" onClick={createSnap} disabled={busy || !label.trim()}>{busy ? "…" : "Enregistrer une sauvegarde"}</Btn>
            <label className="btn" style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 10, padding: "9px 13px", fontSize: 13.5, fontWeight: 600, color: "var(--ink-soft)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Icon name="scan" size={15} /> Importer un fichier
              <input type="file" accept="application/json,.json" onChange={onImportFile} style={{ display: "none" }} />
            </label>
          </div>
          {error && <div style={{ padding: "0 18px 8px", color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</div>}
          {msg && <div style={{ padding: "0 18px 8px", color: "oklch(0.5 0.13 150)", fontSize: 13 }}>{msg}</div>}
          {loading && <p style={{ padding: "0 18px 16px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Chargement…</p>}
          {!loading && snaps.length === 0 && <p style={{ padding: "0 18px 16px", margin: 0, color: "var(--ink-soft)", fontSize: 13.5 }}>Aucune sauvegarde pour l'instant.</p>}
          {snaps.map((s) => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 18px", borderTop: "1px solid var(--border)" }}>
              <span title={s.kind} style={{ width: 34, height: 34, borderRadius: 9, flex: "none", display: "grid", placeItems: "center",
                background: s.kind === "auto" ? "oklch(0.95 0.04 60)" : s.kind === "import" ? "oklch(0.94 0.04 255)" : "var(--primary-soft)",
                color: s.kind === "auto" ? "oklch(0.5 0.12 60)" : s.kind === "import" ? "oklch(0.45 0.12 255)" : "var(--primary-ink)" }}>
                <Icon name={s.kind === "auto" ? "clock" : s.kind === "import" ? "scan" : "doc"} size={16} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.label}</div>
                <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>{fmtWhen(s.createdAt)} · {countsLine(s.counts)} · {fmtSize(s.sizeBytes)}</div>
              </div>
              <button className="btn" style={iconBtn} title="Télécharger le fichier" onClick={() => download(s)}><Icon name="download" size={15} /></button>
              <Btn kind="quiet" icon="clock" onClick={() => { setRestoreTarget(s); setRestoreText(""); }}>Restaurer</Btn>
              <button className="btn" style={{ ...iconBtn, color: "oklch(0.55 0.18 25)" }} title="Supprimer cette sauvegarde" onClick={() => deleteSnap(s)}><Icon name="trash" size={15} /></button>
            </div>
          ))}
        </>
      )}

      <Drawer open={!!restoreTarget} onClose={() => !restoring && setRestoreTarget(null)} title="Restaurer une sauvegarde"
        sub={restoreTarget ? `« ${restoreTarget.label} » du ${fmtWhen(restoreTarget.createdAt)}` : ""}
        footer={<><Btn kind="quiet" onClick={() => setRestoreTarget(null)} disabled={restoring}>Annuler</Btn>
          <Btn kind="danger" icon="clock" onClick={doRestore} disabled={restoring || restoreText.trim().toUpperCase() !== "RESTAURER"}>{restoring ? "Restauration…" : "Restaurer maintenant"}</Btn></>}>
        {restoreTarget && (
          <div>
            <div style={{ background: "oklch(0.96 0.04 60)", border: "1px solid oklch(0.85 0.07 60)", borderRadius: 10, padding: "12px 14px", fontSize: 13.5, color: "oklch(0.4 0.1 60)", marginBottom: 16 }}>
              Cette action <b>remplace l'intégralité des données actuelles</b> (classes, élèves, évaluations, cotes…) par le contenu de cette sauvegarde. Une sauvegarde automatique de l'état actuel est créée juste avant, donc l'opération reste réversible.
            </div>
            <FormField label="Pour confirmer, tape RESTAURER">
              <TextInput value={restoreText} onChange={(e) => setRestoreText(e.target.value)} placeholder="RESTAURER" />
            </FormField>
          </div>
        )}
      </Drawer>
    </Card>
  );
}
