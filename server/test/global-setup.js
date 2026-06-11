import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

// Prépare une base de test fraîche et ISOLÉE avant la suite.
// Garantit que les tests ne touchent jamais dev.db (les données du prof).
export default function setup() {
  const env = { ...process.env, DATABASE_URL: "file:./test.db" };
  for (const f of ["prisma/test.db", "prisma/test.db-journal"]) {
    rmSync(f, { force: true });
  }
  execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
  execSync("node prisma/seed.js", { env, stdio: "inherit" });
}
