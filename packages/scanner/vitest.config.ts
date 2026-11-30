import { defineConfig } from "vitest/config";

export default defineConfig({ test: { name: "scanner", include: ["src/**/*.test.ts"], testTimeout: 15_000 } });
