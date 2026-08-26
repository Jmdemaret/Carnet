import { describe, it, expect } from "vitest";
import { pickCourses, attendanceToGradeStatus } from "../src/services/presence.js";

const S1 = { id: 1, startTime: "08:00", endTime: "08:50" };
const S2 = { id: 2, startTime: "09:00", endTime: "09:50" };
const S3 = { id: 3, startTime: "10:00", endTime: "10:50" };
const JOUR = [S1, S2, S3];

describe("pickCourses", () => {
  it("pendant un cours : le désigne comme courant", () => {
    expect(pickCourses(JOUR, "09:10")).toMatchObject({ prev: S1, current: S2, next: S3 });
  });

  it("entre deux cours : aucun courant, le précédent est celui qui vient de finir", () => {
    const r = pickCourses(JOUR, "08:55");
    expect(r.current).toBeNull();
    expect(r.prev).toBe(S1);
    expect(r.next).toBe(S2);
  });

  it("avant la première heure : seulement un suivant", () => {
    expect(pickCourses(JOUR, "07:00")).toMatchObject({ prev: null, current: null, next: S1 });
  });

  it("après la dernière heure : seulement un précédent", () => {
    expect(pickCourses(JOUR, "18:00")).toMatchObject({ prev: S3, current: null, next: null });
  });

  it("un créneau sans endTime reste ouvert jusqu'à la fin de journée", () => {
    const ouvert = [{ id: 9, startTime: "14:00", endTime: null }];
    expect(pickCourses(ouvert, "16:30").current).toBe(ouvert[0]);
  });

  it("trie les créneaux reçus dans le désordre", () => {
    expect(pickCourses([S3, S1, S2], "09:10")).toMatchObject({ prev: S1, current: S2, next: S3 });
  });

  it("journée vide ou heure invalide : tout à null", () => {
    expect(pickCourses([], "09:10")).toMatchObject({ prev: null, current: null, next: null });
    expect(pickCourses(JOUR, "9h10")).toMatchObject({ current: null });
  });
});

describe("attendanceToGradeStatus", () => {
  it("absent justifié → abs_just (neutre dans la moyenne)", () => {
    expect(attendanceToGradeStatus({ statut: "absent", justifie: true })).toBe("abs_just");
  });
  it("absent non justifié → abs_nonjust", () => {
    expect(attendanceToGradeStatus({ statut: "absent", justifie: false })).toBe("abs_nonjust");
  });
  it("retard et présent ne pénalisent jamais", () => {
    expect(attendanceToGradeStatus({ statut: "retard" })).toBe("note");
    expect(attendanceToGradeStatus({ statut: "present" })).toBe("note");
    expect(attendanceToGradeStatus(null)).toBe("note");
  });
});
