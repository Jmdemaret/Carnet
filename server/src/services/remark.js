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

/**
 * Génère une remarque de bulletin déterministe (sans appel IA).
 *
 * @param {Object} ctx
 * @param {string} ctx.prenom
 * @param {number} ctx.moy           — moyenne /10 (0 si aucune note)
 * @param {number} ctx.tend          — tendance vs période précédente (>0 = progression)
 * @param {string|null} ctx.best     — nom de la matière la plus forte
 * @param {string|null} ctx.weakest  — nom de la matière la plus faible
 * @param {boolean} ctx.hasAmen      — l'élève a des aménagements raisonnables
 * @param {number} ctx.comportementPos — nb d'entrées comportement positives
 * @param {number} ctx.comportementNeg — nb d'entrées comportement négatives
 * @returns {string} remarque en 2-3 phrases
 */
export function buildTemplateRemark(ctx) {
  const { prenom, moy, tend, best, weakest, hasAmen, comportementPos, comportementNeg } = ctx;

  // ── Phrase 1 : niveau global + tendance ─────────────────────────────────────
  let levelPhrase;
  if (moy >= 8) {
    levelPhrase = `${prenom} réalise une très bonne période`;
  } else if (moy >= 7) {
    levelPhrase = `${prenom} fournit un travail régulier et solide`;
  } else if (moy >= 6) {
    levelPhrase = `${prenom} fournit un travail globalement satisfaisant`;
  } else if (moy >= 5) {
    levelPhrase = `${prenom} fournit un travail irrégulier`;
  } else {
    levelPhrase = `${prenom} traverse une période difficile`;
  }

  if (tend > 0.3) {
    levelPhrase += ", en progression";
  } else if (tend < -0.3) {
    levelPhrase += ", en recul par rapport à la période précédente";
  }

  const s1 = levelPhrase + ".";

  // ── Phrase 2 : points forts / attention ────────────────────────────────────
  let s2 = "";
  if (best) {
    let s2parts = `Les résultats en ${best.toLowerCase()} sont encourageants`;
    if (moy < 6 && weakest) {
      s2parts += `, mais ${weakest.toLowerCase()} reste fragile et demande un soutien ciblé`;
    }
    s2 = s2parts + ".";
  }

  // ── Phrase 3 : aménagements + comportement + encouragement ─────────────────
  const s3parts = [];

  if (hasAmen) {
    s3parts.push("Les aménagements prévus sont mis en place.");
  }

  if (comportementNeg > comportementPos) {
    s3parts.push("Un rappel sur l'attitude en classe est nécessaire.");
  } else if (comportementPos > 0) {
    s3parts.push("L'attitude en classe est positive.");
  }

  if (moy < 6) {
    s3parts.push("Un soutien ciblé est mis en place pour la prochaine période.");
  } else {
    s3parts.push("À encourager à poursuivre ses efforts.");
  }

  const s3 = s3parts.join(" ");

  // ── Assemblage ──────────────────────────────────────────────────────────────
  const parts = [s1, s2, s3].filter(Boolean);
  return parts.join(" ").replace(/  +/g, " ").trim();
}
