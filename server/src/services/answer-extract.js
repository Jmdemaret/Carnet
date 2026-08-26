// Extraction des RÉPONSES manuscrites PAR QUESTION via vision LOCALE (Ollama).
// Étend l'esprit de vision-ocr.js : au lieu de lire nom+total, on lit le TEXTE
// de la réponse de l'élève pour CHAQUE question fournie. Aucune donnée ne quitte
// la machine (RGPD, zéro coût de jetons).
//
// AVERTISSEMENT honnêteté : c'est le maillon le MOINS fiable de la chaîne
// (manuscrit libre en néerlandais). Chaque réponse porte une confiance, les
// blancs/illisibles → null, et la correction (grade-evaluation) marque ensuite
// ces lignes en needsReview. Le parsing/normalisation est PUR et testable sans
// Ollama ; seul extractAnswers fait l'appel réseau (fetch injectable).

const DEFAULT_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const DEFAULT_MODEL = process.env.OLLAMA_VISION_MODEL || "llama3.2-vision";

function clamp01(x) {
  const n = Number(x);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5;
}
const round2 = (x) => Math.round(x * 100) / 100;

// Consigne envoyée au modèle : questions numérotées, réponse JSON par id.
export function buildAnswerPrompt(questions = []) {
  const qLines = questions.length
    ? questions.map((q, i) => `${i + 1}. (id=${q.id}) ${q.prompt ?? ""}`.trim()).join("\n")
    : "(aucune question fournie)";
  return [
    "Tu lis une copie d'évaluation scolaire MANUSCRITE rédigée en néerlandais.",
    "Voici les questions de l'évaluation :",
    qLines,
    "Pour CHAQUE question, recopie fidèlement la réponse écrite par l'élève.",
    "Renvoie UNIQUEMENT un objet JSON valide, sans texte autour, au format :",
    '{"antwoorden": [{"id": string, "tekst": string|null, "zekerheid": number}]}',
    "- id : l'identifiant de la question (le id= indiqué) ;",
    "- tekst : la réponse manuscrite recopiée, ou null si vide/illisible ;",
    "- zekerheid : ta confiance de lecture entre 0 et 1.",
    "N'invente rien : mets null et une zekerheid basse si tu n'es pas sûr.",
  ].join("\n");
}

// Aligne l'objet brut sur les questions demandées : une entrée par question,
// text=null si absente/vide. confidence globale = moyenne des réponses lues.
export function normalizeAnswers(obj, questions = []) {
  const arr = Array.isArray(obj?.antwoorden) ? obj.antwoorden : [];
  const byId = new Map();
  for (const a of arr) {
    if (a == null || a.id == null) continue;
    const text = a.tekst != null && String(a.tekst).trim() !== "" ? String(a.tekst).trim() : null;
    byId.set(String(a.id), { text, confidence: clamp01(a.zekerheid) });
  }
  const answers = questions.map((q) => {
    const got = byId.get(String(q.id));
    return { questionId: q.id, text: got ? got.text : null, confidence: got ? got.confidence : 0 };
  });
  const seen = answers.filter((a) => a.text != null);
  const confidence = seen.length ? round2(seen.reduce((s, a) => s + a.confidence, 0) / seen.length) : 0;
  return { answers, confidence };
}

// Parse tolérant (bloc ```json ou texte parasite autour de l'objet).
export function parseAnswersJson(text, questions = []) {
  if (text == null) throw new Error("Réponse vision vide");
  let raw = String(text).trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) raw = fenced[1].trim();
  if (raw[0] !== "{") {
    const i = raw.indexOf("{"), j = raw.lastIndexOf("}");
    if (i >= 0 && j > i) raw = raw.slice(i, j + 1);
  }
  let obj;
  try { obj = JSON.parse(raw); } catch (e) { throw new Error("JSON de vision invalide : " + e.message); }
  return normalizeAnswers(obj, questions);
}

function stripDataUrl(b64) {
  const s = String(b64);
  const i = s.indexOf("base64,");
  return i >= 0 ? s.slice(i + 7) : s;
}

// Lit une image (base64) et renvoie les réponses par question.
// opts : { baseUrl, model, prompt, fetch }. `fetch` est injectable pour les tests.
export async function extractAnswers(imageBase64, questions = [], opts = {}) {
  const baseUrl = opts.baseUrl || DEFAULT_BASE_URL;
  const model = opts.model || DEFAULT_MODEL;
  const prompt = opts.prompt || buildAnswerPrompt(questions);
  const fetchImpl = opts.fetch || globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new Error("fetch indisponible dans cet environnement");

  let res;
  try {
    res = await fetchImpl(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt, images: [stripDataUrl(imageBase64)] }],
        format: "json", stream: false, options: { temperature: 0 },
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
  return parseAnswersJson(content, questions);
}

// Convertit le résultat en map questionId -> texte, prête pour gradeEvaluation.
export function answersToMap(result) {
  const map = {};
  for (const a of result?.answers || []) map[a.questionId] = a.text ?? "";
  return map;
}
