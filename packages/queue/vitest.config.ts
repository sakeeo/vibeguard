import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { name: "queue", include: ["src/**/*.test.ts"], testTimeout: 90_000, hookTimeout: 60_000 },
});
