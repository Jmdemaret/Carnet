// Parents.jsx — Communication parents : comportement, bulletin, infos générales.
import { useState } from "react";
import { Avatar, Btn, Card, Icon, SectionTitle, SegTabs } from "../components.jsx";
import { PARENT_MSGS, STUDENTS, fullName } from "../data.js";

export function ScreenParents() {
  const canaux = { comportement: { t: "Comportement", c: "25" }, bulletin: { t: "Bulletin", c: "285" }, general: { t: "Info générale", c: "230" } };
  const [filtre, setFiltre] = useState("tous");
  const [canal, setCanal] = useState("comportement");
  const [dest, setDest] = useState(4);
  const [text, setText] = useState("");
  const [iaState, setIaState] = useState("idle");

  const msgs = PARENT_MSGS.filter((m) => filtre === "tous" || m.canal === filtre);
  function suggest() {
    setIaState("loading");
    setTimeout(() => {
      const s = STUDENTS.find((x) => x.id === dest);
      const map = {
        comportement: `Bonjour, je me permets de vous informer concernant ${s ? s.p : "votre enfant"}. Un point d'attention a été relevé cette semaine en classe. Je reste disponible pour en échanger.`,
        bulletin: `Bonjour, le bulletin de la période 2 est désormais disponible. N'hésitez pas à le parcourir avec ${s ? s.p : "votre enfant"} et à revenir vers moi pour toute question.`,
        general: `Bonjour, une information importante concernant la classe : merci de consulter le document joint et de retourner l'autorisation pour le 21/02.`,
      };
      setText(map[canal]); setIaState("ready");
    }, 1000);
  }

  return (
    <div className="screen">
      <SectionTitle sub="Échanges avec les familles — comportement, bulletins et informations générales.">Communication parents</SectionTitle>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 380px", gap: "var(--gap)", alignItems: "start" }} className="dash-grid">
        {/* Fil des communications */}
        <Card pad={false}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 18px", flexWrap: "wrap", gap: 10 }}>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Communications récentes</h3>
            <SegTabs size="sm" value={filtre} onChange={setFiltre}
              tabs={[{ v: "tous", label: "Tous" }, { v: "comportement", label: "Comport." }, { v: "bulletin", label: "Bulletin" }, { v: "general", label: "Infos" }]} />
          </div>
          {msgs.map((m, i) => {
            const s = STUDENTS.find((x) => x.id === m.studentId);
            const cn = canaux[m.canal];
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 18px", borderTop: "1px solid var(--border)" }}>
                {m.broadcast ? (
                  <div style={{ width: 36, height: 36, borderRadius: "50%", background: "oklch(0.93 0.04 230)", color: "oklch(0.45 0.12 230)", display: "grid", placeItems: "center", flex: "none" }}><Icon name="bell" size={17} /></div>
                ) : s ? <Avatar student={s} size={36} /> : null}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)" }}>{m.broadcast ? "Toute la classe" : s ? fullName(s) : "—"}</span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 5, color: `oklch(0.45 0.12 ${cn.c})`, background: `oklch(0.95 0.04 ${cn.c})` }}>{cn.t}</span>
                    {!m.lu && <span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--primary)" }} />}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 2 }}>{m.titre}</div>
                </div>
                <div style={{ textAlign: "right", flex: "none" }}>
                  <div style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-num)" }}>{m.date}</div>
                  <div style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 2 }}>{m.dir === "in" ? "↳ reçu" : "envoyé"}</div>
                </div>
              </div>
            );
          })}
        </Card>

        {/* Composer */}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }}>
          <Card>
            <h3 style={{ font: "700 15px/1 var(--font-display)", margin: "0 0 14px", color: "var(--ink)" }}>Nouveau message</h3>
            <Field label="Canal">
              <SegTabs size="sm" value={canal} onChange={setCanal}
                tabs={[{ v: "comportement", label: "Comport." }, { v: "bulletin", label: "Bulletin" }, { v: "general", label: "Info" }]} />
            </Field>
            <Field label="Destinataire">
              <select value={dest} onChange={(e) => setDest(+e.target.value)} style={selStyle}>
                <option value={0}>📣 Toute la classe (diffusion)</option>
                {STUDENTS.map((s) => <option key={s.id} value={s.id}>Parents de {fullName(s)}</option>)}
              </select>
            </Field>
            <Field label={<span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>Message <Btn kind="ai" size="sm" icon="sparkle" onClick={suggest}>Suggérer</Btn></span>}>
              {iaState === "loading" ? (
                <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "16px 0", color: "var(--ai-ink)", fontSize: 13 }}>
                  <div className="spinner" style={{ width: 16, height: 16, border: "2.5px solid var(--ai-border)", borderTopColor: "var(--ai-ink)", borderRadius: "50%", animation: "spin .8s linear infinite" }} />Rédaction d'une proposition…
                </div>
              ) : (
                <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrivez votre message…"
                  style={{ width: "100%", minHeight: 110, border: "1px solid var(--border)", borderRadius: 10, padding: "11px 13px",
                    fontSize: 14, lineHeight: 1.55, color: "var(--ink)", fontFamily: "var(--font-ui)", resize: "vertical", outline: "none", boxSizing: "border-box", background: "var(--surface)" }} />
              )}
            </Field>
            {iaState === "ready" && <p style={{ fontSize: 11.5, color: "var(--ink-soft)", margin: "-6px 0 12px" }}>Proposition IA — relisez avant d'envoyer.</p>}
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="primary" icon="message" style={{ flex: 1, justifyContent: "center" }}>Envoyer</Btn>
              <Btn kind="ghost">Brouillon</Btn>
            </div>
          </Card>

          <Card style={{ background: "var(--surface-2)", border: "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <Icon name="lock" size={14} stroke={2} style={{ color: "var(--ink-soft)" }} />
              <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)" }}>Portail parents — lecture seule</span>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: 0, lineHeight: 1.5 }}>
              Les familles consultent bulletins et messages ; elles ne voient ni les notes brutes des autres élèves ni les données sensibles. Tout envoi est tracé.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
const selStyle = { width: "100%", padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", fontSize: 13.5, fontWeight: 600, color: "var(--ink)", background: "var(--surface)", fontFamily: "var(--font-ui)", outline: "none" };
function Field({ label, children }) {
  return <div style={{ marginBottom: 14 }}>
    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", marginBottom: 7 }}>{label}</div>{children}
  </div>;
}
