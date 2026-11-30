import { defineConfig } from "vitest/config";

export default defineConfig({ test: { name: "net", include: ["src/**/*.test.ts"], testTimeout: 15_000 } });
