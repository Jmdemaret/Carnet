-- AlterTable : contact du responsable, pour le suivi des absences non justifiees.
-- Colonnes nullables => additif, aucune donnee existante touchee.
ALTER TABLE "Student" ADD COLUMN "contactTel" TEXT;
ALTER TABLE "Student" ADD COLUMN "contactEmail" TEXT;
