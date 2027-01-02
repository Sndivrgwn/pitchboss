import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Static packs, logos, service worker, and Python data scripts/caches:
    "public/**",
    "scripts/.cache/**",
    "scripts/__pycache__/**",
  ]),
  {
    rules: {
      // Allow intentional modal/guard lifecycle synchronization while keeping Rules of Hooks strict
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
