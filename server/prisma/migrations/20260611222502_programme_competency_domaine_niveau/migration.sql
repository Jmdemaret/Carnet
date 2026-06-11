-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Competency" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subjectId" INTEGER NOT NULL,
    "theme" TEXT NOT NULL,
    "comp" TEXT NOT NULL,
    "domaine" TEXT,
    "niveau" TEXT,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Competency_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Competency" ("comp", "id", "subjectId", "theme") SELECT "comp", "id", "subjectId", "theme" FROM "Competency";
DROP TABLE "Competency";
ALTER TABLE "new_Competency" RENAME TO "Competency";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
