import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/.next/**", "**/*.gen.ts", "packages/cli/dashboard/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["site/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["**/*.mjs", "**/*.js"],
    ignores: ["labs/**"],
    languageOptions: { globals: globals.node },
  },
  {
    // Aplikasi lab korpus (sengaja rentan) berjalan di browser.
    files: ["labs/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
);
