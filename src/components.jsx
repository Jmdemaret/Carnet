// components.jsx — UI partagés.
import { TROUBLES, avatarColor, initials, subjColor, subjSoft } from "./data.js";

/* ---------- Icônes (line icons simples, géométriques) ---------- */
const PATHS = {
  dashboard: "M3 11l9-7 9 7M5 10v9h5v-6h4v6h5v-9",
  students: "M9 11a3 3 0 100-6 3 3 0 000 6zm-6 7a6 6 0 0112 0M17 11a3 3 0 10-2-5.2M16 18a6 6 0 015 0",
  clipboard: "M9 4h6v2H9zM7 5H5v15h14V5h-2M8 11h8M8 15h5",
  doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  chart: "M4 20V5M4 20h16M8 16v-4M12 16V9M16 16v-7",
  book: "M5 4h9a3 3 0 013 3v13a3 3 0 00-3-3H5zM19 4h0v13",
  message: "M4 5h16v11H9l-4 4z",
  settings: "M12 9a3 3 0 100 6 3 3 0 000-6zM12 2l1.6 2.6 3-.4 .4 3L20.6 9 19 11l1.6 2-2.6 1.4.4 3-3-.4L12 20l-1.6-2.6-3 .4-.4-3L4.4 13 6 11 4.4 9l2.6-1.4-.4-3 3 .4z",
  search: "M11 4a7 7 0 105 12 7 7 0 00-5-12zM20 20l-4-4",
  plus: "M12 5v14M5 12h14",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  check: "M5 13l4 4L19 7",
  chevR: "M9 6l6 6-6 6",
  chevD: "M6 9l6 6 6-6",
  print: "M7 8V3h10v5M7 18H4v-7h16v7h-3M7 14h10v6H7z",
  scan: "M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3M4 12h16",
  alert: "M12 4l9 16H3zM12 10v4M12 17h.01",
  bell: "M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6M10 21h4",
  clock: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v4l3 2",
  filter: "M4 5h16l-6 7v6l-4 2v-8z",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  lock: "M6 11h12v9H6zM9 11V8a3 3 0 016 0v3",
  arrow: "M5 12h14M13 6l6 6-6 6",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM5 20a7 7 0 0114 0",
  shield: "M12 3l7 2.5v5.5c0 4.2-2.9 7.4-7 8.5-4.1-1.1-7-4.3-7-8.5V5.5z",
  grid: "M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z",
  trash: "M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13",
  download: "M12 4v10M8 11l4 4 4-4M5 20h14",
  close: "M6 6l12 12M18 6L6 18",
  dot: "M12 12h.01",
};
export function Icon({ name, size = 18, stroke = 1.8, style = {}, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
      style={{ flex: "none", ...style }}>
      <path d={PATHS[name]} />
    </svg>
  );
}

/* ---------- Avatar ---------- */
export function Avatar({ student, size = 38 }) {
  const c = avatarColor(student.id);
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: c.bg, color: c.fg,
      display: "grid", placeItems: "center", fontWeight: 700, flex: "none",
      fontSize: size * 0.36, fontFamily: "var(--font-ui)" }}>
      {initials(student)}
    </div>
  );
}

/* ---------- Pastille / chip matière ---------- */
export function SubjectDot({ sub, size = 10 }) {
  return <span style={{ width: size, height: size, borderRadius: 3, background: subjColor(sub.hue), flex: "none", display: "inline-block" }} />;
}
export function SubjectChip({ sub, active }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "4px 10px",
      borderRadius: 999, background: active ? subjColor(sub.hue) : subjSoft(sub.hue),
      color: active ? "#fff" : subjColor(sub.hue, 0.38, 0.12), fontWeight: 600, fontSize: 13,
      border: active ? "none" : `1px solid ${subjColor(sub.hue, 0.88, 0.06)}` }}>
      <span style={{ width: 8, height: 8, borderRadius: 2, background: active ? "#fff" : subjColor(sub.hue) }} />
      {sub.nom}
    </span>
  );
}

/* ---------- Cote (note /10) colorée par valeur ---------- */
export function coteTone(v) {
  if (v == null) return { c: "var(--ink-soft)", bg: "var(--surface-2)" };
  if (v >= 8)   return { c: "oklch(0.46 0.13 150)", bg: "oklch(0.95 0.05 150)" };
  if (v >= 6.5) return { c: "oklch(0.46 0.12 230)", bg: "oklch(0.95 0.045 230)" };
  if (v >= 5)   return { c: "oklch(0.52 0.12 70)",  bg: "oklch(0.95 0.06 80)" };
  return { c: "oklch(0.52 0.16 25)", bg: "oklch(0.95 0.05 25)" };
}
export function Cote({ v, sur = 10, size = 15, plain }) {
  const t = coteTone(v);
  if (plain) return <span style={{ fontFamily: "var(--font-num)", fontWeight: 600, color: t.c, fontSize: size }}>{v == null ? "—" : v.toFixed(1)}</span>;
  return (
    <span className="cote-pill" style={{ fontFamily: "var(--font-num)", fontWeight: 700, color: t.c, background: t.bg,
      padding: "3px 9px", borderRadius: 8, fontSize: size, display: "inline-flex", alignItems: "baseline", gap: 2,
      minWidth: 44, justifyContent: "center" }}>
      {v == null ? "—" : v.toFixed(1)}
      <span style={{ fontSize: size * 0.62, opacity: 0.55, fontWeight: 600 }}>/{sur}</span>
    </span>
  );
}

/* ---------- Tendance ---------- */
export function Tend({ v, small }) {
  const up = v > 0.05, down = v < -0.05;
  const c = up ? "oklch(0.5 0.12 150)" : down ? "oklch(0.55 0.15 25)" : "var(--ink-soft)";
  const arrow = up ? "▲" : down ? "▼" : "▬";
  return (
    <span style={{ color: c, fontWeight: 700, fontSize: small ? 11 : 12.5, fontFamily: "var(--font-num)",
      display: "inline-flex", alignItems: "center", gap: 3 }}>
      <span style={{ fontSize: small ? 8 : 9 }}>{arrow}</span>{Math.abs(v).toFixed(1)}
    </span>
  );
}

/* ---------- Type d'évaluation ---------- */
export function TypeBadge({ type }) {
  const cert = type === "cert";
  return (
    <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.3, padding: "2px 8px", borderRadius: 6,
      textTransform: "uppercase",
      color: cert ? "oklch(0.45 0.13 285)" : "oklch(0.48 0.1 200)",
      background: cert ? "oklch(0.95 0.04 285)" : "oklch(0.95 0.035 200)" }}>
      {cert ? "Certificatif" : "Formatif"}
    </span>
  );
}

/* ---------- Badge aménagement (donnée sensible) ---------- */
export function AmenagementBadge({ code }) {
  const t = TROUBLES[code];
  if (!t) return null;
  return (
    <span title={t.label} style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 9px",
      borderRadius: 999, fontSize: 12, fontWeight: 600, color: "oklch(0.45 0.1 300)",
      background: "oklch(0.95 0.035 300)", border: "1px solid oklch(0.9 0.04 300)" }}>
      <Icon name="lock" size={11} stroke={2} />{t.code}
    </span>
  );
}

/* ---------- Carte générique ---------- */
export function Card({ children, style = {}, pad = true, className = "" }) {
  return (
    <div className={"card " + className} style={{ background: "var(--surface)", border: "1px solid var(--border)",
      borderRadius: "var(--radius)", padding: pad ? "var(--card-pad)" : 0, ...style }}>
      {children}
    </div>
  );
}

/* ---------- En-tête de section ---------- */
export function SectionTitle({ children, sub, action }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 14, gap: 12 }}>
      <div>
        <h2 style={{ font: "700 var(--h2)/1.1 var(--font-display)", color: "var(--ink)", margin: 0, letterSpacing: "-0.01em" }}>{children}</h2>
        {sub && <p style={{ color: "var(--ink-soft)", fontSize: 13.5, margin: "4px 0 0" }}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/* ---------- Stat card ---------- */
export function StatCard({ label, value, unit, tone = "var(--primary)", icon, foot }) {
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ color: "var(--ink-soft)", fontSize: 13, fontWeight: 600 }}>{label}</span>
        {icon && <span style={{ color: tone, opacity: 0.85 }}><Icon name={icon} size={17} /></span>}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 5 }}>
        <span style={{ font: "700 30px/1 var(--font-display)", color: "var(--ink)", fontFamily: "var(--font-num)", letterSpacing: "-0.02em" }}>{value}</span>
        {unit && <span style={{ color: "var(--ink-soft)", fontSize: 14, fontWeight: 600 }}>{unit}</span>}
      </div>
      {foot && <div style={{ marginTop: 2, fontSize: 12.5 }}>{foot}</div>}
    </Card>
  );
}

/* ---------- Barre de progression ---------- */
export function Bar({ pct, tone = "var(--primary)", h = 8, track = "var(--surface-2)" }) {
  return (
    <div style={{ background: track, borderRadius: 999, height: h, overflow: "hidden", width: "100%" }}>
      <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", background: tone, borderRadius: 999, transition: "width .5s cubic-bezier(.2,.7,.3,1)" }} />
    </div>
  );
}

/* ---------- Onglets segmentés ---------- */
export function SegTabs({ tabs, value, onChange, size = "md" }) {
  return (
    <div style={{ display: "inline-flex", background: "var(--surface-2)", padding: 4, borderRadius: 12, gap: 2 }}>
      {tabs.map((t) => {
        const v = typeof t === "string" ? t : t.v;
        const label = typeof t === "string" ? t : t.label;
        const active = v === value;
        return (
          <button key={v} onClick={() => onChange(v)} style={{ border: "none", cursor: "pointer",
            padding: size === "sm" ? "5px 12px" : "7px 16px", borderRadius: 9, fontSize: size === "sm" ? 12.5 : 13.5, fontWeight: 600,
            fontFamily: "var(--font-ui)",
            background: active ? "var(--surface)" : "transparent", color: active ? "var(--ink)" : "var(--ink-soft)",
            boxShadow: active ? "0 1px 3px rgba(0,0,0,.08)" : "none", transition: "all .15s" }}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Bouton ---------- */
export function Btn({ children, kind = "ghost", icon, onClick, size = "md", style = {}, title, disabled = false }) {
  const base = { display: "inline-flex", alignItems: "center", gap: 7, cursor: disabled ? "not-allowed" : "pointer", fontWeight: 600,
    fontFamily: "var(--font-ui)", borderRadius: 10, transition: "all .15s", whiteSpace: "nowrap",
    padding: size === "sm" ? "6px 11px" : "9px 15px", fontSize: size === "sm" ? 13 : 14, border: "1px solid transparent" };
  const kinds = {
    primary: { background: "var(--primary)", color: "var(--on-primary)", boxShadow: "0 1px 2px rgba(0,0,0,.12)" },
    soft:    { background: "var(--primary-soft)", color: "var(--primary-ink)" },
    ghost:   { background: "var(--surface)", color: "var(--ink)", borderColor: "var(--border)" },
    quiet:   { background: "transparent", color: "var(--ink-soft)" },
    danger:  { background: "oklch(0.55 0.2 25)", color: "white", boxShadow: "0 1px 2px rgba(0,0,0,.12)" },
    ai:      { background: "var(--ai-soft)", color: "var(--ai-ink)", border: "1px solid var(--ai-border)" },
  };
  return (
    <button title={title} onClick={onClick} disabled={disabled} className="btn"
      style={{ ...base, ...kinds[kind], ...(disabled ? { opacity: 0.45, cursor: "not-allowed" } : null), ...style }}>
      {icon && <Icon name={icon} size={size === "sm" ? 14 : 16} stroke={2} />}
      {children}
    </button>
  );
}

/* ---------- Puce IA (assistant : propose → valider) ---------- */
export function AIChip({ children }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700,
      letterSpacing: 0.2, color: "var(--ai-ink)", background: "var(--ai-soft)", padding: "3px 9px",
      borderRadius: 999, border: "1px solid var(--ai-border)" }}>
      <Icon name="sparkle" size={12} stroke={2} />{children || "Assistant IA"}
    </span>
  );
}

/* ---------- Tiroir latéral (formulaires d'édition) ---------- */
export function Drawer({ open, onClose, title, sub, children, footer, width = 420 }) {
  if (!open) return null;
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(20,28,45,.32)",
      display: "flex", justifyContent: "flex-end", animation: "fadein .18s ease" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width, maxWidth: "92vw", height: "100%", background: "var(--surface)",
        boxShadow: "-8px 0 40px rgba(0,0,0,.18)", display: "flex", flexDirection: "column", animation: "slidein .22s cubic-bezier(.2,.7,.3,1)" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "20px 22px", borderBottom: "1px solid var(--border)" }}>
          <div>
            <h3 style={{ font: "700 18px/1.1 var(--font-display)", margin: 0, color: "var(--ink)", letterSpacing: "-0.01em" }}>{title}</h3>
            {sub && <p style={{ fontSize: 13, color: "var(--ink-soft)", margin: "4px 0 0" }}>{sub}</p>}
          </div>
          <button onClick={onClose} className="btn" style={{ border: "1px solid var(--border)", background: "var(--surface)",
            borderRadius: 9, width: 34, height: 34, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)", flex: "none" }}>
            <Icon name="close" size={16} stroke={2} />
          </button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 22px" }}>{children}</div>
        {footer && <div style={{ borderTop: "1px solid var(--border)", padding: "14px 22px", display: "flex", gap: 9, justifyContent: "flex-end" }}>{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Champs de formulaire ---------- */
export function FormField({ label, hint, children }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--ink)", marginBottom: 7 }}>{label}</label>
      {children}
      {hint && <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 6 }}>{hint}</div>}
    </div>
  );
}
export const inputStyle = { width: "100%", padding: "10px 13px", borderRadius: 10, border: "1px solid var(--border)",
  fontSize: 14, color: "var(--ink)", background: "var(--surface)", fontFamily: "var(--font-ui)", outline: "none", boxSizing: "border-box" };
export function TextInput(props) { return <input {...props} style={{ ...inputStyle, ...(props.style || {}) }} />; }

/* ---------- Interrupteur ---------- */
export function Switch({ on, onClick, disabled }) {
  return (
    <span onClick={() => !disabled && onClick && onClick()} style={{ width: 40, height: 23, borderRadius: 999,
      background: on ? "var(--primary)" : "var(--border)", position: "relative", transition: "background .2s", flex: "none",
      cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1 }}>
      <span style={{ position: "absolute", top: 2.5, left: on ? 19 : 2.5, width: 18, height: 18, borderRadius: "50%",
        background: "#fff", transition: "left .2s", boxShadow: "0 1px 2px rgba(0,0,0,.2)" }} />
    </span>
  );
}

/* ---------- Bouton-icône (lignes de tableaux) ---------- */
export const iconBtn = { border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 8, width: 32, height: 32, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)" };
