// Bulletin.jsx — Bulletin imprimable, lit l'API.
import { useEffect, useState } from "react";
import { AIChip, Btn, Card, Icon, SubjectDot, coteTone } from "../components.jsx";
import { api, getToken } from "../api.js";

export function ScreenBulletin({ period, klassId }) {
  const [students, setStudents] = useState([]);
  const [studentId, setStudentId] = useState(null);
  const [bulletin, setBulletin] = useState(null);
  const [iaRemarks, setIaRemarks] = useState(false);

  useEffect(() => {
    if (!klassId) return;
    api(`/classes/${klassId}/students?period=${period}`)
      .then((rows) => {
        setStudents(rows);
        setStudentId((cur) => cur ?? (rows[0] ? rows[0].id : null));
      })
      .catch(() => setStudents([]));
  }, [klassId, period]);

  useEffect(() => {
    if (!studentId) return;
    api(`/students/${studentId}/bulletin?period=${period}`)
      .then((b) => setBulletin(b))
      .catch(() => setBulletin(null));
  }, [studentId, period]);

  const [pdfBusy, setPdfBusy] = useState(false);
  async function downloadPdf() {
    if (!studentId) return;
    setPdfBusy(true);
    try {
      const qs = `period=${period}${iaRemarks ? "&remarks=1" : ""}`;
      const res = await fetch(`/api/students/${studentId}/bulletin/pdf?${qs}`, { headers: { authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error("Échec de la génération du PDF");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bulletin-${bulletin?.student?.nom || "eleve"}-${period}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      /* erreur silencieuse — le bouton se réactive */
    } finally {
      setPdfBusy(false);
    }
  }

  if (!students.length || !bulletin) {
    return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "300px minmax(0,1fr)", gap: "var(--gap)", alignItems: "start" }} className="eval-grid">
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--gap)" }} className="no-print">
        <Card>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 11 }}>Élève</div>
          <select value={studentId} onChange={(e) => setStudentId(+e.target.value)} style={{ width: "100%", padding: "10px 12px",
            borderRadius: 10, border: "1px solid var(--border)", fontSize: 14, fontWeight: 600, color: "var(--ink)",
            background: "var(--surface)", fontFamily: "var(--font-ui)", outline: "none" }}>
            {students.map((s) => <option key={s.id} value={s.id}>{s.prenom} {s.nom}</option>)}
          </select>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <Btn kind="ghost" size="sm" onClick={() => setStudentId((id) => { const i = students.findIndex((s) => s.id === id); return students[(i - 1 + students.length) % students.length].id; })} style={{ flex: 1, justifyContent: "center" }}>
              <Icon name="chevR" size={14} stroke={2} style={{ transform: "scaleX(-1)" }} />Préc.
            </Btn>
            <Btn kind="ghost" size="sm" icon="chevR" onClick={() => setStudentId((id) => { const i = students.findIndex((s) => s.id === id); return students[(i + 1) % students.length].id; })} style={{ flex: 1, justifyContent: "center" }}>Suiv.</Btn>
          </div>
        </Card>

        <Card style={{ background: "var(--ai-bg)", borderColor: "var(--ai-border)" }}>
          <AIChip>Génération assistée</AIChip>
          <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "11px 0 13px" }}>
            Pré-remplir les remarques de bulletin à partir des cotes et du comportement. <b>Relisez avant publication.</b>
          </p>
          <label style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>
            <span onClick={() => setIaRemarks((v) => !v)} style={{ width: 40, height: 23, borderRadius: 999, background: iaRemarks ? "var(--ai-ink)" : "var(--border)",
              position: "relative", transition: "background .2s", flex: "none" }}>
              <span style={{ position: "absolute", top: 2.5, left: iaRemarks ? 19 : 2.5, width: 18, height: 18, borderRadius: "50%",
                background: "#fff", transition: "left .2s", boxShadow: "0 1px 2px rgba(0,0,0,.2)" }} />
            </span>
            Remarques pré-rédigées par l'IA
          </label>
        </Card>

        <Card>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 12 }}>Sortie</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <Btn kind="primary" icon="print" onClick={() => window.print()} style={{ justifyContent: "center" }}>Imprimer le bulletin</Btn>
            <Btn kind="ghost" icon="doc" onClick={downloadPdf} style={{ justifyContent: "center", opacity: pdfBusy ? 0.6 : 1, pointerEvents: pdfBusy ? "none" : "auto" }}>{pdfBusy ? "Génération…" : "Télécharger le PDF"}</Btn>
            <Btn kind="ghost" icon="message" style={{ justifyContent: "center" }}>Envoyer aux parents</Btn>
          </div>
        </Card>
      </div>

      <div className="bulletin-wrap" style={{ display: "flex", justifyContent: "center" }}>
        <BulletinSheet bulletin={bulletin} period={period} iaRemarks={iaRemarks} />
      </div>
    </div>
  );
}

function BulletinSheet({ bulletin, period, iaRemarks }) {
  const { student, results, moy, lacunes, anneeScolaire, klass } = bulletin;
  const remByMatiere = (r) => r.pondere == null ? "—"
    : r.pondere >= 7.5 ? "Très bon trimestre, maîtrise solide."
    : r.pondere >= 6 ? "Résultats satisfaisants, à confirmer."
    : r.pondere >= 5 ? "Acquis fragiles, soutien conseillé."
    : "En difficulté — remédiation nécessaire.";
  const general = `${student.prenom} ${moy >= 7 ? "réalise une bonne période" : moy >= 6 ? "fournit un travail correct" : "traverse une période difficile"}. ` +
    `${moy < 6 ? "Un soutien ciblé est mis en place pour la prochaine période." : "À encourager à poursuivre ses efforts."}`;

  return (
    <div className="bulletin-sheet" style={{ width: 740, background: "#fff", color: "#1a1c1f", borderRadius: 4,
      boxShadow: "0 6px 30px rgba(0,0,0,.1)", border: "1px solid var(--border)", overflow: "hidden" }}>
      <div style={{ padding: "26px 36px", borderBottom: "3px solid var(--primary)", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: "var(--primary)", textTransform: "uppercase" }}>Athénée Royal — FW-B</div>
          <h1 style={{ font: "700 24px/1.1 var(--font-display)", margin: "5px 0 0", letterSpacing: "-0.02em" }}>Bulletin — Période {period.replace("P", "")}</h1>
          <div style={{ fontSize: 12.5, color: "#6b7078", marginTop: 4 }}>Année scolaire {anneeScolaire} · {klass}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "var(--font-display)" }}>{student.prenom} {student.nom}</div>
          <div style={{ fontSize: 12.5, color: "#6b7078", marginTop: 3 }}>N° {student.id} · Titulaire&nbsp;: C. Lambert</div>
          <div style={{ marginTop: 8 }}>
            <span style={{ fontSize: 11, color: "#6b7078" }}>Moyenne générale</span>
            <div style={{ fontSize: 26, fontWeight: 800, fontFamily: "var(--font-num)", color: coteTone(moy).c, lineHeight: 1 }}>{moy.toFixed(1)}<span style={{ fontSize: 14, color: "#9aa0a6" }}>/10</span></div>
          </div>
        </div>
      </div>

      <div style={{ padding: "8px 36px 0" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ color: "#8a9098", fontSize: 10.5, textTransform: "uppercase", letterSpacing: 0.5 }}>
              <th style={{ textAlign: "left", padding: "12px 6px", fontWeight: 700 }}>Matière</th>
              <th style={{ textAlign: "center", padding: "12px 6px", fontWeight: 700 }}>Form.</th>
              <th style={{ textAlign: "center", padding: "12px 6px", fontWeight: 700 }}>Cert.</th>
              <th style={{ textAlign: "center", padding: "12px 6px", fontWeight: 700 }}>Cote</th>
              <th style={{ textAlign: "left", padding: "12px 6px 12px 18px", fontWeight: 700 }}>Remarque</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.subject.id} style={{ borderTop: "1px solid #eceef0" }}>
                <td style={{ padding: "10px 6px" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}><SubjectDot sub={r.subject} /><b style={{ fontWeight: 600 }}>{r.subject.nom}</b></span>
                </td>
                <td style={{ textAlign: "center", padding: "10px 6px", fontFamily: "var(--font-num)", color: "#6b7078" }}>{r.form == null ? "—" : r.form.toFixed(1)}</td>
                <td style={{ textAlign: "center", padding: "10px 6px", fontFamily: "var(--font-num)", color: "#6b7078" }}>{r.cert == null ? "—" : r.cert.toFixed(1)}</td>
                <td style={{ textAlign: "center", padding: "10px 6px", fontFamily: "var(--font-num)", fontWeight: 700, color: coteTone(r.pondere).c }}>{r.pondere == null ? "—" : r.pondere.toFixed(1)}</td>
                <td style={{ padding: "10px 6px 10px 18px", color: "#52575e", fontSize: 12 }}>{iaRemarks ? remByMatiere(r) : <span style={{ color: "#c2c6cb" }}>…</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ padding: "18px 36px 8px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.5, color: "#8a9098", textTransform: "uppercase", marginBottom: 8 }}>Résumé des lacunes</div>
          {lacunes.length === 0 ? <p style={{ fontSize: 12.5, color: "#6b7078", margin: 0 }}>Aucune lacune relevée.</p> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {lacunes.map((l, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "oklch(0.62 0.16 25)", flex: "none" }} />
                  <span style={{ color: "#52575e" }}>{l.theme} <span style={{ color: "#9aa0a6" }}>(non évalué)</span></span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.5, color: "#8a9098", textTransform: "uppercase", marginBottom: 8 }}>Remarque générale</div>
          <p style={{ fontSize: 12.5, color: "#3c4046", margin: 0, lineHeight: 1.55 }}>{iaRemarks ? general : <span style={{ color: "#c2c6cb" }}>À compléter par le titulaire…</span>}</p>
        </div>
      </div>

      <div style={{ padding: "20px 36px 28px", marginTop: 8, display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "#9aa0a6" }}>
        <div>Signature du titulaire<div style={{ width: 150, borderBottom: "1px solid #d4d7da", marginTop: 26 }} /></div>
        <div>Signature des parents<div style={{ width: 150, borderBottom: "1px solid #d4d7da", marginTop: 26 }} /></div>
      </div>
    </div>
  );
}
