import Anthropic from "@anthropic-ai/sdk";

export const DEFAULT_MODELS = {
  anthropic: "claude-haiku-4-5",
  gemini: "gemini-2.0-flash",
};

// Génère un texte via le fournisseur configuré.
// config = { provider, apiKey, model }. Lève une erreur en cas d'échec réseau/API.
export async function generateText({ provider, apiKey, model }, systemPrompt, userPrompt, { maxTokens = 400 } = {}) {
  if (!apiKey) throw new Error("Clé API manquante");

  if (provider === "anthropic") {
    const client = new Anthropic({ apiKey });
    const msg = await client.messages.create({
      model: model || DEFAULT_MODELS.anthropic,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    });
    return msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  }

  if (provider === "gemini") {
    const m = model || DEFAULT_MODELS.gemini;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { maxOutputTokens: maxTokens },
      }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`Gemini ${res.status}: ${t.slice(0, 200)}`);
    }
    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    return parts.map((p) => p.text || "").join("").trim();
  }

  throw new Error("Fournisseur IA inconnu : " + provider);
}
