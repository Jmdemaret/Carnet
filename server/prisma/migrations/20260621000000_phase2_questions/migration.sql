-- CreateTable
CREATE TABLE "EvaluationQuestion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "evaluationId" INTEGER NOT NULL,
    "sectionId" INTEGER,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "type" TEXT NOT NULL,
    "prompt" TEXT NOT NULL DEFAULT '',
    "points" REAL NOT NULL,
    "accepted" TEXT NOT NULL DEFAULT '[]',
    "tolerance" REAL NOT NULL DEFAULT 0.85,
    "modelAnswer" TEXT,
    "keywords" TEXT NOT NULL DEFAULT '[]',
    CONSTRAINT "EvaluationQuestion_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
