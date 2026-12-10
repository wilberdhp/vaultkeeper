import { defineConfig } from "vitest/config";
import { fileURLToPath } from "url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    // La puerta criptográfica (CRYPTOGRAPHY.md §14) exige que estas pruebas pasen
    // antes de almacenar secretos reales.
  },
});
