import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

export default [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // SEC-15: prohibido Math.random() para secretos — usar src/modules/crypto/random.ts
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message:
            "Prohibido Math.random() (SEC-15). Usa crypto.getRandomValues vía src/modules/crypto/random.ts.",
        },
      ],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    rules: {
      "no-console": "off",
    },
  },
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "coverage/**", "prisma/migrations/**", "next-env.d.ts"],
  },
];
