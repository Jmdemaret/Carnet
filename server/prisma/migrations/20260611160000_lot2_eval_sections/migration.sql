-- CreateTable
CREATE TABLE "EvaluationSection" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "evaluationId" INTEGER NOT NULL,
    "titre" TEXT NOT NULL,
    "pointsMax" REAL NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "EvaluationSection_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GradeSection" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gradeId" INTEGER NOT NULL,
    "sectionId" INTEGER NOT NULL,
    "points" REAL,
    CONSTRAINT "GradeSection_gradeId_fkey" FOREIGN KEY ("gradeId") REFERENCES "Grade" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GradeSection_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "EvaluationSection" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Evaluation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subjectId" INTEGER NOT NULL,
    "klassId" INTEGER NOT NULL,
    "periodId" INTEGER NOT NULL,
    "titre" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "ponderation" INTEGER NOT NULL,
    "bareme" REAL NOT NULL,
    "encoded" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Evaluation_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Evaluation_klassId_fkey" FOREIGN KEY ("klassId") REFERENCES "Klass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Evaluation_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Evaluation" ("bareme", "date", "encoded", "id", "klassId", "periodId", "ponderation", "subjectId", "titre", "type") SELECT "bareme", "date", "encoded", "id", "klassId", "periodId", "ponderation", "subjectId", "titre", "type" FROM "Evaluation";
DROP TABLE "Evaluation";
ALTER TABLE "new_Evaluation" RENAME TO "Evaluation";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "GradeSection_gradeId_sectionId_key" ON "GradeSection"("gradeId", "sectionId");
