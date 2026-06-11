-- CreateTable
CREATE TABLE "ScheduleSlot" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "klassId" INTEGER NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ScheduleSlot_klassId_fkey" FOREIGN KEY ("klassId") REFERENCES "Klass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
