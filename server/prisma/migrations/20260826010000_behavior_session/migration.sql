-- AlterTable : rattache une note de comportement a la seance ou elle a ete
-- saisie (appel). Colonne nullable => additif, aucune donnee existante touchee.
ALTER TABLE "BehaviorEntry" ADD COLUMN "sessionId" INTEGER;
