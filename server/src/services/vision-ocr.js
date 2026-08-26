// Lecture d'une copie d'évaluation MANUSCRITE via un modèle de vision LOCAL
// (Ollama). Aucune donnée ne quitte la machine — conforme au RGPD et sans coût
// de jetons. Voir le README pour installer Ollama et tirer un modèle de vision.
//
// La logique de parsing/normalisation (parseVisionJson, normalizeExtraction)
// est PURE et testable sans Ollama. Seul extractFromImage fait l'appel réseau.

const DEFAULT_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const DEFAULT_MODEL = process.env.OLLAMA_VISION_MODEL || "llama3.2-vision";

// Construit la consigne envoyée au modèle. Si l'évaluation a des sections
// connues, on les fournit pour cadrer la lecture.
export function buildVisionPrompt(sections = []) {
  const secLines = sections.length
    ? "L'évaluation comporte ces parties (barème entre parenthèses) :\n" +
      sections.map((s, i) => `${i + 1}. ${s.titre} (/${s.pointsMax})`).join("\n")
    : "L'évaluation peut comporter une note globale et/ou des sous-parties.";
  return [
    "Tu lis une copie d'évaluation scolaire MANUSCRITE rédigée en néerlandais.",
    secLines,
    "Renvoie UNIQUEMENT un objet JSON valide, sans aucun texte autour, au format :",
    '{"naam": string|null, "totaal": number|null, "barema": number|null, ' +
      '"secties": [{"titel": string, "punten": number|null, "max": number|null}], ' +
      '"leesbaarheid": number}',
    "- naam : le nom de l'élève écrit sur la copie ;",
    "- totaal : la note totale obtenue ; barema : le barème total ;",
    "- punten : points obtenus par section ; max : barème de la section ;",
    "- leesbaarheid : ta confiance de lecture, entre 0 et 1.",
    "Utilise le point décimal. N'invente rien : mets null si c'est illisible.",
  ].join("\n");
}

function num(v) {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Transforme l'objet brut (clés néerlandaises) en structure interne stable.
export function normalizeExtraction(obj) {
  const o = obj || {};
  const sections = Array.isArray(o.secties)
    ? o.secties.map((s) => ({
        titre: s?.titel != null ? String(s.titel).trim() : null,
        points: num(s?.punten),
        max: num(s?.max),
      }))
    : [];
  let confidence = num(o.leesbaarheid);
  confidence = confidence == null ? 0.5 : Math.max(0, Math.min(1, confidence));
  return {
    rawName: o.naam != null ? String(o.naam).trim() : null,
    total: num(o.totaal),
    bareme: num(o.barema),
    sections,
    confidence,
  };
}

// Parse la réponse texte du modèle en extraction normalisée. Tolère un bloc
// ```json``` ou du texte parasite autour de l'objet.
export function parseVisionJson(text) {
  if (text == null) throw new Error("Réponse vision vide");
  let raw = String(text).trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) raw = fenced[1].trim();
  if (raw[0] !== "{") {
    const i = raw.indexOf("{");
    const j = raw.lastIndexOf("}");
    if (i >= 0 && j > i) raw = raw.slice(i, j + 1);
  }
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    throw new Error("JSON de vision invalide : " + e.message);
  }
  return normalizeExtraction(obj);
}

function stripDataUrl(b64) {
  const s = String(b64);
  const i = s.indexOf("base64,");
  return i >= 0 ? s.slice(i + 7) : s;
}

// Lit une image (base64) via Ollama et renvoie l'extraction normalisée.
// opts : { baseUrl, model, sections, prompt, fetch }. `fetch` est injectable
// pour les tests.
export async function extractFromImage(imageBase64, opts = {}) {
  const baseUrl = opts.baseUrl || DEFAULT_BASE_URL;
  const model = opts.model || DEFAULT_MODEL;
  const prompt = opts.prompt || buildVisionPrompt(opts.sections || []);
  const fetchImpl = opts.fetch || globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new Error("fetch indisponible dans cet environnement");
  }

  let res;
  try {
    res = await fetchImpl(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt, images: [stripDataUrl(imageBase64)] }],
        format: "json",
        stream: false,
        options: { temperature: 0 },
      }),
    });
  } catch (e) {
    throw new Error(
      `Ollama injoignable sur ${baseUrl} (${e.message}). ` +
        `Lance \`ollama serve\` puis \`ollama pull ${model}\`.`
    );
  }

  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Ollama ${res.status}: ${t.slice(0, 200)}`);
  }
  const data = await res.json();
  const content = data?.message?.content ?? "";
  return parseVisionJson(content);
}
