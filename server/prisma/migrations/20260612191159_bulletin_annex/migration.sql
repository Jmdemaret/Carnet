-- CreateTable
CREATE TABLE "BulletinAnnex" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "studentId" INTEGER NOT NULL,
    "periodId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "comportement" TEXT,
    "materiel" TEXT
);

-- CreateIndex
CREATE UNIQUE INDEX "BulletinAnnex_studentId_periodId_subjectId_key" ON "BulletinAnnex"("studentId", "periodId", "subjectId");
