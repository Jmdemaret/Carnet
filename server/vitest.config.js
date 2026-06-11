import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    // Isolation : la suite tourne sur test.db (recréée à chaque run), jamais sur dev.db.
    env: { DATABASE_URL: "file:./test.db" },
    globalSetup: ["./test/global-setup.js"],
  },
});
