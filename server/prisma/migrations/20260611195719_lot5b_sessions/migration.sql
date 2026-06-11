-- CreateTable
CREATE TABLE "Session" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "klassId" INTEGER NOT NULL,
    "slotId" INTEGER,
    "date" TEXT NOT NULL,
    "titre" TEXT,
    "contenu" TEXT,
    "devoirs" TEXT,
    "devoirEcheance" TEXT,
    CONSTRAINT "Session_klassId_fkey" FOREIGN KEY ("klassId") REFERENCES "Klass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Session_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "ScheduleSlot" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Session_slotId_date_key" ON "Session"("slotId", "date");
