-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Subject" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL,
    "abbr" TEXT NOT NULL,
    "hue" INTEGER NOT NULL,
    "pondForm" INTEGER NOT NULL,
    "pondCert" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "certOnly" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_Subject" ("abbr", "active", "hue", "id", "nom", "pondCert", "pondForm") SELECT "abbr", "active", "hue", "id", "nom", "pondCert", "pondForm" FROM "Subject";
DROP TABLE "Subject";
ALTER TABLE "new_Subject" RENAME TO "Subject";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
