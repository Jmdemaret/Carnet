// Correction ASSISTÉE d'une réponse ouverte via un LLM texte LOCAL (Ollama).
// Toujours une PROPOSITION à valider (needsReview: true), jamais une note ferme.
// Repli déterministe par mots-clés si le LLM est absent / illisible / en erreur,
// pour rester testable et utile sans GPU. Aucune donnée ne quitte la machine.
import { normalize } from "./answer-normalize.js";

const DEFAULT_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const DEFAULT_TEXT_MODEL = process.env.OLLAMA_TEXT_MODEL || "llama3.1";
const round2 = (x) => Math.round(x * 100) / 100;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// Consigne envoyée au modèle local. Sortie JSON stricte.
export function buildScorePrompt(studentAnswer, question = {}) {
  const max = Number(question.points) || 0;
  return [
    "Tu corriges la réponse d'un élève à une question ouverte (néerlandais scolaire).",
    question.prompt ? `Question : ${question.prompt}` : null,
    question.modelAnswer ? `Réponse de référence : ${question.modelAnswer}` : null,
    question.keywords && question.keywords.length ? `Éléments attendus : ${question.keywords.join(", ")}` : null,
    `Réponse de l'élève : ${studentAnswer}`,
    `Attribue une note entre 0 et ${max} (décimale autorisée).`,
    'Renvoie UNIQUEMENT un JSON : {"points": number, "justification": string, "confidence": number}',
    "- confidence entre 0 et 1. Reste prudent, n'invente rien.",
  ].filter(Boolean).join("\n");
}

// Parse tolérant de la réponse du modèle. Clampe les points dans [0, max].
export function parseScoreJson(text, max) {
  if (text == null) throw new Error("Réponse LLM vide");
  let raw = String(text).trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) raw = fenced[1].trim();
  if (raw[0] !== "{") {
    const i = raw.indexOf("{"), j = raw.lastIndexOf("}");
    if (i >= 0 && j > i) raw = raw.slice(i, j + 1);
  }
  let obj;
  try { obj = JSON.parse(raw); } catch (e) { throw new Error("JSON LLM invalide : " + e.message); }
  let pts = Number(obj.points);
  pts = Number.isFinite(pts) ? clamp(round2(pts), 0, max) : 0;
  let conf = Number(obj.confidence);
  conf = Number.isFinite(conf) ? clamp(conf, 0, 1) : 0.5;
  return { points: pts, confidence: conf, justification: obj.justification != null ? String(obj.justification) : "" };
}

// Repli déterministe : score par couverture des mots-clés attendus.
function keywordFallback(studentAnswer, question, reason) {
  const max = Number(question.points) || 0;
  const ans = normalize(studentAnswer);
  const kws = (question.keywords || []).map((k) => normalize(k)).filter(Boolean);
  if (!kws.length) {
    return { points: 0, max, method: "keywords", confidence: 0.2,
      justification: `${reason} Aucun mot-clé défini : 0 à vérifier.`, needsReview: true };
  }
  const hit = kws.filter((k) => ans.includes(k)).length;
  return { points: round2((hit / kws.length) * max), max, method: "keywords", confidence: 0.3,
    justification: `${reason} Repli mots-clés : ${hit}/${kws.length} présents.`, needsReview: true };
}

// Client LLM texte local par défaut (Ollama). Renvoie le texte brut du modèle.
function defaultLlmFn(opts) {
  const baseUrl = opts.baseUrl || DEFAULT_BASE_URL;
  const model = opts.model || DEFAULT_TEXT_MODEL;
  const fetchImpl = opts.fetch || globalThis.fetch;
  return async (prompt) => {
    if (typeof fetchImpl !== "function") throw new Error("fetch indisponible");
    const res = await fetchImpl(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        format: "json", stream: false, options: { temperature: 0 },
      }),
    });
    if (!res.ok) throw new Error(`Ollama ${res.status}`);
    const data = await res.json();
    return data?.message?.content ?? "";
  };
}

// gradeOpen(studentAnswer, question, opts) → { points, max, method, confidence,
// justification, needsReview }. opts : { llmFn, baseUrl, model, fetch }.
// llmFn === null → repli mots-clés direct (aucun réseau).
export async function gradeOpen(studentAnswer, question = {}, opts = {}) {
  const max = Number(question.points) || 0;
  const ans = String(studentAnswer ?? "").trim();
  if (!ans) {
    return { points: 0, max, method: "none", confidence: 1, justification: "Réponse vide.", needsReview: true };
  }
  if (opts.llmFn === null) return keywordFallback(studentAnswer, question, "LLM désactivé.");

  const llmFn = opts.llmFn || defaultLlmFn(opts);
  try {
    const raw = await llmFn(buildScorePrompt(studentAnswer, question));
    const parsed = parseScoreJson(raw, max);
    return { points: parsed.points, max, method: "llm", confidence: parsed.confidence,
      justification: parsed.justification, needsReview: true };
  } catch (e) {
    return keywordFallback(studentAnswer, question, `LLM indisponible (${e.message}).`);
  }
}
