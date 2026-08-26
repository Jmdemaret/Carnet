// Absences.jsx — consultation, suivi et encodage central des absences.
//
// Tout est présenté par JOURNÉE, jamais par heure de cours : un mot des parents
// couvre une journée, et afficher sept lignes pour une seule journée manquée
// donnerait une image fausse de l'assiduité.
import { useCallback, useEffect, useState } from "react";
import { Avatar, Btn, Card, Drawer, Icon, SectionTitle, SegTabs, inputStyle } from "../components.jsx";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

const p2 = (n) => String(n).padStart(2, "0");
const isoOf = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
function ilYaJours(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoOf(d);
}
const jjmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

const ORIGINE = {
  annoncee: { label: "Annoncée", aide: "Encodée au secrétariat — l'appel n'a pas encore été fait" },
  constatee: { label: "Constatée", aide: "Relevée en classe par le professeur" },
  mixte: { label: "Mixte", aide: "En partie annoncée, en partie constatée en classe" },
};

export function ScreenAbsences({ klass }) {
  const estAdmin = useAuth().user?.isAdmin === true;
  const [portee, setPortee] = useState("classe"); // classe | toutes
  const [from, setFrom] = useState(ilYaJours(30));
  const [to, setTo] = useState(isoOf(new Date()));
  const [alertesSeules, setAlertesSeules] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [encodage, setEncodage] = useState(false);

  const klassId = klass?.id;
  const toutes = portee === "toutes" && estAdmin;

  const load = useCallback(() => {
    if (!toutes && !klassId) return;
    const q = new URLSearchParams({ from, to });
    if (!toutes) q.set("klassId", String(klassId));
    setError(null);
    api(`/absences?${q}`).then(setData).catch((e) => { setError(e.message); setData(null); });
  }, [toutes, klassId, from, to]);

  useEffect(() => { load(); }, [load]);

  async function basculerJustifie(jour) {
    try {
      await api("/absences/justifie", {
        method: "PUT",
        body: JSON.stringify({ studentId: jour.studentId, date: jour.date, justifie: !jour.justifie }),
      });
      load();
    } catch (e) { setError(e.message); }
  }

  async function annuler(jour) {
    if (!window.confirm(`Annuler l'absence de ${jour.prenom} ${jour.nom} du ${jjmm(jour.date)} ?\n\nSeules les heures annoncées au secrétariat seront retirées : ce qu'un professeur a constaté en classe est conservé.`)) return;
    try {
      const r = await api("/absences", { method: "DELETE", body: JSON.stringify({ studentId: jour.studentId, date: jour.date }) });
      if (r.conservees) setError(`${r.supprimees} heure(s) retirée(s). ${r.conservees} constatée(s) en classe ont été conservées.`);
      load();
    } catch (e) { setError(e.message); }
  }

  const jours = (data?.jours || []).filter((j) => !alertesSeules || j.alerte);
  const nbAlertes = (data?.jours || []).filter((j) => j.alerte).length;
  const nbNonJustifiees = (data?.jours || []).filter((j) => j.absences && !j.justifie).length;

  return (
    <div className="screen">
      <SectionTitle sub="Regroupées par journée — un justificatif couvre la journée, pas chaque heure de cours.">
        Absences
      </SectionTitle>

      {/* Filtres */}
      <Card style={{ marginBottom: "var(--gap)", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        {estAdmin && (
          <SegTabs size="sm" value={portee} onChange={setPortee}
            tabs={[{ v: "classe", label: klass ? `Classe ${klass.nom}` : "Ma classe" }, { v: "toutes", label: "Toutes les classes" }]} />
        )}
        <label style={{ fontSize: 12.5, color: "var(--ink-soft)", display: "inline-flex", alignItems: "center", gap: 6 }}>
          Du <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ ...inputStyle, width: 150, padding: "6px 9px" }} />
        </label>
        <label style={{ fontSize: 12.5, color: "var(--ink-soft)", display: "inline-flex", alignItems: "center", gap: 6 }}>
          au <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ ...inputStyle, width: 150, padding: "6px 9px" }} />
        </label>
        <button onClick={() => setAlertesSeules((v) => !v)}
          style={{ minHeight: 36, padding: "6px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "var(--font-ui)",
            fontSize: 12.5, fontWeight: 700,
            border: `1px solid ${alertesSeules ? "oklch(0.8 0.1 25)" : "var(--border)"}`,
            background: alertesSeules ? "oklch(0.96 0.05 25)" : "var(--surface-2)",
            color: alertesSeules ? "oklch(0.48 0.16 25)" : "var(--ink-soft)" }}>
          À relancer ({nbAlertes})
        </button>
        <div style={{ flex: 1 }} />
        <Btn kind="primary" icon="plus" onClick={() => setEncodage(true)} disabled={!klassId}>Encoder une absence</Btn>
      </Card>

      {error && (
        <Card style={{ marginBottom: "var(--gap)", borderColor: "oklch(0.85 0.08 25)", background: "oklch(0.98 0.02 25)", fontSize: 13, color: "oklch(0.48 0.16 25)" }}>
          {error}
        </Card>
      )}

      {/* Compteurs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "var(--gap)", marginBottom: "var(--gap)" }}>
        <Compteur label="Journées d'absence" valeur={data ? data.jours.filter((j) => j.absences).length : "—"} />
        <Compteur label="Non justifiées" valeur={data ? nbNonJustifiees : "—"} teinte="60" />
        <Compteur label="À relancer" valeur={data ? nbAlertes : "—"} teinte="25"
          aide={data ? `Sans justificatif après ${data.seuilAlerte} jours ouvrables` : null} />
      </div>

      {/* Liste */}
      <Card pad={false}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) 90px minmax(0,1.4fr) 120px 150px", padding: "12px 18px", fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
          <span>Élève</span><span>Jour</span><span>Heures manquées</span><span>Origine</span><span style={{ textAlign: "right" }}>Suivi</span>
        </div>

        {!data ? (
          <p style={{ padding: "18px", fontSize: 13.5, color: "var(--ink-soft)", margin: 0 }}>Chargement…</p>
        ) : jours.length === 0 ? (
          <p style={{ padding: "18px", fontSize: 13.5, color: "var(--ink-soft)", margin: 0 }}>
            {alertesSeules ? "Aucune absence à relancer — tout est justifié." : "Aucune absence sur cette période."}
          </p>
        ) : jours.map((j) => (
          <div key={`${j.studentId}|${j.date}`} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) 90px minmax(0,1.4fr) 120px 150px",
            alignItems: "center", gap: 8, padding: "10px 18px", borderTop: "1px solid var(--border)",
            background: j.alerte ? "oklch(0.985 0.02 25)" : "transparent" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
              <Avatar student={{ id: j.studentId, prenom: j.prenom, nom: j.nom }} size={30} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  <b style={{ textTransform: "uppercase" }}>{j.nom}</b> {j.prenom}
                </span>
                <span style={{ display: "block", fontSize: 11.5, color: "var(--ink-soft)" }}>
                  {j.klassNom}{j.contactTel ? ` · ${j.contactTel}` : j.contactEmail ? ` · ${j.contactEmail}` : " · aucun contact"}
                </span>
              </span>
            </span>

            <span style={{ fontSize: 13, fontFamily: "var(--font-num)", fontWeight: 700, color: "var(--ink)" }}>{jjmm(j.date)}</span>

            <span style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {j.heures.map((h) => (
                <span key={h.attendanceId} title={h.statut}
                  style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 6, fontFamily: "var(--font-num)",
                    color: h.statut === "absent" ? "oklch(0.48 0.16 25)" : "oklch(0.48 0.13 70)",
                    background: h.statut === "absent" ? "oklch(0.96 0.05 25)" : "oklch(0.96 0.06 70)" }}>
                  {h.startTime || "?"}
                </span>
              ))}
            </span>

            <span title={ORIGINE[j.origine]?.aide} style={{ fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)" }}>
              {ORIGINE[j.origine]?.label ?? "—"}
            </span>

            <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
              <button onClick={() => basculerJustifie(j)}
                title={j.justifie ? "Retirer la justification de la journée" : "Justifier toute la journée"}
                style={{ minHeight: 34, padding: "5px 10px", borderRadius: 8, cursor: "pointer", fontFamily: "var(--font-ui)",
                  fontSize: 12, fontWeight: 700,
                  border: `1px solid ${j.justifie ? "oklch(0.85 0.08 150)" : "oklch(0.85 0.09 25)"}`,
                  background: j.justifie ? "oklch(0.96 0.05 150)" : "oklch(0.96 0.05 25)",
                  color: j.justifie ? "oklch(0.42 0.12 150)" : "oklch(0.48 0.16 25)" }}>
                {j.justifie ? "Justifiée" : "À justifier"}
              </button>
              <button onClick={() => annuler(j)} title="Annuler les heures annoncées"
                style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8, width: 34, height: 34, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)" }}>
                <Icon name="trash" size={14} stroke={2} />
              </button>
            </span>
          </div>
        ))}
      </Card>

      <EncodageDrawer open={encodage} klass={klass} onClose={() => setEncodage(false)} onSaved={load} />
    </div>
  );
}

function Compteur({ label, valeur, teinte, aide }) {
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)" }}>{label}</span>
      <span style={{ font: "700 28px/1 var(--font-display)", fontFamily: "var(--font-num)",
        color: teinte ? `oklch(0.48 0.14 ${teinte})` : "var(--ink)" }}>{valeur}</span>
      {aide && <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>{aide}</span>}
    </Card>
  );
}

// ── Encodage central ────────────────────────────────────────────────────────
// Marque des élèves absents heure par heure. Ne déclare JAMAIS l'appel comme
// fait : le professeur retrouvera simplement l'élève déjà absent dans son tiroir.
function EncodageDrawer({ open, klass, onClose, onSaved }) {
  const [date, setDate] = useState(isoOf(new Date()));
  const [jour, setJour] = useState(null); // { roster, courses }
  const [eleves, setEleves] = useState({});
  const [heures, setHeures] = useState({});
  const [justifie, setJustifie] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [resultat, setResultat] = useState(null);

  const klassId = klass?.id;

  useEffect(() => {
    if (!open || !klassId) return;
    setError(null); setResultat(null); setEleves({}); setHeures({});
    api(`/classes/${klassId}/presence/day?date=${date}`).then(setJour).catch((e) => { setError(e.message); setJour(null); });
  }, [open, klassId, date]);

  if (!open) return null;

  const toggle = (setter) => (id) => setter((p) => {
    const n = { ...p };
    if (n[id]) delete n[id]; else n[id] = true;
    return n;
  });

  const idsEleves = Object.keys(eleves).map(Number);
  const idsHeures = Object.keys(heures).map(Number);

  async function enregistrer() {
    setBusy(true); setError(null);
    try {
      const r = await api("/absences/central", {
        method: "POST",
        body: JSON.stringify({ klassId, date, studentIds: idsEleves, slotIds: idsHeures, justifie }),
      });
      setResultat(r);
      onSaved();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return (
    <Drawer open onClose={onClose} title="Encoder une absence" width={560}
      sub={klass ? `Classe ${klass.nom}` : undefined}
      footer={
        <>
          {error && <span style={{ fontSize: 12.5, color: "oklch(0.55 0.16 25)", marginRight: "auto" }}>{error}</span>}
          <Btn kind="ghost" onClick={onClose}>Fermer</Btn>
          <Btn kind="primary" icon="check" onClick={enregistrer} disabled={busy || !idsEleves.length || !idsHeures.length}>
            {busy ? "Enregistrement…" : "Marquer absent"}
          </Btn>
        </>
      }>
      <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 14px", lineHeight: 1.5 }}>
        L'élève apparaîtra <b>déjà absent</b> dans le tiroir d'appel du professeur.
        L'appel restera marqué « à faire » — cet encodage ne prétend pas l'avoir fait à sa place.
      </p>

      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 16, flexWrap: "wrap" }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ ...inputStyle, width: 170 }} />
        <label style={{ fontSize: 13, color: "var(--ink)", display: "inline-flex", alignItems: "center", gap: 7, cursor: "pointer" }}>
          <input type="checkbox" checked={justifie} onChange={(e) => setJustifie(e.target.checked)} />
          Justificatif déjà reçu
        </label>
      </div>

      {resultat && (
        <div style={{ padding: "10px 12px", borderRadius: 9, marginBottom: 14, fontSize: 12.5,
          background: "oklch(0.96 0.04 150)", color: "oklch(0.4 0.12 150)", border: "1px solid oklch(0.86 0.07 150)" }}>
          {resultat.ecrites} heure(s) d'absence enregistrée(s).
          {resultat.conflits?.length > 0 && (
            <div style={{ marginTop: 6, color: "oklch(0.48 0.14 60)" }}>
              {resultat.conflits.length} heure(s) ignorée(s) : le professeur avait déjà fait l'appel et
              constaté l'élève présent. Son observation n'a pas été réécrite.
            </div>
          )}
        </div>
      )}

      {!jour ? <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Chargement…</p> : (
        <>
          <Bloc titre={`Heures de cours (${idsHeures.length} sélectionnée${idsHeures.length > 1 ? "s" : ""})`}>
            {jour.courses.length === 0
              ? <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: 0 }}>Aucun cours ce jour-là pour cette classe.</p>
              : jour.courses.map((c) => (
                <Ligne key={c.slotId} actif={!!heures[c.slotId]} onClick={() => toggle(setHeures)(c.slotId)}
                  principal={`${c.startTime}${c.endTime ? ` – ${c.endTime}` : ""}`}
                  secondaire={c.presenceAt ? "appel déjà fait" : "appel à faire"} />
              ))}
          </Bloc>

          <Bloc titre={`Élèves (${idsEleves.length} sélectionné${idsEleves.length > 1 ? "s" : ""})`}>
            {jour.roster.map((s) => (
              <Ligne key={s.id} actif={!!eleves[s.id]} onClick={() => toggle(setEleves)(s.id)}
                principal={<><b style={{ textTransform: "uppercase" }}>{s.nom}</b> {s.prenom}</>} />
            ))}
          </Bloc>
        </>
      )}
    </Drawer>
  );
}

function Bloc({ titre, children }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", marginBottom: 7 }}>{titre}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>{children}</div>
    </div>
  );
}

function Ligne({ actif, onClick, principal, secondaire }) {
  return (
    <button onClick={onClick}
      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 46, padding: "6px 12px",
        borderRadius: 10, cursor: "pointer", textAlign: "left", fontFamily: "var(--font-ui)", fontSize: 13.5,
        border: `1px solid ${actif ? "var(--primary)" : "var(--border)"}`,
        background: actif ? "var(--primary-soft)" : "var(--surface)",
        color: actif ? "var(--primary-ink)" : "var(--ink-soft)" }}>
      <span style={{ width: 18, flex: "none" }}>{actif && <Icon name="check" size={16} stroke={2.5} />}</span>
      <span style={{ flex: 1, minWidth: 0 }}>{principal}</span>
      {secondaire && <span style={{ fontSize: 11.5, opacity: 0.8 }}>{secondaire}</span>}
    </button>
  );
}
