// Journal.jsx — Module Journal de classe. Lot 5.A horaire + 5.B séances.
import { useEffect, useState } from "react";
import { Btn, Card, Drawer, FormField, Icon, SectionTitle, SegTabs, TextInput, iconBtn } from "../components.jsx";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

const JOURS = [
  { v: 1, court: "Lun", long: "Lundi" },
  { v: 2, court: "Mar", long: "Mardi" },
  { v: 3, court: "Mer", long: "Mercredi" },
  { v: 4, court: "Jeu", long: "Jeudi" },
  { v: 5, court: "Ven", long: "Vendredi" },
];
const dayLong = (w) => (JOURS.find((j) => j.v === w) || {}).long || `Jour ${w}`;
const dayCourt = (w) => (JOURS.find((j) => j.v === w) || {}).court || `J${w}`;
const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

const selectStyle = { fontFamily: "var(--font-ui)", fontSize: 14, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)", minWidth: 150 };
const textareaStyle = { width: "100%", minHeight: 88, border: "1px solid var(--border)", borderRadius: 12, padding: "11px 13px", fontSize: 14, lineHeight: 1.5, color: "var(--ink)", fontFamily: "var(--font-ui)", resize: "vertical", background: "var(--surface)", outline: "none", boxSizing: "border-box" };
const rowStyle = { display: "flex", alignItems: "center", gap: 12, width: "100%", border: "none", borderTop: "1px solid var(--border)", background: "transparent", cursor: "pointer", padding: "11px 16px", textAlign: "left", fontFamily: "var(--font-ui)" };
const badgeStyle = { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "oklch(0.45 0.13 285)", background: "oklch(0.95 0.04 285)", padding: "3px 8px", borderRadius: 999, flex: "none" };

export function ScreenJournal({ klassId, period = "P2" }) {
  const canWrite = useAuth().user?.isAdmin;
  const [classes, setClasses] = useState([]);
  const [selId, setSelId] = useState(klassId || null);
  const [tab, setTab] = useState("horaire");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Horaire (5.A)
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [edit, setEdit] = useState(null);   // { id } | { id: "new", weekday }
  const [draft, setDraft] = useState(null);

  // Séances (5.B)
  const [items, setItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [sEdit, setSEdit] = useState(null);  // l'occurrence éditée
  const [sDraft, setSDraft] = useState(null);

  useEffect(() => {
    api("/classes")
      .then((cs) => { setClasses(cs); setSelId((cur) => cur || klassId || cs[0]?.id || null); })
      .catch((e) => setError(e.message));
  }, [klassId]);

  function reloadItems() {
    if (!selId) return;
    setLoadingItems(true);
    api(`/classes/${selId}/journal?period=${period}`)
      .then((d) => setItems(d.items)).catch((e) => setError(e.message)).finally(() => setLoadingItems(false));
  }
  useEffect(() => {
    if (!selId) return;
    setLoadingSlots(true);
    api(`/classes/${selId}/schedule`).then(setSlots).catch((e) => setError(e.message)).finally(() => setLoadingSlots(false));
  }, [selId]);
  useEffect(() => { if (tab === "seances") reloadItems(); }, [selId, period, tab]); // eslint-disable-line

  // ── Horaire ────────────────────────────────────────────────
  function openNew(weekday) { setEdit({ id: "new", weekday }); setDraft({ weekday, startTime: "", endTime: "" }); }
  function openEdit(slot) { setEdit({ id: slot.id }); setDraft({ weekday: slot.weekday, startTime: slot.startTime, endTime: slot.endTime || "" }); }
  async function saveSlot() {
    if (!canWrite) return;
    setSaving(true); setError(null);
    try {
      const payload = { weekday: Number(draft.weekday), startTime: draft.startTime.trim(), endTime: draft.endTime.trim() || null };
      if (edit.id === "new") { const c = await api(`/classes/${selId}/schedule`, { method: "POST", body: JSON.stringify(payload) }); setSlots((cur) => [...cur, c]); }
      else { const u = await api(`/schedule/${edit.id}`, { method: "PUT", body: JSON.stringify(payload) }); setSlots((cur) => cur.map((s) => (s.id === u.id ? u : s))); }
      setEdit(null);
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  async function removeSlot(slot) {
    if (!canWrite) return;
    try { await api(`/schedule/${slot.id}`, { method: "DELETE" }); setSlots((cur) => cur.filter((s) => s.id !== slot.id)); }
    catch (e) { setError(e.message); }
  }

  // ── Séances ────────────────────────────────────────────────
  function openSeance(item) {
    setSEdit(item);
    setSDraft({ titre: item.titre || "", contenu: item.contenu || "", devoirs: item.devoirs || "", devoirEcheance: item.devoirEcheance || "" });
  }
  async function saveSeance() {
    setSaving(true); setError(null);
    try {
      await api(`/sessions`, { method: "PUT", body: JSON.stringify({
        slotId: sEdit.slotId, date: sEdit.date,
        titre: sDraft.titre, contenu: sDraft.contenu, devoirs: sDraft.devoirs,
        devoirEcheance: sDraft.devoirEcheance || null,
      }) });
      setSEdit(null); reloadItems();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  async function clearSeance() {
    if (!sEdit?.sessionId) { setSEdit(null); return; }
    setSaving(true); setError(null);
    try { await api(`/sessions/${sEdit.sessionId}`, { method: "DELETE" }); setSEdit(null); reloadItems(); }
    catch (e) { setError(e.message); } finally { setSaving(false); }
  }

  const byDay = (w) => slots.filter((s) => s.weekday === w).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const horaireEmpty = !loadingSlots && slots.length === 0;

  return (
    <div className="screen" style={{ maxWidth: 1080 }}>
      <SectionTitle sub="Horaire hebdomadaire, séances et devoirs — basé sur le planning de la classe.">
        Journal de classe
      </SectionTitle>

      <Card style={{ marginBottom: "var(--gap)", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <label style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-soft)" }}>Classe</label>
        <select value={selId || ""} onChange={(e) => setSelId(Number(e.target.value))} style={selectStyle}>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
        <SegTabs tabs={[{ v: "horaire", label: "Horaire" }, { v: "seances", label: "Séances" }]} value={tab} onChange={setTab} />
        <div style={{ flex: 1 }} />
        {tab === "seances" && <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Période {period}</span>}
        {tab === "horaire" && !canWrite && <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
      </Card>

      {error && <Card style={{ marginBottom: "var(--gap)", color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</Card>}

      {/* ── Onglet Horaire ── */}
      {tab === "horaire" && (horaireEmpty ? (
        <Card>
          <div style={{ textAlign: "center", padding: "30px 24px" }}>
            <div style={{ width: 46, height: 46, borderRadius: 12, background: "var(--primary-soft)", color: "var(--primary-ink)", display: "grid", placeItems: "center", margin: "0 auto 13px" }}><Icon name="clock" size={22} stroke={2} /></div>
            <p style={{ fontSize: 14, color: "var(--ink)", fontWeight: 600, margin: "0 0 4px" }}>Aucun horaire défini</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "0 0 16px", maxWidth: 420, marginInline: "auto" }}>
              Ajoutez vos créneaux hebdomadaires (jour + heure). L'agenda et les séances se baseront dessus.
            </p>
            {canWrite && <Btn kind="primary" icon="plus" onClick={() => openNew(1)}>Ajouter un créneau</Btn>}
          </div>
        </Card>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12 }} className="journal-grid">
          {JOURS.map((j) => (
            <Card key={j.v} pad={false} style={{ display: "flex", flexDirection: "column", minHeight: 150 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 13px", borderBottom: "1px solid var(--border)" }}>
                <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>{j.court}</span>
                {canWrite && <button onClick={() => openNew(j.v)} className="btn" style={iconBtn} title={`Ajouter un créneau le ${j.long}`}><Icon name="plus" size={15} /></button>}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7, padding: 11, flex: 1 }}>
                {byDay(j.v).length === 0 && <span style={{ fontSize: 12, color: "var(--ink-soft)", textAlign: "center", paddingTop: 14 }}>—</span>}
                {byDay(j.v).map((s) => (
                  <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--surface-2)", borderRadius: 9, padding: "7px 9px" }}>
                    <span style={{ fontFamily: "var(--font-num)", fontSize: 12.5, fontWeight: 600, color: "var(--ink)", flex: 1 }}>{s.startTime}{s.endTime ? `–${s.endTime}` : ""}</span>
                    {canWrite && <>
                      <button onClick={() => openEdit(s)} className="btn" style={iconBtn} title="Modifier"><Icon name="edit" size={13} /></button>
                      <button onClick={() => removeSlot(s)} className="btn" style={iconBtn} title="Supprimer"><Icon name="trash" size={13} /></button>
                    </>}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ))}

      {/* ── Onglet Séances ── */}
      {tab === "seances" && (
        loadingItems ? <Card><p style={{ color: "var(--ink-soft)", margin: 0 }}>Chargement…</p></Card>
        : slots.length === 0 ? <Card><p style={{ fontSize: 14, color: "var(--ink-soft)", margin: 0 }}>Définissez d'abord l'<b>horaire</b> de la classe pour générer les séances.</p></Card>
        : items.length === 0 ? <Card><p style={{ fontSize: 14, color: "var(--ink-soft)", margin: 0 }}>Aucune séance sur la période {period}.</p></Card>
        : <Card pad={false}>
            {items.map((it) => (
              <button key={`${it.slotId}|${it.date}`} onClick={() => openSeance(it)} className="rowbtn" style={rowStyle}>
                <span style={{ width: 92, flex: "none", display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)" }}>{dayCourt(it.weekday)} {ddmm(it.date)}</span>
                  <span style={{ fontFamily: "var(--font-num)", fontSize: 11.5, color: "var(--ink-soft)" }}>{it.startTime}{it.endTime ? `–${it.endTime}` : ""}</span>
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: it.filled ? 600 : 500, color: it.filled ? "var(--ink)" : "var(--ink-soft)" }}>
                    {it.titre || (it.filled ? "(sans titre)" : "À compléter")}
                  </span>
                  {it.contenu && <span style={{ display: "block", fontSize: 12.5, color: "var(--ink-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.contenu}</span>}
                </span>
                {it.devoirs && <span style={badgeStyle} title={it.devoirs}><Icon name="doc" size={12} />Devoirs</span>}
                <span style={{ width: 8, height: 8, borderRadius: "50%", flex: "none", background: it.filled ? "oklch(0.6 0.13 150)" : "var(--border)" }} />
                <Icon name="chevR" size={16} />
              </button>
            ))}
          </Card>
      )}

      {/* Drawer horaire */}
      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id === "new" ? "Nouveau créneau" : "Modifier le créneau"}
        sub="L'horaire alimente le journal de classe et l'agenda."
        footer={<><Btn kind="quiet" onClick={() => setEdit(null)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={saveSlot} disabled={saving || !draft?.startTime}>{saving ? "…" : "Enregistrer"}</Btn></>}>
        {draft && (
          <div>
            <FormField label="Jour">
              <select value={draft.weekday} onChange={(e) => setDraft({ ...draft, weekday: Number(e.target.value) })} style={{ ...selectStyle, width: "100%" }}>
                {JOURS.map((j) => <option key={j.v} value={j.v}>{j.long}</option>)}
              </select>
            </FormField>
            <FormField label="Heure de début" hint="Format 24 h, ex. 09:00.">
              <TextInput value={draft.startTime} placeholder="09:00" onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} style={{ width: 140 }} />
            </FormField>
            <FormField label="Heure de fin (optionnel)" hint="Doit être après l'heure de début.">
              <TextInput value={draft.endTime} placeholder="09:50" onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} style={{ width: 140 }} />
            </FormField>
          </div>
        )}
      </Drawer>

      {/* Drawer séance */}
      <Drawer open={!!sEdit} onClose={() => setSEdit(null)}
        title={sEdit ? `Séance — ${dayLong(sEdit.weekday)} ${ddmm(sEdit.date)}` : ""}
        sub={sEdit ? `${sEdit.startTime}${sEdit.endTime ? "–" + sEdit.endTime : ""}` : ""}
        footer={<div style={{ display: "flex", gap: 8, width: "100%", alignItems: "center" }}>
          {sEdit?.sessionId && <Btn kind="ghost" icon="trash" onClick={clearSeance} disabled={saving}>Effacer</Btn>}
          <div style={{ flex: 1 }} />
          <Btn kind="quiet" onClick={() => setSEdit(null)}>Annuler</Btn>
          <Btn kind="primary" icon="check" onClick={saveSeance} disabled={saving}>{saving ? "…" : "Enregistrer"}</Btn>
        </div>}>
        {sDraft && (
          <div>
            <FormField label="Titre / thème">
              <TextInput value={sDraft.titre} placeholder="ex. Théorème de Pythagore" onChange={(e) => setSDraft({ ...sDraft, titre: e.target.value })} />
            </FormField>
            <FormField label="Ce qui a été vu">
              <textarea value={sDraft.contenu} onChange={(e) => setSDraft({ ...sDraft, contenu: e.target.value })} style={textareaStyle} placeholder="Contenu de la séance…" />
            </FormField>
            <FormField label="Devoirs">
              <textarea value={sDraft.devoirs} onChange={(e) => setSDraft({ ...sDraft, devoirs: e.target.value })} style={textareaStyle} placeholder="Travail à faire…" />
            </FormField>
            <FormField label="Échéance des devoirs (optionnel)">
              <input type="date" value={sDraft.devoirEcheance} onChange={(e) => setSDraft({ ...sDraft, devoirEcheance: e.target.value })} style={{ ...selectStyle, width: 180 }} />
            </FormField>
          </div>
        )}
      </Drawer>
    </div>
  );
}
