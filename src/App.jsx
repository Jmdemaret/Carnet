// App.jsx — Routing, état global, thème (direction visuelle « Atelier » validée).
import { useState, useEffect } from "react";
import { Sidebar, TopBar } from "./shell.jsx";
import { STUDENTS, fullName } from "./data.js";
import { ScreenDashboard } from "./screens/Dashboard.jsx";
import { ScreenEleves } from "./screens/Eleves.jsx";
import { ScreenEleve } from "./screens/Eleve.jsx";
import { ScreenEvaluations } from "./screens/Evaluations.jsx";
import { ScreenInjection } from "./screens/Injection.jsx";
import { PresenceBar } from "./screens/Presence.jsx";
import { ScreenAbsences } from "./screens/Absences.jsx";
import { ScreenAnalyse } from "./screens/Analyse.jsx";
import { ScreenProgramme } from "./screens/Programme.jsx";
import { ScreenJournal } from "./screens/Journal.jsx";
import { ScreenParents } from "./screens/Parents.jsx";
import { ScreenAdmin } from "./screens/Admin.jsx";
import { ScreenBulletin } from "./screens/Bulletin.jsx";
import { useAuth, LoginScreen } from "./auth.jsx";
import { api } from "./api.js";

// Thème retenu lors de la phase de design (direction « Atelier ») :
// bleu institutionnel, Bricolage Grotesque + Hanken Grotesque, densité regular,
// coins arrondis 14px, cotes colorées.
const THEME = {
  primary: "#2f6bd6",
  radius: 14,
  tint: "0.99 0.006 255",
  shadow: "0 1px 2px rgba(20,30,60,.05)",
  fontDisplay: "'Bricolage Grotesque'",
  fontUi: "'Hanken Grotesque'",
  pad: 18, gap: 18, base: 15.5, h2: 18,
};

export default function App() {
  const { user, ready, logout } = useAuth();
  const [route, setRoute] = useState("dashboard");
  const [eleve, setEleve] = useState(STUDENTS.find((s) => s.focus) || STUDENTS[0]);
  const [period, setPeriod] = useState("P2");
  const [collapsed, setCollapsed] = useState(false);
  const [classes, setClasses] = useState([]);
  const [klass, setKlass] = useState(null);
  const [periods, setPeriods] = useState(["P1", "P2", "P3"]);
  useEffect(() => {
    if (!user) return;
    api("/classes")
      .then((cs) => { const act = cs.filter((c) => c.active); setClasses(act); setKlass((cur) => cur || act.find((c) => c.nom === "3e B") || act[0] || null); })
      .catch(() => { setClasses([]); setKlass(null); });
    api("/periods")
      .then((ps) => { if (ps.length) setPeriods(ps.map((p) => p.code)); })
      .catch(() => {});
  }, [user]);

  const vars = {
    "--primary": THEME.primary,
    "--on-primary": "#ffffff",
    "--primary-soft": `color-mix(in srgb, ${THEME.primary} 13%, #ffffff)`,
    "--primary-ink": `color-mix(in srgb, ${THEME.primary} 72%, #111418)`,
    "--primary-shadow": `color-mix(in srgb, ${THEME.primary} 35%, transparent)`,
    "--ai-ink": "oklch(0.5 0.18 295)",
    "--ai-soft": "oklch(0.95 0.04 295)",
    "--ai-border": "oklch(0.9 0.05 295)",
    "--ai-bg": "oklch(0.985 0.012 295)",
    "--bg": `oklch(${THEME.tint})`,
    "--surface": "#ffffff",
    "--surface-2": "oklch(0.965 0.006 255)",
    "--border": "oklch(0.92 0.006 255)",
    "--ink": "oklch(0.26 0.02 260)",
    "--ink-soft": "oklch(0.55 0.015 260)",
    "--radius": THEME.radius + "px",
    "--card-pad": THEME.pad + "px",
    "--gap": THEME.gap + "px",
    "--h2": THEME.h2 + "px",
    "--font-display": `${THEME.fontDisplay}, system-ui, sans-serif`,
    "--font-ui": `${THEME.fontUi}, system-ui, sans-serif`,
    "--font-num": "'Spline Sans Mono', ui-monospace, monospace",
    "--card-shadow": THEME.shadow,
    fontSize: THEME.base + "px",
    fontFamily: "var(--font-ui)",
    color: "var(--ink)",
    background: "var(--bg)",
  };

  const cn = klass ? klass.nom : "—";
  const titles = {
    dashboard: { t: "Tableau de bord", c: `Classe ${cn}` },
    eleves: { t: "Élèves", c: `Classe ${cn}` },
    eleve: { t: eleve ? `${eleve.prenom || eleve.p} ${eleve.nom || eleve.n}` : "Élève", c: `Élèves · ${cn}` },
    evals: { t: "Évaluations", c: `Classe ${cn}` },
    journal: { t: "Journal de classe", c: "Horaire & séances" },
    injection: { t: "Injection des évaluations", c: "Import IA" },
    absences: { t: "Absences", c: `Classe ${cn}` },
    analyse: { t: "Analyse", c: `Classe ${cn}` },
    programme: { t: "Programme & couverture", c: `Classe ${cn}` },
    parents: { t: "Communication parents", c: `Classe ${cn}` },
    admin: { t: "Administration", c: "Établissement" },
    bulletins: { t: "Bulletins", c: `Classe ${cn} · Période ${period}` },
  };
  const head = titles[route] || { t: route, c: "3e B" };

  function openEleve(s) { setEleve(s); setRoute("eleve"); }

  if (!ready) return null;
  if (!user) return <LoginScreen />;

  return (
    <div style={{ ...vars, height: "100vh", display: "flex", overflow: "hidden" }}>
      <div className="no-print" style={{ display: "flex", height: "100%" }}>
        <Sidebar route={route === "eleve" ? "eleves" : route} onNav={setRoute} collapsed={collapsed} user={user} onLogout={logout} />
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, height: "100%" }}>
        <div className="no-print">
          <TopBar period={period} onPeriod={setPeriod} onToggleNav={() => setCollapsed((c) => !c)}
            title={head.t} crumb={head.c}
            classes={classes} klassId={klass?.id} onKlass={(id) => setKlass(classes.find((c) => c.id === id) || null)} periods={periods}
            right={<PresenceBar klass={klass} />} />
        </div>
        <main className="main-scroll" style={{ flex: 1, overflowY: "auto", padding: "var(--gap)" }}>
          {route === "dashboard" && <ScreenDashboard period={period} klassId={klass?.id} klass={klass} onOpenEleve={openEleve} />}
          {route === "eleves" && <ScreenEleves klassId={klass?.id} onOpenEleve={openEleve} />}
          {route === "eleve" && <ScreenEleve studentId={eleve?.id} period={period} />}
          {route === "evals" && <ScreenEvaluations period={period} klassId={klass?.id} klassNiveau={klass?.niveau} />}
          {route === "journal" && <ScreenJournal klassId={klass?.id} period={period} />}
          {route === "injection" && <ScreenInjection klass={klass} period={period} />}
          {route === "absences" && <ScreenAbsences klass={klass} />}
          {route === "analyse" && <ScreenAnalyse period={period} klassId={klass?.id} onOpenEleve={openEleve} />}
          {route === "programme" && <ScreenProgramme klassId={klass?.id} />}
          {route === "parents" && <ScreenParents />}
          {route === "admin" && <ScreenAdmin />}
          {route === "bulletins" && <ScreenBulletin period={period} klassId={klass?.id} />}
        </main>
      </div>
    </div>
  );
}
