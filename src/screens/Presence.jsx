// Presence.jsx — appel de présence (lot 1 : cours de l'horaire).
//
// Principe d'encodage : TOUT LE MONDE EST PRÉSENT par défaut, on ne touche que
// les exceptions. Coût cible : 3 gestes (pastille, absent, absent).
// Les pastilles vivent dans la prop `right` de TopBar — aucune navigation.
import { useCallback, useEffect, useState } from "react";
import { Avatar, Btn, Drawer, Icon, SegTabs, TextInput, inputStyle } from "../components.jsx";
import { api } from "../api.js";

// Date et heure LOCALES (jamais toISOString : il bascule en UTC et peut
// changer de jour en soirée).
function nowParts() {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`,
    hhmm: `${p2(d.getHours())}:${p2(d.getMinutes())}`,
  };
}

// Cours précédent / en cours / suivant. Les heures sont des "HH:MM" zéro-paddées :
// l'ordre lexical vaut l'ordre chronologique (même règle que côté serveur).
function pickCourses(courses, hhmm) {
  const sorted = [...courses].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const current = sorted.find((c) => c.startTime <= hhmm && (c.endTime ?? "23:59") > hhmm) ?? null;
  const before = sorted.filter((c) => c.startTime <= hhmm && c !== current);
  return {
    prev: before.length ? before[before.length - 1] : null,
    current,
    next: sorted.find((c) => c.startTime > hhmm) ?? null,
  };
}

// Les 4 situations hors horaire (le titre reste librement modifiable).
const TYPES = ["Remédiation", "Retenue", "Sortie", "Remplacement"];

// Repli si le catalogue BehaviorMotif est vide (base neuve).
const MOTIF_DEFAUT = { label: "Participation active", category: "pos" };

const CYCLE = { present: "absent", absent: "retard", retard: "present" };
const TONE = {
  present: { bg: "var(--surface)", fg: "var(--ink)", bord: "var(--border)", label: "" },
  absent: { bg: "oklch(0.96 0.05 25)", fg: "oklch(0.48 0.16 25)", bord: "oklch(0.85 0.09 25)", label: "Absent" },
  retard: { bg: "oklch(0.96 0.06 70)", fg: "oklch(0.48 0.13 70)", bord: "oklch(0.86 0.09 70)", label: "Retard" },
};

export function PresenceBar({ klass }) {
  const [day, setDay] = useState(null);
  const [tick, setTick] = useState(nowParts());
  const [openSlot, setOpenSlot] = useState(null);
  const [ponctuelle, setPonctuelle] = useState(null); // null = fermé, {} = nouvelle, {…} = existante

  const klassId = klass?.id;

  const load = useCallback(() => {
    if (!klassId) return;
    const { date } = nowParts();
    api(`/classes/${klassId}/presence/day?date=${date}`)
      .then(setDay)
      .catch(() => setDay(null));
  }, [klassId]);

  useEffect(() => { load(); }, [load]);

  // Re-cadre les pastilles au fil des heures de cours.
  useEffect(() => {
    const t = setInterval(() => setTick(nowParts()), 60000);
    return () => clearInterval(t);
  }, []);

  if (!klassId || !day) return null;

  const { prev, current, next } = pickCourses(day.courses, tick.hhmm);
  const cours = day.courses.find((c) => c.slotId === openSlot) || null;

  const pastilles = [
    ["Précédent", prev],
    ["En cours", current],
    ["Suivant", next],
  ].filter(([, c]) => c);

  return (
    <>
      {pastilles.length === 0 ? (
        <span style={{ fontSize: 12, color: "var(--ink-soft)", whiteSpace: "nowrap" }}>
          Aucun cours aujourd'hui
        </span>
      ) : (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {pastilles.map(([label, c]) => {
            const fait = !!c.presenceAt;
            const n = c.exceptions.length;
            return (
              <button
                key={c.slotId}
                onClick={() => setOpenSlot(c.slotId)}
                title={`${label} · ${c.startTime}${fait ? " · appel fait" : " · appel à faire"}`}
                style={{
                  minHeight: 44, padding: "5px 11px", borderRadius: 10, cursor: "pointer",
                  fontFamily: "var(--font-ui)", textAlign: "left", lineHeight: 1.15,
                  border: `1px solid ${fait ? "oklch(0.85 0.08 150)" : "var(--border)"}`,
                  background: fait ? "oklch(0.96 0.05 150)" : "var(--surface-2)",
                  color: fait ? "oklch(0.42 0.12 150)" : "var(--ink-soft)",
                }}
              >
                <span style={{ display: "block", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3, opacity: 0.75 }}>
                  {label}
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 700, fontFamily: "var(--font-num)" }}>
                  {c.startTime}
                  {fait && <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}><Icon name="check" size={12} stroke={2.5} />{n}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Séances hors horaire déjà encodées, puis le bouton d'ajout. */}
      {day.ponctuelles?.map((p) => (
        <button
          key={p.sessionId}
          onClick={() => setPonctuelle(p)}
          title={`${p.titre || "Hors horaire"} · ${p.startTime}`}
          style={{
            minHeight: 44, padding: "5px 11px", borderRadius: 10, cursor: "pointer",
            fontFamily: "var(--font-ui)", textAlign: "left", lineHeight: 1.15,
            border: "1px solid var(--ai-border)", background: "var(--ai-soft)", color: "var(--ai-ink)",
          }}
        >
          <span style={{ display: "block", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3, opacity: 0.75 }}>
            Hors horaire
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "var(--font-num)" }}>{p.startTime}</span>
        </button>
      ))}

      <button
        onClick={() => setPonctuelle({})}
        title="Appel hors horaire (remédiation, retenue, sortie, remplacement)"
        style={{
          minHeight: 44, minWidth: 44, borderRadius: 10, cursor: "pointer", display: "grid", placeItems: "center",
          border: "1px dashed var(--border)", background: "var(--surface)", color: "var(--ink-soft)",
        }}
      >
        <Icon name="plus" size={18} stroke={2} />
      </button>

      <PresenceDrawer
        cours={cours}
        roster={day.roster}
        date={day.date}
        onClose={() => setOpenSlot(null)}
        onSaved={load}
      />

      <PonctuelleDrawer
        etat={ponctuelle}
        klassId={klassId}
        date={day.date}
        heureDefaut={tick.hhmm}
        onClose={() => setPonctuelle(null)}
        onSaved={load}
      />
    </>
  );
}

function PresenceDrawer({ cours, roster, date, onClose, onSaved }) {
  // draft : studentId -> "absent" | "retard". Absent de la map = présent.
  const [draft, setDraft] = useState({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState("presence");
  const [motifs, setMotifs] = useState([]);
  const [motifActif, setMotifActif] = useState(MOTIF_DEFAUT);
  const [parts, setParts] = useState({}); // "studentId|motif" -> true
  const [justifs, setJustifs] = useState({}); // studentId -> { id, justifie }

  useEffect(() => {
    if (!cours) return;
    const d = {};
    for (const e of cours.exceptions) d[e.studentId] = e.statut;
    setDraft(d);
    const p = {};
    for (const b of cours.participations || []) p[`${b.studentId}|${b.motif}`] = true;
    setParts(p);
    const j = {};
    for (const e of cours.exceptions) if (e.statut === "absent") j[e.studentId] = { id: e.id, justifie: e.justifie };
    setJustifs(j);
    setDirty(false);
    setError(null);
  }, [cours]);

  // Catalogue de motifs partagé avec l'écran Élèves (BehaviorMotif).
  useEffect(() => {
    if (mode !== "participation" || motifs.length) return;
    api("/admin/motifs")
      .then((m) => { setMotifs(m); if (m.length) setMotifActif(m.find((x) => x.category === "pos") || m[0]); })
      .catch(() => setMotifs([]));
  }, [mode, motifs.length]);

  if (!cours) return null;

  function cycle(studentId) {
    setDraft((prev) => {
      const suivant = CYCLE[prev[studentId] ?? "present"];
      const next = { ...prev };
      if (suivant === "present") delete next[studentId];
      else next[studentId] = suivant;
      return next;
    });
    setDirty(true);
  }

  async function save({ close } = { close: true }) {
    setSaving(true);
    setError(null);
    try {
      const exceptions = Object.entries(draft).map(([studentId, statut]) => ({ studentId: Number(studentId), statut }));
      const res = await api("/presence", { method: "PUT", body: JSON.stringify({ slotId: cours.slotId, date, exceptions }) });
      setDirty(false);
      onSaved();
      if (close) onClose();
      return res;
    } catch (e) {
      setError(e.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  // Filet : fermer le tiroir (y compris en cliquant le fond) enregistre au lieu
  // de perdre l'appel en silence.
  function handleClose() {
    if (dirty && !saving) save({ close: true });
    else onClose();
  }

  // La participation s'attache à une séance : si l'appel n'a pas encore été
  // enregistré, on l'enregistre d'abord (sans fermer) pour obtenir la séance.
  async function ensureSession() {
    if (cours.sessionId) return cours.sessionId;
    const res = await save({ close: false });
    return res?.sessionId ?? null;
  }

  async function toggleParticipation(studentId) {
    const cle = `${studentId}|${motifActif.label}`;
    const bascule = () => setParts((prev) => {
      const next = { ...prev };
      if (next[cle]) delete next[cle];
      else next[cle] = true;
      return next;
    });
    bascule(); // retour visuel immédiat
    try {
      const sid = await ensureSession();
      if (!sid) throw new Error("Séance indisponible.");
      await api(`/presence/${sid}/participation`, {
        method: "POST",
        body: JSON.stringify({ studentId, type: motifActif.category, motif: motifActif.label }),
      });
    } catch (e) {
      bascule(); // annule le retour visuel
      setError(e.message || "Note impossible.");
    }
  }

  // Le justificatif arrive après le cours : on qualifie l'absence sans la
  // réécrire. Sans effet sur les cotes — l'indice reste en lecture seule.
  async function toggleJustifie(studentId) {
    const cur = justifs[studentId];
    if (!cur) return;
    const nouveau = !cur.justifie;
    setJustifs((p) => ({ ...p, [studentId]: { ...cur, justifie: nouveau } }));
    try {
      await api(`/attendance/${cur.id}/justifie`, { method: "PUT", body: JSON.stringify({ justifie: nouveau }) });
    } catch (e) {
      setJustifs((p) => ({ ...p, [studentId]: cur }));
      setError(e.message || "Justification impossible.");
    }
  }

  const absents = Object.keys(draft).length;
  const presents = roster.length - absents;
  const nbAbsences = Object.keys(justifs).length;

  return (
    <Drawer
      open
      onClose={handleClose}
      title={`Appel — ${cours.startTime}`}
      sub={`${roster.length} élèves · ${cours.presenceAt ? "appel déjà fait" : "appel à faire"}`}
      width={520}
      footer={
        <>
          {error
            ? <span style={{ fontSize: 12.5, color: "oklch(0.55 0.16 25)", marginRight: "auto" }}>{error}</span>
            : <span style={{ fontSize: 12.5, color: "var(--ink-soft)", marginRight: "auto" }}>{presents} présents · {absents} exception{absents > 1 ? "s" : ""}</span>}
          <Btn kind="primary" icon="check" onClick={() => save()} disabled={saving}>
            {saving ? "Enregistrement…" : `Valider (${presents}/${roster.length})`}
          </Btn>
        </>
      }
    >
      <div style={{ marginBottom: 12 }}>
        <SegTabs size="sm" value={mode} onChange={setMode}
          tabs={[
            { v: "presence", label: "Présence" },
            { v: "participation", label: "Participation" },
            ...(nbAbsences ? [{ v: "justif", label: `Justifier (${nbAbsences})` }] : []),
          ]} />
      </div>

      {mode === "presence" ? (
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px", lineHeight: 1.5 }}>
          Tout le monde est <b>présent</b> par défaut. Touchez uniquement les exceptions :
          un appui fait défiler <b>absent</b> → <b>retard</b> → présent.
        </p>
      ) : mode === "justif" ? (
        <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px", lineHeight: 1.5 }}>
          Le justificatif arrive après le cours. Un appui bascule l'absence en
          <b> justifiée</b>. Sans effet sur les cotes.
        </p>
      ) : (
        <>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 10px", lineHeight: 1.5 }}>
            Choisissez un motif, puis touchez les élèves concernés — <b>présents compris</b>.
            Un second appui retire la note.
          </p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
            {(motifs.length ? motifs : [MOTIF_DEFAUT]).map((m) => {
              const on = m.label === motifActif.label;
              const teinte = m.category === "neg" ? "25" : m.category === "neutre" ? "255" : "150";
              return (
                <button key={m.label} onClick={() => setMotifActif(m)}
                  style={{ minHeight: 36, padding: "6px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "var(--font-ui)",
                    fontSize: 12.5, fontWeight: 600,
                    border: `1px solid ${on ? `oklch(0.75 0.1 ${teinte})` : "var(--border)"}`,
                    background: on ? `oklch(0.95 0.05 ${teinte})` : "var(--surface-2)",
                    color: on ? `oklch(0.42 0.13 ${teinte})` : "var(--ink-soft)" }}>
                  {m.label}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {(mode === "justif" ? roster.filter((s) => justifs[s.id]) : roster).map((s) => {
          const statut = draft[s.id] ?? "present";
          const marque = !!parts[`${s.id}|${motifActif.label}`];
          const justifie = justifs[s.id]?.justifie;
          const t = mode === "participation"
            ? (marque ? { bg: "var(--ai-soft)", fg: "var(--ai-ink)", bord: "var(--ai-border)", label: motifActif.label }
                      : { bg: "var(--surface)", fg: "var(--ink)", bord: "var(--border)", label: "" })
            : mode === "justif"
            ? (justifie ? { bg: "oklch(0.96 0.05 150)", fg: "oklch(0.42 0.12 150)", bord: "oklch(0.85 0.08 150)", label: "Justifiée" }
                        : { bg: "oklch(0.96 0.05 25)", fg: "oklch(0.48 0.16 25)", bord: "oklch(0.85 0.09 25)", label: "Non justifiée" })
            : TONE[statut];
          return (
            <button
              key={s.id}
              onClick={() => (mode === "participation" ? toggleParticipation(s.id) : mode === "justif" ? toggleJustifie(s.id) : cycle(s.id))}
              style={{
                display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 56,
                padding: "8px 12px", borderRadius: 11, cursor: "pointer", textAlign: "left",
                fontFamily: "var(--font-ui)", border: `1px solid ${t.bord}`, background: t.bg,
                color: t.fg, transition: "background .12s",
              }}
            >
              <Avatar student={s} size={32} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                <b style={{ textTransform: "uppercase" }}>{s.nom}</b> {s.prenom}
              </span>
              {t.label && (
                <span style={{ fontSize: 11.5, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: "var(--surface)", color: t.fg, flex: "none" }}>
                  {t.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Drawer>
  );
}

// ── Appel HORS HORAIRE ──────────────────────────────────────────────────────
// Remédiation, retenue, sortie, remplacement. Les participants peuvent venir de
// plusieurs classes, donc rien ne se déduit : on écrit une ligne par
// participant, présents compris.
// Deux temps volontairement séparés — « Qui participe » puis « Appel » — pour
// que chaque ligne ne porte QU'UNE cible : un appui à côté ne peut pas créer
// une donnée fantôme.
function PonctuelleDrawer({ etat, klassId, date, heureDefaut, onClose, onSaved }) {
  const [classes, setClasses] = useState([]);
  const [titre, setTitre] = useState("");
  const [heure, setHeure] = useState("");
  const [sel, setSel] = useState({}); // studentId -> statut (absent de la map = ne participe pas)
  const [onglet, setOnglet] = useState("qui");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const existante = etat && etat.sessionId ? etat : null;

  useEffect(() => {
    if (!etat) return;
    setError(null);
    setOnglet("qui");
    setTitre(etat.titre || "");
    setHeure(etat.startTime || heureDefaut);
    const d = {};
    for (const p of etat.participants || []) d[p.studentId] = p.statut;
    setSel(d);
    api("/roster").then(setClasses).catch(() => setClasses([]));
  }, [etat, heureDefaut]);

  if (!etat) return null;

  const ids = Object.keys(sel).map(Number);
  const tousEleves = classes.flatMap((c) => c.students.map((s) => ({ ...s, klassNom: c.nom })));
  const participants = tousEleves.filter((s) => ids.includes(s.id));

  function toggle(studentId) {
    setSel((prev) => {
      const next = { ...prev };
      if (next[studentId]) delete next[studentId];
      else next[studentId] = "present";
      return next;
    });
  }

  function toggleClasse(c) {
    const tous = c.students.every((s) => sel[s.id]);
    setSel((prev) => {
      const next = { ...prev };
      for (const s of c.students) {
        if (tous) delete next[s.id];
        else if (!next[s.id]) next[s.id] = "present";
      }
      return next;
    });
  }

  function cycle(studentId) {
    setSel((prev) => ({ ...prev, [studentId]: CYCLE[prev[studentId] ?? "present"] }));
  }

  async function save() {
    if (!ids.length) { setError("Choisissez au moins un participant."); return; }
    setSaving(true);
    setError(null);
    try {
      await api("/presence/ponctuelle", {
        method: "PUT",
        body: JSON.stringify({
          klassId, date, startTime: heure, titre: titre.trim(),
          participants: Object.entries(sel).map(([id, statut]) => ({ studentId: Number(id), statut })),
        }),
      });
      onSaved();
      onClose();
    } catch (e) {
      setError(e.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function supprimer() {
    setSaving(true);
    try {
      await api(`/presence/${existante.sessionId}`, { method: "DELETE" });
      onSaved();
      onClose();
    } catch (e) {
      setError(e.message || "Suppression impossible.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={existante ? "Modifier l'appel hors horaire" : "Appel hors horaire"}
      sub={`${date} · ${ids.length} participant${ids.length > 1 ? "s" : ""}`}
      width={520}
      footer={
        <>
          {error
            ? <span style={{ fontSize: 12.5, color: "oklch(0.55 0.16 25)", marginRight: "auto" }}>{error}</span>
            : <span style={{ fontSize: 12.5, color: "var(--ink-soft)", marginRight: "auto" }}>{ids.length} participant{ids.length > 1 ? "s" : ""}</span>}
          {existante && <Btn kind="ghost" icon="trash" onClick={supprimer} disabled={saving}>Effacer</Btn>}
          <Btn kind="primary" icon="check" onClick={save} disabled={saving || !ids.length}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Btn>
        </>
      }
    >
      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <TextInput value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Intitulé (ex. : Sortie musée)" style={{ flex: 1, minWidth: 180 }} />
        <input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} style={{ ...inputStyle, width: 120 }} />
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {TYPES.map((t) => (
          <button key={t} onClick={() => setTitre(t)}
            style={{ minHeight: 36, padding: "6px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "var(--font-ui)",
              fontSize: 12.5, fontWeight: 600, border: "1px solid var(--border)",
              background: titre === t ? "var(--primary-soft)" : "var(--surface-2)",
              color: titre === t ? "var(--primary-ink)" : "var(--ink-soft)" }}>
            {t}
          </button>
        ))}
      </div>

      <div style={{ marginBottom: 14 }}>
        <SegTabs size="sm" value={onglet} onChange={setOnglet}
          tabs={[{ v: "qui", label: "Qui participe" }, { v: "appel", label: `Appel (${ids.length})` }]} />
      </div>

      {onglet === "qui" ? (
        classes.map((c) => {
          const tous = c.students.length > 0 && c.students.every((s) => sel[s.id]);
          return (
            <div key={c.id} style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{c.nom}</span>
                <button onClick={() => toggleClasse(c)}
                  style={{ minHeight: 36, padding: "5px 11px", borderRadius: 9, cursor: "pointer", fontFamily: "var(--font-ui)",
                    fontSize: 12, fontWeight: 600, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink-soft)" }}>
                  {tous ? "Aucun" : "Toute la classe"}
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {c.students.map((s) => {
                  const dedans = !!sel[s.id];
                  return (
                    <button key={s.id} onClick={() => toggle(s.id)}
                      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48,
                        padding: "6px 12px", borderRadius: 10, cursor: "pointer", textAlign: "left", fontFamily: "var(--font-ui)",
                        border: `1px solid ${dedans ? "var(--primary)" : "var(--border)"}`,
                        background: dedans ? "var(--primary-soft)" : "var(--surface)",
                        color: dedans ? "var(--primary-ink)" : "var(--ink-soft)" }}>
                      <span style={{ width: 18, flex: "none" }}>{dedans && <Icon name="check" size={16} stroke={2.5} />}</span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <b style={{ textTransform: "uppercase" }}>{s.nom}</b> {s.prenom}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })
      ) : participants.length === 0 ? (
        <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Choisissez d'abord les participants.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {participants.map((s) => {
            const statut = sel[s.id] ?? "present";
            const t = TONE[statut];
            return (
              <button key={s.id} onClick={() => cycle(s.id)}
                style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 56,
                  padding: "8px 12px", borderRadius: 11, cursor: "pointer", textAlign: "left", fontFamily: "var(--font-ui)",
                  border: `1px solid ${t.bord}`, background: t.bg, color: t.fg }}>
                <Avatar student={s} size={32} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  <b style={{ textTransform: "uppercase" }}>{s.nom}</b> {s.prenom}
                  <span style={{ fontSize: 11.5, opacity: 0.7 }}> · {s.klassNom}</span>
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: "var(--surface)", color: t.fg, flex: "none" }}>
                  {t.label || "Présent"}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Drawer>
  );
}
