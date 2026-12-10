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
    coverage: {
      provider: "v8",
      include: ["src/modules/**", "src/lib/audit/**", "src/lib/security/**"],
      // F7-02: cobertura ≥ 90 % en los módulos críticos (cripto, auditoría,
      // seguridad). Puerta dura en CI: `vitest run --coverage` falla si no se
      // alcanza (criterio de aceptación F7-02).
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 80 },
      reporter: ["text", "json-summary"],
    },
  },
});
