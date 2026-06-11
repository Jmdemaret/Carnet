// data.js — Données mock FW-B (Fédération Wallonie-Bruxelles)

export const PERIODS = ["P1", "P2", "P3"];

// Matières color-codées. Chroma/lightness proches, on fait varier la teinte.
export const SUBJECTS = [
  { id: "fr",  nom: "Français",       abbr: "FR", hue: 12,  pond: { form: 40, cert: 60 } },
  { id: "math",nom: "Mathématiques",  abbr: "MA", hue: 255, pond: { form: 30, cert: 70 } },
  { id: "neer",nom: "Néerlandais",    abbr: "NL", hue: 40,  pond: { form: 50, cert: 50 } },
  { id: "ang", nom: "Anglais",        abbr: "AN", hue: 300, pond: { form: 50, cert: 50 } },
  { id: "sci", nom: "Sciences",       abbr: "SC", hue: 150, pond: { form: 35, cert: 65 } },
  { id: "hist",nom: "Histoire",       abbr: "HI", hue: 65,  pond: { form: 40, cert: 60 } },
  { id: "geo", nom: "Géographie",     abbr: "GE", hue: 195, pond: { form: 40, cert: 60 } },
  { id: "epc", nom: "EPC",            abbr: "EP", hue: 230, pond: { form: 60, cert: 40 } },
];

export function subjColor(hue, l = 0.55, c = 0.13) { return `oklch(${l} ${c} ${hue})`; }
export function subjSoft(hue) { return `oklch(0.95 0.035 ${hue})`; }
export function subjById(id) { return SUBJECTS.find((s) => s.id === id); }

// Aménagements raisonnables (données sensibles → cadre RGPD dans l'UI)
export const TROUBLES = {
  tdah:  { code: "TDA/H",        label: "Trouble déficitaire de l'attention" },
  dyslex:{ code: "Dyslexie",     label: "Trouble de la lecture" },
  dyscal:{ code: "Dyscalculie",  label: "Trouble du calcul" },
  dysor: { code: "Dysorthographie", label: "Trouble de l'orthographe" },
  dyspra:{ code: "Dyspraxie",    label: "Trouble de la coordination" },
  hp:    { code: "HP",           label: "Haut potentiel" },
};

export const STYLES = ["Visuel", "Auditif", "Kinesthésique", "Lecture/écriture", "Logique"];

// Élèves de 3e B. moy = moyenne pondérée P2 (/10). tend = tendance vs P1.
export const STUDENTS = [
  { id: 1,  p: "Nora",     n: "El Amrani",   moy: 5.9, tend: -0.8, comp: 3.6, part: 2.9, amenagements: ["tdah", "dyslex"], style: "Kinesthésique", focus: true },
  { id: 2,  p: "Liam",     n: "Vandenberghe",moy: 8.2, tend: 0.4,  comp: 4.6, part: 4.4, amenagements: [], style: "Logique" },
  { id: 3,  p: "Inès",     n: "Diallo",      moy: 7.4, tend: 0.2,  comp: 4.2, part: 4.0, amenagements: [], style: "Visuel" },
  { id: 4,  p: "Mathéo",   n: "Lejeune",     moy: 4.8, tend: -0.5, comp: 2.8, part: 2.4, amenagements: ["dyscal"], style: "Kinesthésique", risk: true },
  { id: 5,  p: "Sofia",    n: "Rossi",       moy: 8.9, tend: 0.3,  comp: 4.8, part: 4.7, amenagements: ["hp"], style: "Lecture/écriture" },
  { id: 6,  p: "Adam",     n: "Bouchikhi",   moy: 6.7, tend: 0.6,  comp: 4.0, part: 3.6, amenagements: [], style: "Auditif" },
  { id: 7,  p: "Camille",  n: "Dubois",      moy: 7.1, tend: -0.1, comp: 4.1, part: 3.9, amenagements: ["dysor"], style: "Visuel" },
  { id: 8,  p: "Yanis",    n: "Mertens",     moy: 5.4, tend: -0.3, comp: 3.2, part: 2.7, amenagements: [], style: "Kinesthésique", risk: true },
  { id: 9,  p: "Léa",      n: "Janssens",    moy: 8.0, tend: 0.5,  comp: 4.5, part: 4.3, amenagements: [], style: "Logique" },
  { id: 10, p: "Noah",     n: "Peeters",     moy: 6.3, tend: 0.1,  comp: 3.7, part: 3.4, amenagements: [], style: "Auditif" },
  { id: 11, p: "Aya",      n: "Benali",      moy: 7.8, tend: 0.4,  comp: 4.4, part: 4.1, amenagements: [], style: "Visuel" },
  { id: 12, p: "Tom",      n: "De Smet",     moy: 4.2, tend: -0.6, comp: 2.5, part: 2.2, amenagements: ["dyslex", "dysor"], style: "Kinesthésique", risk: true },
  { id: 13, p: "Lina",     n: "Haddad",      moy: 7.6, tend: 0.2,  comp: 4.3, part: 4.2, amenagements: [], style: "Lecture/écriture" },
  { id: 14, p: "Hugo",     n: "Maes",        moy: 6.9, tend: 0.0,  comp: 3.9, part: 3.5, amenagements: [], style: "Logique" },
  { id: 15, p: "Sara",     n: "Kowalski",    moy: 8.5, tend: 0.3,  comp: 4.7, part: 4.5, amenagements: ["hp"], style: "Logique" },
  { id: 16, p: "Eliott",   n: "Claes",       moy: 6.1, tend: -0.2, comp: 3.5, part: 3.1, amenagements: [], style: "Auditif" },
  { id: 17, p: "Maya",     n: "Nguyen",      moy: 7.3, tend: 0.1,  comp: 4.2, part: 4.0, amenagements: [], style: "Visuel" },
  { id: 18, p: "Rayan",    n: "Toussaint",   moy: 5.7, tend: -0.4, comp: 3.0, part: 2.8, amenagements: ["tdah"], style: "Kinesthésique", risk: true },
];

export function initials(s) {
  const p = s.prenom || s.p || "";
  const n = s.nom || s.n || "";
  return ((p[0] || "") + (n[0] || "")).toUpperCase();
}
export function fullName(s) { return `${s.p} ${s.n}`; }

// Couleur d'avatar stable par élève (teintes douces, variées)
export function avatarColor(id) {
  const hue = (id * 47) % 360;
  return { bg: `oklch(0.92 0.05 ${hue})`, fg: `oklch(0.42 0.11 ${hue})` };
}

// --- Résultats par matière pour la FICHE ÉLÈVE ---
// Génère des cotes plausibles autour de la moyenne de l'élève.
export function seededResults(student) {
  let seed = student.id * 7 + 3;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  return SUBJECTS.map((sub) => {
    const base = student.moy + (rnd() - 0.5) * 3.2;
    const form = Math.max(1.5, Math.min(10, base + (rnd() - 0.4) * 1.8));
    const cert = Math.max(1.5, Math.min(10, base + (rnd() - 0.5) * 1.6));
    const pondere = (form * sub.pond.form + cert * sub.pond.cert) / 100;
    const evals = [
      { t: "Évaluation formative", type: "form", date: "14/01", note: round1(form - 0.4 + rnd() * 0.8), bareme: 10 },
      { t: "Interrogation", type: "form", date: "23/01", note: round1(form - 0.2 + rnd() * 0.6), bareme: 10 },
      { t: "Contrôle certificatif", type: "cert", date: "06/02", note: round1(cert + rnd() * 0.4 - 0.2), bareme: 10 },
    ];
    return { sub, form: round1(form), cert: round1(cert), pondere: round1(pondere), evals, tend: round1((rnd() - 0.5) * 1.4) };
  });
}
export function round1(x) { return Math.round(x * 10) / 10; }

// Historique comportement / participation (élève focus)
export const COMPORTEMENT = [
  { date: "07/02", type: "pos", motif: "Participation active", matiere: "Sciences", note: "A présenté l'expérience au groupe." },
  { date: "05/02", type: "neg", motif: "Devoir non remis", matiere: "Mathématiques", note: "2e oubli sur la période." },
  { date: "31/01", type: "neutre", motif: "Aménagement appliqué", matiere: "Français", note: "Tiers-temps accordé pour l'évaluation." },
  { date: "27/01", type: "pos", motif: "Entraide", matiere: "EPC", note: "A aidé un camarade en difficulté." },
  { date: "22/01", type: "neg", motif: "Bavardages", matiere: "Néerlandais", note: "Rappelée à l'ordre 2×." },
  { date: "15/01", type: "neutre", motif: "Absence justifiée", matiere: "—", note: "Certificat médical." },
];

// Évaluations pour l'ÉCRAN SAISIE (par matière). Période courante P2.
export const EVAL_LIST = {
  math: [
    { id: "m1", titre: "Équations du 1er degré", type: "cert", date: "06/02", pond: 30, bareme: 10, themes: ["Algèbre", "Résolution d'équations"], encode: true },
    { id: "m2", titre: "Interro — fractions", type: "form", date: "29/01", pond: 10, bareme: 10, themes: ["Fractions"], encode: true },
    { id: "m3", titre: "Théorème de Pythagore", type: "cert", date: "20/02", pond: 30, bareme: 20, themes: ["Géométrie", "Triangles rectangles"], encode: false },
    { id: "m4", titre: "Devoir — proportionnalité", type: "form", date: "24/02", pond: 5, bareme: 10, themes: ["Proportionnalité"], encode: false },
  ],
  fr: [
    { id: "f1", titre: "Dissertation argumentée", type: "cert", date: "04/02", pond: 35, bareme: 20, themes: ["Argumentation", "Texte d'opinion"], encode: true },
    { id: "f2", titre: "Dictée préparée", type: "form", date: "28/01", pond: 10, bareme: 10, themes: ["Orthographe"], encode: true },
    { id: "f3", titre: "Lecture — analyse de nouvelle", type: "cert", date: "18/02", pond: 25, bareme: 20, themes: ["Compréhension", "Genre narratif"], encode: false },
  ],
  sci: [
    { id: "s1", titre: "La cellule", type: "cert", date: "03/02", pond: 30, bareme: 20, themes: ["Biologie cellulaire"], encode: true },
    { id: "s2", titre: "Labo — densité", type: "form", date: "10/02", pond: 15, bareme: 10, themes: ["Méthode expérimentale", "Masse volumique"], encode: false },
  ],
};

// Programme / curriculum (module couverture) — par matière, P2
// evals = nb d'évaluations rattachées au thème (0 = non couvert)
export const PROGRAMME = {
  math: [
    { theme: "Fractions", comp: "Calculer avec des fractions", evals: 1 },
    { theme: "Proportionnalité", comp: "Résoudre un problème de proportionnalité", evals: 1 },
    { theme: "Équations du 1er degré", comp: "Mettre en équation et résoudre", evals: 2 },
    { theme: "Géométrie — triangles", comp: "Appliquer le théorème de Pythagore", evals: 0 },
    { theme: "Statistiques descriptives", comp: "Lire et produire un graphique", evals: 0 },
  ],
  fr: [
    { theme: "Argumentation", comp: "Rédiger un texte d'opinion", evals: 1 },
    { theme: "Orthographe", comp: "Maîtriser les accords", evals: 1 },
    { theme: "Compréhension à la lecture", comp: "Analyser un texte narratif", evals: 1 },
    { theme: "Expression orale", comp: "Présenter un exposé structuré", evals: 0 },
  ],
  sci: [
    { theme: "Biologie cellulaire", comp: "Décrire la cellule", evals: 1 },
    { theme: "Méthode expérimentale", comp: "Mener une démarche scientifique", evals: 1 },
    { theme: "Énergie", comp: "Distinguer les formes d'énergie", evals: 0 },
  ],
};

// Motifs de comportement (administration)
export const MOTIFS = {
  pos: ["Participation active", "Entraide", "Travail soigné", "Progrès notable", "Autonomie"],
  neg: ["Devoir non remis", "Bavardages", "Matériel oublié", "Retard", "Manque de respect"],
  neutre: ["Aménagement appliqué", "Absence justifiée", "Entretien parents"],
};

// Communications parents (mock) — par élève
export const PARENT_MSGS = [
  { studentId: 4, canal: "comportement", date: "06/02", titre: "Devoirs de mathématiques non remis", lu: false, dir: "out" },
  { studentId: 1, canal: "bulletin", date: "05/02", titre: "Bulletin P2 disponible", lu: true, dir: "out" },
  { studentId: 12, canal: "comportement", date: "03/02", titre: "Demande de rendez-vous", lu: true, dir: "in" },
  { studentId: 0, canal: "general", date: "01/02", titre: "Réunion de parents — 28/02 à 18h", lu: true, dir: "out", broadcast: true },
  { studentId: 5, canal: "general", date: "29/01", titre: "Sortie pédagogique — autorisation", lu: true, dir: "out" },
];

// Classes de l'établissement (administration)
export const CLASSES = [
  { id: "3b", nom: "3e B", niveau: "3e", titulaire: "C. Lambert", effectif: 18, cours: ["fr", "math", "neer", "ang", "sci", "hist", "geo", "epc"], active: true },
  { id: "3a", nom: "3e A", niveau: "3e", titulaire: "M. Denis", effectif: 20, cours: ["fr", "math", "neer", "ang", "sci", "hist", "geo", "epc"], active: true },
  { id: "4a", nom: "4e A", niveau: "4e", titulaire: "S. Moreau", effectif: 22, cours: ["fr", "math", "neer", "ang", "sci"], active: true },
  { id: "4b", nom: "4e B", niveau: "4e", titulaire: "A. Petit", effectif: 19, cours: ["fr", "math", "neer", "ang", "sci"], active: true },
  { id: "5a", nom: "5e A", niveau: "5e", titulaire: "L. Garcia", effectif: 17, cours: ["fr", "math", "hist", "geo"], active: false },
];

// Personnel & rôles (administration)
export const ROLES = {
  direction:  { label: "Direction",   c: "285", desc: "Accès complet, rapports, paramètres" },
  titulaire:  { label: "Titulaire",   c: "230", desc: "Sa classe : tout + bulletins + aménagements" },
  enseignant: { label: "Enseignant",  c: "150", desc: "Ses cours : évaluations & cotes" },
  educateur:  { label: "Éducateur",   c: "60",  desc: "Comportement & communication" },
};
export const STAFF = [
  { id: 1, nom: "Camille Lambert", role: "titulaire", scope: "3e B", actif: true },
  { id: 2, nom: "Marc Denis", role: "titulaire", scope: "3e A", actif: true },
  { id: 3, nom: "Sophie Moreau", role: "enseignant", scope: "Mathématiques · 3e-4e", actif: true },
  { id: 4, nom: "Anne Petit", role: "enseignant", scope: "Français · 4e", actif: true },
  { id: 5, nom: "Luis Garcia", role: "direction", scope: "Établissement", actif: true },
  { id: 6, nom: "Karim Haddad", role: "educateur", scope: "3e-4e", actif: false },
];
