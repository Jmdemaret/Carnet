// shell.jsx — Sidebar de navigation + barre supérieure.
import { Icon, SegTabs } from "./components.jsx";
import { PERIODS } from "./data.js";

const NAV = [
  { id: "dashboard", label: "Tableau de bord", icon: "dashboard" },
  { id: "eleves",    label: "Élèves",          icon: "students" },
  { id: "evals",     label: "Évaluations",     icon: "clipboard" },
  { id: "journal",   label: "Journal",         icon: "clock" },
  { id: "absences",  label: "Absences",        icon: "alert" },
  { id: "injection", label: "Injection",       icon: "scan" },
  { id: "bulletins", label: "Bulletins",       icon: "doc" },
];
const NAV2 = [
  { id: "analyse",  label: "Analyse",      icon: "chart" },
  { id: "programme",label: "Programme",    icon: "book" },
  { id: "admin",    label: "Administration", icon: "settings" },
];

export function Sidebar({ route, onNav, collapsed, user, onLogout }) {
  const item = (n) => {
    const active = route === n.id;
    return (
      <button key={n.id} onClick={() => onNav(n.id)} className="navitem" style={{
        display: "flex", alignItems: "center", gap: 12, width: "100%", border: "none", cursor: "pointer",
        padding: collapsed ? "11px" : "10px 12px", borderRadius: 11, justifyContent: collapsed ? "center" : "flex-start",
        background: active ? "var(--primary-soft)" : "transparent",
        color: active ? "var(--primary-ink)" : "var(--ink-soft)", fontFamily: "var(--font-ui)",
        fontWeight: active ? 700 : 600, fontSize: 14, transition: "all .15s", position: "relative" }}>
        <Icon name={n.icon} size={19} stroke={active ? 2.1 : 1.8} />
        {!collapsed && <span>{n.label}</span>}
      </button>
    );
  };
  return (
    <aside style={{ width: collapsed ? 68 : 244, flex: "none", borderRight: "1px solid var(--border)",
      background: "var(--surface)", display: "flex", flexDirection: "column", padding: collapsed ? "16px 12px" : "18px 16px",
      gap: 4, transition: "width .2s", height: "100%", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 11, padding: collapsed ? "4px 0 16px" : "4px 6px 18px", justifyContent: collapsed ? "center" : "flex-start" }}>
        <div style={{ width: 34, height: 34, borderRadius: 10, background: "var(--primary)", color: "var(--on-primary)",
          display: "grid", placeItems: "center", flex: "none", boxShadow: "0 2px 6px var(--primary-shadow)" }}>
          <Icon name="book" size={19} stroke={2.1} />
        </div>
        {!collapsed && <div style={{ lineHeight: 1.1 }}>
          <div style={{ font: "700 16px/1 var(--font-display)", color: "var(--ink)", letterSpacing: "-0.01em" }}>Carnet</div>
          <div style={{ fontSize: 11, color: "var(--ink-soft)", fontWeight: 600, marginTop: 2 }}>Suivi · FW-B</div>
        </div>}
      </div>
      {NAV.map(item)}
      <div style={{ height: 1, background: "var(--border)", margin: collapsed ? "10px 6px" : "12px 6px" }} />
      {NAV2.map(item)}
      <div style={{ flex: 1 }} />
      {!collapsed && (
        <>
          <div style={{ background: "var(--surface-2)", borderRadius: 12, padding: "12px 13px", display: "flex", gap: 10, alignItems: "center" }}>
            <div style={{ width: 36, height: 36, borderRadius: "50%", background: "oklch(0.9 0.05 255)", color: "oklch(0.4 0.11 255)",
              display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, flex: "none" }}>CL</div>
            <div style={{ lineHeight: 1.2, overflow: "hidden" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{user ? user.nom : "Utilisateur"}</div>
              <div style={{ fontSize: 11.5, color: "var(--ink-soft)", whiteSpace: "nowrap" }}>{user ? user.scope : ""}</div>
            </div>
          </div>
          {onLogout && <button onClick={onLogout} className="btn" style={{ marginTop: 8, width: "100%", border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 9, padding: "7px", fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)", cursor: "pointer", fontFamily: "var(--font-ui)" }}>Déconnexion</button>}
        </>
      )}
    </aside>
  );
}

export function TopBar({ period, onPeriod, onToggleNav, right, title, crumb, classes, klassId, onKlass, periods }) {
  return (
    <header style={{ minHeight: 64, flex: "none", borderBottom: "1px solid var(--border)", background: "var(--surface)",
      display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16, padding: "8px 22px", boxSizing: "border-box",
      position: "sticky", top: 0, zIndex: 20 }}>
      <button onClick={onToggleNav} className="btn" style={{ border: "1px solid var(--border)", background: "var(--surface)",
        borderRadius: 9, width: 36, height: 36, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)", flex: "none" }}>
        <Icon name="filter" size={17} />
      </button>
      <div style={{ minWidth: 0 }}>
        {crumb && <div style={{ fontSize: 11.5, color: "var(--ink-soft)", fontWeight: 600 }}>{crumb}</div>}
        <div style={{ font: "700 18px/1.1 var(--font-display)", color: "var(--ink)", letterSpacing: "-0.01em",
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
      </div>
      <div style={{ flex: 1 }} />
      {classes && classes.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--surface-2)", borderRadius: 10, padding: "4px 10px 4px 13px", color: "var(--ink-soft)" }}>
          <Icon name="students" size={16} />
          <select value={klassId || ""} onChange={(e) => onKlass && onKlass(Number(e.target.value))} title="Classe affichée"
            style={{ fontFamily: "var(--font-ui)", fontSize: 13.5, fontWeight: 700, padding: "6px 6px", borderRadius: 8, border: "none", background: "transparent", color: "var(--ink)", cursor: "pointer", outline: "none" }}>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </div>
      )}
      <SegTabs tabs={(periods && periods.length ? periods : PERIODS).map((p) => ({ v: p, label: p }))} value={period} onChange={onPeriod} size="sm" />
      <button className="btn" style={{ border: "1px solid var(--border)", background: "var(--surface)", borderRadius: 9,
        width: 36, height: 36, display: "grid", placeItems: "center", cursor: "pointer", color: "var(--ink-soft)", position: "relative", flex: "none" }}>
        <Icon name="bell" size={17} />
        <span style={{ position: "absolute", top: 7, right: 8, width: 7, height: 7, borderRadius: "50%", background: "var(--primary)" }} />
      </button>
      {right}
    </header>
  );
}
