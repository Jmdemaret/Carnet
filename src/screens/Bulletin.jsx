// Bulletin.jsx — Bulletin annuel d'une matière, design repris du bulletin papier
// FW-B de néerlandais : grille Savoir faire (%) / Savoir être (Comportement,
// Matériel) sur les périodes, puis Observations-Remarques + signatures.
import { useEffect, useState } from "react";
import { Btn, Card, Icon } from "../components.jsx";
import { api } from "../api.js";

const pct = (v) => (v == null ? "N/A" : `${v.toFixed(1).replace(".", ",")} %`);

export function ScreenBulletin({ klassId }) {
  const [students, setStudents] = useState([]);
  const [studentId, setStudentId] = useState(null);
  const [bulletin, setBulletin] = useState(null);

  useEffect(() => {
    if (!klassId) return;
    api(`/classes/${klassId}/students`)
      .then((rows) => {
        setStudents(rows);
        setStudentId((cur) => cur ?? (rows[0] ? rows[0].id : null));
      })
      .catch(() => setStudents([]));
  }, [klassId]);

  useEffect(() => {
    if (!studentId) return;
    api(`/students/${studentId}/bulletin-annuel`)
      .then(setBulletin)
      .catch(() => setBulletin(null));
  }, [studentId]);

  if (!students.length || !bulletin) {
    return <div className="screen"><p style={{ color: "var(--ink-soft)" }}>Chargement…</p></div>;
  }

  const move = (delta) => setStudentId((id) => {
    const i = students.findIndex((s) => s.id === id);
    return students[(i + delta + students.length) % students.length].id;
  });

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
            <Btn kind="ghost" size="sm" onClick={() => move(-1)} style={{ flex: 1, justifyContent: "center" }}>
              <Icon name="chevR" size={14} stroke={2} style={{ transform: "scaleX(-1)" }} />Préc.
            </Btn>
            <Btn kind="ghost" size="sm" icon="chevR" onClick={() => move(1)} style={{ flex: 1, justifyContent: "center" }}>Suiv.</Btn>
          </div>
        </Card>

        <Card>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 12 }}>Sortie</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <Btn kind="primary" icon="print" onClick={() => window.print()} style={{ justifyContent: "center" }}>Imprimer / Enregistrer en PDF</Btn>
          </div>
          <p style={{ fontSize: 12, color: "var(--ink-soft)", margin: "12px 0 0", lineHeight: 1.5 }}>
            Le résultat « Savoir faire » est en pourcentage : somme des points obtenus / somme des pondérations. Comportement, Matériel et Observations sont à compléter à la main (N/A si non renseigné).
          </p>
        </Card>
      </div>

      <div className="bulletin-wrap" style={{ display: "flex", justifyContent: "center" }}>
        <BulletinSheet bulletin={bulletin} />
      </div>
    </div>
  );
}

function BulletinSheet({ bulletin }) {
  const { student, klass, anneeScolaire, titulaire, periods, subjects } = bulletin;
  const cols = periods.length || 1;
  const cell = { border: "1px solid #2b2b2b", padding: "10px 8px", textAlign: "center", verticalAlign: "middle" };
  const left = { ...cell, textAlign: "left", fontStyle: "italic", fontWeight: 600, width: 120 };

  return (
    <div className="bulletin-sheet" style={{ width: 760, background: "#fff", color: "#1a1c1f", borderRadius: 4,
      boxShadow: "0 6px 30px rgba(0,0,0,.1)", border: "1px solid var(--border)", overflow: "hidden", padding: "30px 34px 40px" }}>
      {/* En-tête */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 22, paddingBottom: 14, borderBottom: "2px solid #2b2b2b" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: "#555", textTransform: "uppercase" }}>Bulletin · FW-B</div>
          <h1 style={{ font: "700 22px/1.1 var(--font-display)", margin: "4px 0 0", letterSpacing: "-0.01em" }}>Bulletin de Néerlandais</h1>
          <div style={{ fontSize: 12.5, color: "#555", marginTop: 4 }}>Année scolaire {anneeScolaire} · Classe {klass}{titulaire ? ` · Titulaire : ${titulaire}` : ""}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "var(--font-display)" }}>{student.prenom} {student.nom}</div>
          <div style={{ fontSize: 12, color: "#555", marginTop: 3 }}>N° {student.id}</div>
        </div>
      </div>

      {/* Grille par matière (Savoir faire % / Savoir être) */}
      {subjects.map((s) => (
        <table key={s.subject.id} style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5, marginBottom: 18 }}>
          <thead>
            <tr>
              <th colSpan={2} style={{ ...cell, textAlign: "left", paddingLeft: 14, fontSize: 18, fontWeight: 800, letterSpacing: 4, textTransform: "uppercase", fontFamily: "var(--font-display)" }}>{s.subject.nom}</th>
              {periods.map((p) => (
                <th key={p.code} style={{ ...cell, fontWeight: 600, width: `${48 / cols}%` }}>{p.label || p.code}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={left}>Savoir faire</td>
              <td style={cell} />
              {periods.map((p) => (
                <td key={p.code} style={{ ...cell, fontWeight: 700, fontFamily: "var(--font-num)" }}>{pct(s.pct[p.code])}</td>
              ))}
            </tr>
            <tr>
              <td style={left} rowSpan={2}>Savoir être</td>
              <td style={cell}>Comportement</td>
              {periods.map((p) => <td key={p.code} style={{ ...cell, color: "#888" }}>N/A</td>)}
            </tr>
            <tr>
              <td style={cell}>Matériel</td>
              {periods.map((p) => <td key={p.code} style={{ ...cell, color: "#888" }}>N/A</td>)}
            </tr>
          </tbody>
        </table>
      ))}

      {/* Observations - Remarques */}
      <div style={{ textAlign: "center", fontSize: 18, fontWeight: 800, letterSpacing: 6, textTransform: "uppercase", fontFamily: "var(--font-display)", margin: "26px 0 12px" }}>
        Observations — Remarques
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>
            <th style={{ border: "none" }} />
            <th style={{ border: "none" }} />
            <th style={{ ...cell, width: 150, fontWeight: 600 }}>Signature<br />des parents</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p.code}>
              <td style={{ ...cell, width: 90, fontStyle: "normal", textAlign: "center" }}>{p.label || p.code}</td>
              <td style={{ ...cell, height: 64 }} />
              <td style={{ ...cell, width: 150 }} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
