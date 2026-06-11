// Eleves.jsx — Liste élèves (route Élèves), lit l'API.
import { useEffect, useState } from "react";
import { Avatar, Cote, SectionTitle } from "../components.jsx";
import { api } from "../api.js";

export function ScreenEleves({ klassId, onOpenEleve }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!klassId) return;
    setLoading(true);
    api(`/classes/${klassId}/students?period=P2`)
      .then((rows) => setStudents(rows))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  }, [klassId]);

  return (
    <div className="screen">
      <SectionTitle sub="Cliquez sur un élève pour ouvrir sa fiche de suivi.">Élèves — 3e B</SectionTitle>
      {loading ? (
        <p style={{ color: "var(--ink-soft)" }}>Chargement…</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px,1fr))", gap: "var(--gap)" }}>
          {students.map((s) => (
            <button key={s.id} onClick={() => onOpenEleve(s)} className="rowbtn" style={{ display: "flex", alignItems: "center", gap: 12,
              background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: 14,
              cursor: "pointer", textAlign: "left", fontFamily: "var(--font-ui)" }}>
              <Avatar student={s} size={42} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 600, fontSize: 14.5, color: "var(--ink)" }}>{s.prenom} {s.nom}</span>
                <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>{s.style}</span>
              </span>
              <Cote v={s.moy} size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
