// Injection.jsx — Injection évaluations : upload modèle + bulk upload IA.
import { Fragment, useState } from "react";
import { Avatar, Btn, Card, Icon, SectionTitle, SegTabs } from "../components.jsx";
import { STUDENTS, fullName, round1 } from "../data.js";

export function ScreenInjection() {
  const [step, setStep] = useState(1);       // 1 modèle · 2 copies · 3 traitement · 4 validation
  const [mode, setMode] = useState("scan");   // scan | tableur
  const [modele, setModele] = useState(false);
  const [copies, setCopies] = useState(0);

  function launch() { setStep(3); setTimeout(() => { setStep(4); }, 1900); }

  const steps = [["1", "Modèle de correction"], ["2", "Copies des élèves"], ["3", "Traitement IA"], ["4", "Validation"]];

  return (
    <div className="screen" style={{ maxWidth: 980 }}>
      <SectionTitle sub="Importer un barème puis les copies pour extraire automatiquement les points.">Injection des évaluations</SectionTitle>

      {/* Stepper */}
      <div style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: "var(--gap)", flexWrap: "wrap" }}>
        {steps.map(([n, lab], i) => {
          const done = +n < step, cur = +n === step;
          return (
            <Fragment key={n}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span style={{ width: 28, height: 28, borderRadius: "50%", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, flex: "none",
                  background: done ? "var(--primary)" : cur ? "var(--primary-soft)" : "var(--surface-2)",
                  color: done ? "var(--on-primary)" : cur ? "var(--primary-ink)" : "var(--ink-soft)" }}>
                  {done ? <Icon name="check" size={15} stroke={2.5} /> : n}
                </span>
                <span style={{ fontSize: 13, fontWeight: cur ? 700 : 600, color: cur ? "var(--ink)" : "var(--ink-soft)" }}>{lab}</span>
              </div>
              {i < steps.length - 1 && <div style={{ flex: 1, minWidth: 24, height: 2, background: "var(--border)", margin: "0 12px" }} />}
            </Fragment>
          );
        })}
      </div>

      {/* Bandeau honnêteté */}
      <Card style={{ marginBottom: "var(--gap)", display: "flex", gap: 12, alignItems: "flex-start", borderColor: "oklch(0.88 0.05 60)", background: "oklch(0.99 0.02 75)" }}>
        <span style={{ color: "oklch(0.6 0.13 60)", marginTop: 1 }}><Icon name="alert" size={18} stroke={2} /></span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>Fiabilité de l'extraction</div>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0", lineHeight: 1.5 }}>
            Un <b>tableur structuré</b> (Excel/CSV) est lu de façon fiable. Les <b>copies manuscrites scannées</b> donnent un résultat indicatif à <b>vérifier ligne par ligne</b>. Aucune cote n'est enregistrée sans votre validation.
          </p>
        </div>
      </Card>

      {/* Étape 1 — modèle */}
      {step === 1 && (
        <Card>
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <SegTabs value={mode} onChange={setMode} tabs={[{ v: "scan", label: "Scan / PDF" }, { v: "tableur", label: "Tableur (fiable)" }]} />
          </div>
          <Dropzone icon="doc" titre={mode === "tableur" ? "Déposez le gabarit (CSV / Excel)" : "Déposez le modèle corrigé (PDF / scan)"}
            sous="Barème, pondérations et structure des questions" filled={modele} fileName={modele ? (mode === "tableur" ? "bareme_eval.xlsx" : "correction_modele.pdf") : null}
            onAdd={() => setModele(true)} />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
            <Btn kind="primary" icon="arrow" onClick={() => setStep(2)} style={{ opacity: modele ? 1 : 0.5, pointerEvents: modele ? "auto" : "none" }}>Étape suivante</Btn>
          </div>
        </Card>
      )}

      {/* Étape 2 — copies */}
      {step === 2 && (
        <Card>
          <Dropzone icon="scan" titre={mode === "tableur" ? "Déposez le tableur des résultats" : "Déposez les copies des élèves (lot)"}
            sous={mode === "tableur" ? "Une ligne par élève" : "JPG / PDF multipage · jusqu'à 30 copies"} filled={copies > 0}
            fileName={copies > 0 ? `${copies} fichier${copies > 1 ? "s" : ""} importé${copies > 1 ? "s" : ""}` : null}
            onAdd={() => setCopies(mode === "tableur" ? 18 : 16)} />
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
            <Btn kind="quiet" onClick={() => setStep(1)}>Retour</Btn>
            <Btn kind="ai" icon="sparkle" onClick={launch} style={{ opacity: copies ? 1 : 0.5, pointerEvents: copies ? "auto" : "none" }}>Lancer le traitement IA</Btn>
          </div>
        </Card>
      )}

      {/* Étape 3 — traitement */}
      {step === 3 && (
        <Card style={{ textAlign: "center", padding: "44px 24px" }}>
          <div className="spinner" style={{ width: 34, height: 34, border: "3.5px solid var(--ai-border)", borderTopColor: "var(--ai-ink)", borderRadius: "50%", margin: "0 auto 16px", animation: "spin .8s linear infinite" }} />
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>Extraction des points et pondérations…</div>
          <div style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 5 }}>Lecture des copies et association au barème</div>
        </Card>
      )}

      {/* Étape 4 — validation */}
      {step === 4 && <InjectionResults mode={mode} onRestart={() => { setStep(1); setModele(false); setCopies(0); }} />}
    </div>
  );
}

function Dropzone({ icon, titre, sous, filled, fileName, onAdd }) {
  return (
    <button onClick={onAdd} style={{ width: "100%", border: `1.5px dashed ${filled ? "var(--primary)" : "var(--border)"}`, borderRadius: 14,
      padding: "34px 24px", background: filled ? "var(--primary-soft)" : "var(--surface-2)", cursor: "pointer", textAlign: "center", fontFamily: "var(--font-ui)", transition: "all .15s" }}>
      <div style={{ width: 50, height: 50, borderRadius: 13, background: "var(--surface)", color: filled ? "var(--primary)" : "var(--ink-soft)", display: "grid", placeItems: "center", margin: "0 auto 13px", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
        <Icon name={filled ? "check" : icon} size={24} stroke={2} />
      </div>
      <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--ink)" }}>{filled ? fileName : titre}</div>
      <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 4 }}>{filled ? "Cliquez pour remplacer" : sous}</div>
    </button>
  );
}

function InjectionResults({ mode, onRestart }) {
  // Confiance : tableur = haute partout ; scan = mélange
  const rows = STUDENTS.slice(0, 12).map((s, i) => {
    const note = round1(Math.max(1, Math.min(10, s.moy + ((i * 31) % 6 - 3) * 0.4)));
    const conf = mode === "tableur" ? "haut" : (i % 5 === 0 ? "bas" : i % 3 === 0 ? "moyen" : "haut");
    return { s, note, conf };
  });
  const aVerif = rows.filter((r) => r.conf !== "haut").length;
  const confMeta = { haut: { c: "150", t: "Fiable" }, moyen: { c: "60", t: "À confirmer" }, bas: { c: "25", t: "À vérifier" } };

  return (
    <Card pad={false}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h3 style={{ font: "700 15px/1 var(--font-display)", margin: 0, color: "var(--ink)" }}>Résultats extraits — à valider</h3>
          <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "3px 0 0" }}>
            {rows.length} cotes extraites · {aVerif === 0 ? "toutes fiables" : `${aVerif} à vérifier`}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn kind="quiet" size="sm" onClick={onRestart}>Recommencer</Btn>
          <Btn kind="primary" size="sm" icon="check">Valider & enregistrer</Btn>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 110px 130px", padding: "0 18px 8px", fontSize: 11.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4 }}>
        <span>Élève</span><span style={{ textAlign: "center" }}>Cote extraite</span><span style={{ textAlign: "center" }}>Confiance IA</span>
      </div>
      {rows.map((r) => {
        const cm = confMeta[r.conf];
        return (
          <div key={r.s.id} style={{ display: "grid", gridTemplateColumns: "1fr 110px 130px", alignItems: "center", padding: "9px 18px", borderTop: "1px solid var(--border)",
            background: r.conf === "bas" ? "oklch(0.985 0.02 25)" : "transparent" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar student={r.s} size={30} /><span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{fullName(r.s)}</span></span>
            <span style={{ display: "flex", justifyContent: "center" }}>
              <input defaultValue={r.note} style={{ width: 60, textAlign: "center", border: `1px solid ${r.conf !== "haut" ? "oklch(0.8 0.1 40)" : "var(--border)"}`, borderRadius: 8, padding: "6px 8px", fontFamily: "var(--font-num)", fontWeight: 700, fontSize: 13.5, color: "var(--ink)", background: "var(--surface)", outline: "none" }} />
            </span>
            <span style={{ display: "flex", justifyContent: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, color: `oklch(0.45 0.12 ${cm.c})`, background: `oklch(0.95 0.04 ${cm.c})` }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: `oklch(0.58 0.14 ${cm.c})` }} />{cm.t}
              </span>
            </span>
          </div>
        );
      })}
    </Card>
  );
}
