/**
 * Service de génération de remarques générales de bulletin via l'API Anthropic.
 * Fonctions pures — testables sans base de données ni réseau.
 */

export const SYSTEM_PROMPT = `Tu es un assistant qui rédige des remarques générales de bulletin pour un établissement scolaire belge (FW-B). Tu écris dans un registre professionnel et factuel, comme un titulaire de classe.

Règles :
- Rédige exactement 2 à 3 phrases.
- Emploie le français.
- Appuie-toi UNIQUEMENT sur les faits fournis (ne pas inventer de notes ou d'événements).
- Cette remarque est une proposition que le titulaire relira et validera avant publication.
- Ne rédige aucun préambule : commence directement par la remarque.`;

/**
 * Construit le message utilisateur pour la génération de remarque.
 *
 * @param {Object} ctx
 * @param {string} ctx.prenom
 * @param {string} ctx.nom
 * @param {string} ctx.klass
 * @param {string} ctx.period
 * @param {number} ctx.moy
 * @param {Array<{subject: string, form: number|null, cert: number|null, pondere: number|null}>} ctx.results
 * @param {string|null} ctx.best  - matière avec la meilleure pondérée
 * @param {string|null} ctx.weakest - matière avec la pondérée la plus faible
 * @param {string[]} ctx.amenagements
 * @param {Array<{type: string, motif: string, matiere: string}>} ctx.comportement
 * @returns {string}
 */
export function buildRemarkPrompt(ctx) {
  const { prenom, nom, klass, period, moy, results, best, weakest, amenagements, comportement } = ctx;

  const lines = [];
  lines.push(`Élève : ${prenom} ${nom}`);
  lines.push(`Classe : ${klass}`);
  lines.push(`Période : ${period}`);
  lines.push(`Moyenne générale : ${typeof moy === "number" ? moy.toFixed(1) : moy}/10`);

  if (best) lines.push(`Point fort : ${best}`);
  if (weakest) lines.push(`Point d'attention : ${weakest}`);

  if (results && results.length > 0) {
    const cotesLines = results
      .map((r) => {
        const p = r.pondere != null ? r.pondere.toFixed(1) : "—";
        return `  - ${r.subject} : ${p}/10`;
      })
      .join("\n");
    lines.push(`Cotes par matière :\n${cotesLines}`);
  }

  if (amenagements && amenagements.length > 0) {
    lines.push(`Aménagements raisonnables : ${amenagements.join(", ")}`);
  }

  if (comportement && comportement.length > 0) {
    const recent = comportement.slice(-5); // 5 entrées les plus récentes
    const compLines = recent
      .map((c) => `  - [${c.type}] ${c.motif} (${c.matiere})`)
      .join("\n");
    lines.push(`Points de comportement récents :\n${compLines}`);
  }

  lines.push("\nRédige la remarque générale de bulletin pour cet élève.");

  return lines.join("\n");
}
