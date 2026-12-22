import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "react/no-danger": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute Literal[value=/#[0-9a-fA-F]{3,8}\\b/]",
          message: "Use a design token from globals.css, not a raw colour.",
        },
      ],
    },
  },
  {
    // The secret key skips row security. Only these four places may use it (document 02, section 4).
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/app/api/uploads/sign/**",
      "src/app/api/worker/**",
      "src/app/api/ledger/root/**",
      "src/features/demo/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/supabase/admin"], message: "admin.ts is allowed in four places only." }] },
      ],
    },
  },
]);

export default eslintConfig;
