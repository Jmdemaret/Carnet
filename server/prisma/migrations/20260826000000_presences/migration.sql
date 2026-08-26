-- AlterTable : appel de présence sur une séance. Colonnes nullables => additif,
-- aucune donnée existante n'est touchée.
ALTER TABLE "Session" ADD COLUMN "presenceAt" DATETIME;
ALTER TABLE "Session" ADD COLUMN "effectif" INTEGER;
ALTER TABLE "Session" ADD COLUMN "startTime" TEXT;

-- CreateTable
CREATE TABLE "Attendance" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sessionId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "statut" TEXT NOT NULL,
    "justifie" BOOLEAN NOT NULL DEFAULT false,
    "authorId" INTEGER,
    CONSTRAINT "Attendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Attendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_sessionId_studentId_key" ON "Attendance"("sessionId", "studentId");
