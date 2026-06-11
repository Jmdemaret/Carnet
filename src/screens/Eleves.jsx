// Eleves.jsx — Liste élèves simple (route Élèves).
import { Avatar, Cote, SectionTitle } from "../components.jsx";
import { STUDENTS, fullName } from "../data.js";

export function ScreenEleves({ onOpenEleve }) {
  return (
    <div className="screen">
      <SectionTitle sub="Cliquez sur un élève pour ouvrir sa fiche de suivi.">Élèves — 3e B</SectionTitle>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px,1fr))", gap: "var(--gap)" }}>
        {STUDENTS.map((s) => (
          <button key={s.id} onClick={() => onOpenEleve(s)} className="rowbtn" style={{ display: "flex", alignItems: "center", gap: 12,
            background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: 14,
            cursor: "pointer", textAlign: "left", fontFamily: "var(--font-ui)" }}>
            <Avatar student={s} size={42} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 600, fontSize: 14.5, color: "var(--ink)" }}>{fullName(s)}</span>
              <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>{s.style}</span>
            </span>
            <Cote v={s.moy} size={13} />
          </button>
        ))}
      </div>
    </div>
  );
}
