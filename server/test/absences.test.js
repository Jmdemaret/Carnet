import { describe, it, expect } from "vitest";
import {
  groupByStudentDay, estEnAlerte, joursOuvrablesEcoules, absenceJournee, SEUIL_ALERTE_JOURS,
} from "../src/services/absences.js";

// Séance dont l'appel a été fait => absence CONSTATÉE en classe.
const constatee = (date, startTime) => ({ date, startTime, presenceAt: new Date() });
// Séance sans appel => absence ANNONCÉE par le secrétariat.
const annoncee = (date, startTime) => ({ date, startTime, presenceAt: null });

describe("joursOuvrablesEcoules", () => {
  it("ignore le week-end", () => {
    // vendredi 2026-09-04 -> lundi 2026-09-07 = 1 jour ouvrable
    expect(joursOuvrablesEcoules("2026-09-04", "2026-09-07")).toBe(1);
  });
  it("compte les jours de semaine", () => {
    // lundi -> mercredi = 2
    expect(joursOuvrablesEcoules("2026-09-07", "2026-09-09")).toBe(2);
  });
  it("renvoie 0 le jour même ou pour une date invalide", () => {
    expect(joursOuvrablesEcoules("2026-09-07", "2026-09-07")).toBe(0);
    expect(joursOuvrablesEcoules("07/09/2026", "2026-09-09")).toBe(0);
  });
});

describe("groupByStudentDay", () => {
  it("regroupe 7 heures d'absence en UNE journée", () => {
    const rows = ["08:30", "09:25", "10:20", "11:15", "13:10", "14:05", "15:00"].map((h, i) => ({
      id: i + 1, studentId: 7, statut: "absent", justifie: false, session: constatee("2026-09-07", h),
    }));
    const jours = groupByStudentDay(rows);
    expect(jours).toHaveLength(1);
    expect(jours[0]).toMatchObject({ studentId: 7, date: "2026-09-07", absences: 7 });
    expect(jours[0].heures).toHaveLength(7);
  });

  it("sépare les élèves et les jours", () => {
    const rows = [
      { id: 1, studentId: 1, statut: "absent", justifie: false, session: constatee("2026-09-07", "08:30") },
      { id: 2, studentId: 2, statut: "absent", justifie: false, session: constatee("2026-09-07", "08:30") },
      { id: 3, studentId: 1, statut: "absent", justifie: false, session: constatee("2026-09-08", "08:30") },
    ];
    expect(groupByStudentDay(rows)).toHaveLength(3);
  });

  it("n'est justifié que si TOUTES les absences du jour le sont", () => {
    const partiel = groupByStudentDay([
      { id: 1, studentId: 1, statut: "absent", justifie: true, session: constatee("2026-09-07", "08:30") },
      { id: 2, studentId: 1, statut: "absent", justifie: false, session: constatee("2026-09-07", "09:25") },
    ]);
    expect(partiel[0].justifie).toBe(false);

    const complet = groupByStudentDay([
      { id: 1, studentId: 1, statut: "absent", justifie: true, session: constatee("2026-09-07", "08:30") },
      { id: 2, studentId: 1, statut: "absent", justifie: true, session: constatee("2026-09-07", "09:25") },
    ]);
    expect(complet[0].justifie).toBe(true);
  });

  it("déduit l'origine de la séance, sans colonne dédiée", () => {
    expect(groupByStudentDay([{ id: 1, studentId: 1, statut: "absent", justifie: false, session: annoncee("2026-09-07", "08:30") }])[0].origine).toBe("annoncee");
    expect(groupByStudentDay([{ id: 1, studentId: 1, statut: "absent", justifie: false, session: constatee("2026-09-07", "08:30") }])[0].origine).toBe("constatee");
    const mixte = groupByStudentDay([
      { id: 1, studentId: 1, statut: "absent", justifie: false, session: annoncee("2026-09-07", "08:30") },
      { id: 2, studentId: 1, statut: "absent", justifie: false, session: constatee("2026-09-07", "09:25") },
    ]);
    expect(mixte[0].origine).toBe("mixte");
  });

  it("compte les retards à part des absences", () => {
    const j = groupByStudentDay([
      { id: 1, studentId: 1, statut: "retard", justifie: false, session: constatee("2026-09-07", "08:30") },
    ])[0];
    expect(j).toMatchObject({ absences: 0, retards: 1 });
    expect(j.justifie).toBe(false); // aucune absence => rien à justifier
  });
});

describe("estEnAlerte", () => {
  const jour = (justifie, date = "2026-09-07") => ({ date, absences: 1, justifie });

  it("se déclenche au seuil de jours ouvrables", () => {
    expect(SEUIL_ALERTE_JOURS).toBe(2);
    expect(estEnAlerte(jour(false), "2026-09-08")).toBe(false); // 1 jour
    expect(estEnAlerte(jour(false), "2026-09-09")).toBe(true);  // 2 jours
  });

  it("s'éteint dès que la journée est justifiée", () => {
    expect(estEnAlerte(jour(true), "2026-09-15")).toBe(false);
  });

  it("ne s'applique pas à une journée sans absence", () => {
    expect(estEnAlerte({ date: "2026-09-07", absences: 0, retards: 2, justifie: false }, "2026-09-15")).toBe(false);
  });
});

describe("absenceJournee", () => {
  it("vrai seulement si toutes les heures du jour sont manquées", () => {
    expect(absenceJournee({ absences: 4 }, 4)).toBe(true);
    expect(absenceJournee({ absences: 1 }, 4)).toBe(false); // le piège de la 4e heure
    expect(absenceJournee({ absences: 0 }, 4)).toBe(false);
    expect(absenceJournee({ absences: 2 }, 0)).toBe(false);
  });
});
