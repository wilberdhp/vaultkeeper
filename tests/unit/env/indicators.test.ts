// F5-08 — Indicadores .env: 6 reglas puras. La antigüedad se informa como
// «antigua» — JAMÁS como compromiso (requisito §10.8 del encargo).
import { describe, expect, it } from "vitest";
import { computeEnvIndicators, ENV_STALE_DAYS } from "@/modules/env/indicators";
import type { DecryptedEnvironment, DecryptedEnvVar } from "@/stores/vault-types";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 5, 15);

function makeVar(partial: Partial<DecryptedEnvVar> & { id: string; environmentId: string; name: string; value: string }): DecryptedEnvVar {
  return {
    description: null,
    varType: "STRING",
    classification: "SECRET",
    required: false,
    status: "ACTIVE",
    rotatedAt: null,
    createdAt: new Date(NOW - 10 * DAY),
    updatedAt: new Date(NOW - 1 * DAY),
    ...partial,
  } as unknown as DecryptedEnvVar;
}

function makeEnv(id: string): DecryptedEnvironment {
  return { id, projectId: "p", envType: "LOCAL", customName: null, createdAt: new Date(NOW) };
}

describe("computeEnvIndicators (F5-08)", () => {
  it("antiguas: ≥90 días sin cambios, informadas como hecho — no compromiso", () => {
    const indicators = computeEnvIndicators(
      [makeEnv("e1")],
      [
        makeVar({ id: "1", environmentId: "e1", name: "VIEJA", value: "x", createdAt: new Date(NOW - (ENV_STALE_DAYS + 1) * DAY) }),
        makeVar({ id: "2", environmentId: "e1", name: "NUEVA", value: "x" }),
      ],
      NOW,
    );
    expect(indicators.stale.map((f) => f.name)).toEqual(["VIEJA"]);
    // El módulo no emite veredictos de compromiso, solo hallazgos con fecha.
    expect(JSON.stringify(indicators)).not.toContain("comprom");
    expect(JSON.stringify(indicators)).not.toContain("leaked");
  });

  it("sin descripción, duplicadas y expuestas", () => {
    const indicators = computeEnvIndicators(
      [makeEnv("e1")],
      [
        makeVar({ id: "1", environmentId: "e1", name: "A", value: "x", description: " " }),
        makeVar({ id: "2", environmentId: "e1", name: "A", value: "y" }),
        makeVar({ id: "3", environmentId: "e1", name: "API_TOKEN_LIVE", value: "z", classification: "PUBLIC_CONFIG" }),
        makeVar({ id: "4", environmentId: "e1", name: "PUBLIC_URL", value: "z", classification: "PUBLIC_CONFIG" }),
      ],
      NOW,
    );
    expect(indicators.noDescription.map((f) => f.name).sort()).toEqual(["A", "A", "API_TOKEN_LIVE", "PUBLIC_URL"]);
    expect(indicators.duplicated).toEqual([{ environmentId: "e1", name: "A" }]);
    expect(indicators.exposed.map((f) => f.name)).toEqual(["API_TOKEN_LIVE"]);
  });

  it("rotación: recordatorio cuando rotatedAt supera el umbral", () => {
    const indicators = computeEnvIndicators(
      [makeEnv("e1")],
      [
        makeVar({ id: "1", environmentId: "e1", name: "ROTADA_VIEJA", value: "x", rotatedAt: new Date(NOW - 120 * DAY) }),
        makeVar({ id: "2", environmentId: "e1", name: "ROTADA_RECIENTE", value: "x", rotatedAt: new Date(NOW - 10 * DAY) }),
      ],
      NOW,
    );
    expect(indicators.rotation.map((f) => f.name)).toEqual(["ROTADA_VIEJA"]);
    expect(indicators.stale.map((f) => f.name)).toEqual(["ROTADA_VIEJA"]);
  });

  it("obligatorias ausentes entre entornos del mismo proyecto (deduplicadas)", () => {
    const indicators = computeEnvIndicators(
      [makeEnv("e1"), makeEnv("e2")],
      [
        makeVar({ id: "1", environmentId: "e1", name: "REQ", value: "x", required: true }),
        makeVar({ id: "2", environmentId: "e1", name: "LOCAL_ONLY", value: "x" }),
        makeVar({ id: "3", environmentId: "e2", name: "OTHER", value: "x", required: true }),
      ],
      NOW,
    );
    expect(indicators.missing).toEqual([
      { name: "REQ", presentIn: "e1", missingIn: "e2" },
      { name: "OTHER", presentIn: "e2", missingIn: "e1" },
    ]);
  });

  it("archivadas no cuentan en ningún indicador", () => {
    const indicators = computeEnvIndicators(
      [makeEnv("e1")],
      [makeVar({ id: "1", environmentId: "e1", name: "ARCH", value: "x", status: "ARCHIVED", createdAt: new Date(NOW - 400 * DAY) })],
      NOW,
    );
    expect(indicators.stale).toHaveLength(0);
    expect(indicators.noDescription).toHaveLength(0);
  });
});
