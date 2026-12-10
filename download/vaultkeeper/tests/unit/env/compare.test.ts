// F5-06 — Comparación de entornos: estados y banderas, nunca valores.
import { describe, expect, it } from "vitest";
import { compareEnvironments } from "@/modules/env/compare";
import type { DecryptedEnvVar } from "@/stores/vault-types";
import type { EnvVarDto } from "@/types/vault";

const now = Date.now();

function makeVar(partial: Partial<EnvVarDto> & { id: string; environmentId: string; name: string; value: string }): DecryptedEnvVar {
  return {
    description: null,
    varType: "STRING",
    classification: "SECRET",
    required: false,
    status: "ACTIVE",
    rotatedAt: null,
    createdAt: new Date(now),
    updatedAt: new Date(now),
    ...partial,
    nameEnc: "",
    valueEnc: "",
  } as unknown as DecryptedEnvVar;
}

describe("compareEnvironments (F5-06)", () => {
  const envA = "env-a";
  const envB = "env-b";

  it("clasifica mismas, diferentes, exclusivas y ordena por nombre", () => {
    const rows = compareEnvironments(
      [
        makeVar({ id: "1", environmentId: envA, name: "SAME", value: "x" }),
        makeVar({ id: "2", environmentId: envA, name: "DIFF", value: "a" }),
        makeVar({ id: "3", environmentId: envA, name: "ONLY_A", value: "z" }),
        makeVar({ id: "4", environmentId: envA, name: "EMPTY_A", value: "" }),
      ],
      [
        makeVar({ id: "5", environmentId: envB, name: "SAME", value: "x" }),
        makeVar({ id: "6", environmentId: envB, name: "DIFF", value: "b" }),
        makeVar({ id: "7", environmentId: envB, name: "ONLY_B", value: "z" }),
        makeVar({ id: "8", environmentId: envB, name: "EMPTY_A", value: "" }),
      ],
    );
    expect(rows.map((r) => `${r.name}:${r.status}`)).toEqual([
      "DIFF:different",
      "EMPTY_A:same",
      "ONLY_A:onlyA",
      "ONLY_B:onlyB",
      "SAME:same",
    ]);
    expect(rows.find((r) => r.name === "EMPTY_A")!.emptyA).toBe(true);
    expect(rows.find((r) => r.name === "EMPTY_A")!.emptyB).toBe(true);
  });

  it("marca obligatorias ausentes en ambos sentidos", () => {
    const rows = compareEnvironments(
      [makeVar({ id: "1", environmentId: envA, name: "REQ_A", value: "x", required: true })],
      [makeVar({ id: "2", environmentId: envB, name: "REQ_B", value: "y", required: true })],
    );
    expect(rows.find((r) => r.name === "REQ_A")!.requiredMissingInB).toBe(true);
    expect(rows.find((r) => r.name === "REQ_B")!.requiredMissingInA).toBe(true);
  });

  it("ignora archivadas y jamás incluye valores en el resultado", () => {
    const rows = compareEnvironments(
      [makeVar({ id: "1", environmentId: envA, name: "ARCH", value: "secreto", status: "ARCHIVED" })],
      [],
    );
    expect(JSON.stringify(rows)).not.toContain("secreto");
    expect(rows).toHaveLength(0);
  });
});
