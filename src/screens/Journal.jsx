// Journal.jsx — Module Journal de classe. Lot 5.A : horaire hebdomadaire.
// Les séances et l'agenda (5.B/5.C) se grefferont sur cet horaire.
import { useEffect, useState } from "react";
import { Btn, Card, Drawer, FormField, Icon, SectionTitle, TextInput, iconBtn } from "../components.jsx";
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

export function ScreenJournal({ klassId }) {
  const canWrite = useAuth().user?.isAdmin;
  const [classes, setClasses] = useState([]);
  const [selId, setSelId] = useState(klassId || null);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [edit, setEdit] = useState(null); // { id } | { id: "new", weekday }
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api("/classes")
      .then((cs) => { setClasses(cs); setSelId((cur) => cur || klassId || cs[0]?.id || null); })
      .catch((e) => setError(e.message));
  }, [klassId]);

  useEffect(() => {
    if (!selId) return;
    setLoading(true);
    api(`/classes/${selId}/schedule`)
      .then((s) => setSlots(s))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [selId]);

  function openNew(weekday) {
    setEdit({ id: "new", weekday });
    setDraft({ weekday, startTime: "", endTime: "" });
  }
  function openEdit(slot) {
    setEdit({ id: slot.id });
    setDraft({ weekday: slot.weekday, startTime: slot.startTime, endTime: slot.endTime || "" });
  }

  async function save() {
    if (!canWrite) return;
    setSaving(true); setError(null);
    try {
      const payload = { weekday: Number(draft.weekday), startTime: draft.startTime.trim(), endTime: draft.endTime.trim() || null };
      if (edit.id === "new") {
        const created = await api(`/classes/${selId}/schedule`, { method: "POST", body: JSON.stringify(payload) });
        setSlots((cur) => [...cur, created]);
      } else {
        const updated = await api(`/schedule/${edit.id}`, { method: "PUT", body: JSON.stringify(payload) });
        setSlots((cur) => cur.map((s) => (s.id === updated.id ? updated : s)));
      }
      setEdit(null);
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function remove(slot) {
    if (!canWrite) return;
    try {
      await api(`/schedule/${slot.id}`, { method: "DELETE" });
      setSlots((cur) => cur.filter((s) => s.id !== slot.id));
    } catch (e) { setError(e.message); }
  }

  const byDay = (w) => slots.filter((s) => s.weekday === w).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const empty = !loading && slots.length === 0;

  return (
    <div className="screen" style={{ maxWidth: 1080 }}>
      <SectionTitle sub="Horaire hebdomadaire du cours — sert de base au journal de classe et à l'agenda.">
        Journal — horaire
      </SectionTitle>

      <Card style={{ marginBottom: "var(--gap)", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <label style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-soft)" }}>Classe</label>
        <select value={selId || ""} onChange={(e) => setSelId(Number(e.target.value))}
          style={{ fontFamily: "var(--font-ui)", fontSize: 14, padding: "8px 12px", borderRadius: 10,
            border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)", minWidth: 160 }}>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
        <div style={{ flex: 1 }} />
        {!canWrite && <span style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic" }}>Réservé aux administrateurs</span>}
      </Card>

      {error && <Card style={{ marginBottom: "var(--gap)", color: "oklch(0.52 0.16 25)", fontSize: 13 }}>{error}</Card>}

      {empty ? (
        <Card>
          <div style={{ textAlign: "center", padding: "30px 24px" }}>
            <div style={{ width: 46, height: 46, borderRadius: 12, background: "var(--primary-soft)", color: "var(--primary-ink)",
              display: "grid", placeItems: "center", margin: "0 auto 13px" }}><Icon name="clock" size={22} stroke={2} /></div>
            <p style={{ fontSize: 14, color: "var(--ink)", fontWeight: 600, margin: "0 0 4px" }}>Aucun horaire défini</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "0 0 16px", maxWidth: 420, marginInline: "auto" }}>
              Ajoutez vos créneaux hebdomadaires (jour + heure). L'agenda et le journal de classe se baseront dessus.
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
                    <span style={{ fontFamily: "var(--font-num)", fontSize: 12.5, fontWeight: 600, color: "var(--ink)", flex: 1 }}>
                      {s.startTime}{s.endTime ? `–${s.endTime}` : ""}
                    </span>
                    {canWrite && <>
                      <button onClick={() => openEdit(s)} className="btn" style={iconBtn} title="Modifier"><Icon name="edit" size={13} /></button>
                      <button onClick={() => remove(s)} className="btn" style={iconBtn} title="Supprimer"><Icon name="trash" size={13} /></button>
                    </>}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id === "new" ? "Nouveau créneau" : "Modifier le créneau"}
        sub="L'horaire alimente le journal de classe et l'agenda."
        footer={<><Btn kind="quiet" onClick={() => setEdit(null)}>Annuler</Btn><Btn kind="primary" icon="check" onClick={save} disabled={saving || !draft?.startTime}>{saving ? "…" : "Enregistrer"}</Btn></>}>
        {draft && (
          <div>
            <FormField label="Jour">
              <select value={draft.weekday} onChange={(e) => setDraft({ ...draft, weekday: Number(e.target.value) })}
                style={{ fontFamily: "var(--font-ui)", fontSize: 14, padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)", width: "100%" }}>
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
    </div>
  );
}
