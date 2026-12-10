// C-04 (nonces únicos), C-06 (cambio de maestra), C-07 (recuperación) y
// regeneración — capa criptográfica, en Node (Web Crypto nativo).
import { describe, expect, it } from "vitest";
import { createVaultKeyMaterial, rotateMasterPassword, rotateRecoveryKey, unlockVault, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";
import { unwrapDataKey } from "@/modules/crypto/keys";
import { parseRecoveryKey, formatRecoveryKey, generateRecoveryKeyBytes } from "@/modules/crypto/recovery";

const MASTER = "correct horse battery staple 42";
const RECOVERY = "recovery-key-not-used-here-directly";

describe("creación de bóveda (§6)", () => {
  it("genera VDK 256 bits + dos envolturas con AAD correctos y la misma keyId", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    expect(material.vdkRaw.length).toBe(32);
    expect(material.passwordWrapped.keyId).toBe(material.recoveryWrapped.keyId);
    expect(material.passwordWrapped.envelope.aad.endsWith(":wrap:PASSWORD")).toBe(true);
    expect(material.recoveryWrapped.envelope.aad.endsWith(":wrap:RECOVERY")).toBe(true);
    expect(vaultId).toMatch(/^[0-9a-f-]{36}$/);
    expect(material.recoveryKeyFormatted.split("-").length).toBe(13); // 52 chars en 13 grupos de 4
  });

  it("desbloqueo por contraseña maestra devuelve la misma VDK", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    const result = await unlockVault({
      masterPassword: MASTER,
      vaultId,
      passwordWrapped: material.passwordWrapped,
      recoveryWrapped: material.recoveryWrapped,
    });
    expect(result.dataKey.extractable).toBe(false); // no extraíble (§7)
    expect(result.via).toBe("PASSWORD");
    // la VDK desenvuelta debe ser idéntica a la original
    const rewrapped = await unwrapDataKey(material.passwordWrapped, MASTER, vaultId);
    expect(rewrapped).toEqual(material.vdkRaw);
  });

  it("C-02 maestra incorrecta lanza WrongMasterPasswordError", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    await expect(
      unlockVault({
        masterPassword: "contraseña equivocada",
        vaultId,
        passwordWrapped: material.passwordWrapped,
        recoveryWrapped: material.recoveryWrapped,
      }),
    ).rejects.toThrow(WrongMasterPasswordError);
  });
});

describe("C-04 nonces únicos bajo cifrado intensivo", () => {
  it("10.000 cifrados consecutivos con la misma VDK: cero nonces repetidos", async () => {
    const { encryptToEnvelope, importDataKey, generateDataKey } = await import("@/modules/crypto/keys");
    const dataKey = await importDataKey(generateDataKey());
    const nonces = new Set<string>();
    const N = 10_000;
    for (let i = 0; i < N; i++) {
      const envelope = await encryptToEnvelope(dataKey, `registro ${i}`, "vk:v1:vault:v:item:i", "k");
      nonces.add(envelope.nonce);
    }
    expect(nonces.size).toBe(N);
  }, 60_000);
});

describe("C-06 cambio de contraseña maestra (re-envoltura, sin re-cifrado)", () => {
  it("la nueva envoltura desenvuelve la MISMA VDK; la antigua sigue válida hasta retirarse", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    const NEW = "otra contraseña más larga y distinta";
    const { newWrapped } = await rotateMasterPassword({
      vaultId,
      currentMasterPassword: MASTER,
      newMasterPassword: NEW,
      passwordWrapped: material.passwordWrapped,
    });
    const vdkFromNew = await unwrapDataKey(newWrapped, NEW, vaultId);
    expect(vdkFromNew).toEqual(material.vdkRaw);
    // la maestra incorrecta no desenvuelve la nueva envoltura
    await expect(unwrapDataKey(newWrapped, MASTER, vaultId)).rejects.toThrow();
    // y la envoltura antigua sigue funcionando (el servidor la retira aparte)
    const vdkFromOld = await unwrapDataKey(material.passwordWrapped, MASTER, vaultId);
    expect(vdkFromOld).toEqual(material.vdkRaw);
  });
});

describe("C-07 recuperación y regeneración", () => {
  it("la clave de recuperación desenvuelve la misma VDK", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    const result = await unlockVault({
      recoveryKey: material.recoveryKeyFormatted,
      vaultId,
      passwordWrapped: material.passwordWrapped,
      recoveryWrapped: material.recoveryWrapped,
    });
    expect(result.via).toBe("RECOVERY");
  });

  it("regenerar la recuperación produce una clave nueva y la anterior deja de valer", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    const { newWrapped, recoveryKeyFormatted } = await rotateRecoveryKey({
      vaultId,
      masterPassword: MASTER,
      passwordWrapped: material.passwordWrapped,
    });
    expect(recoveryKeyFormatted).not.toBe(material.recoveryKeyFormatted);
    const vdk = await unwrapDataKey(newWrapped, recoveryKeyFormatted, vaultId);
    expect(vdk).toEqual(material.vdkRaw);
    // La clave ANTIGUA no abre la envoltura NUEVA (KEK distinta → GCM falla).
    await expect(unwrapDataKey(newWrapped, material.recoveryKeyFormatted, vaultId)).rejects.toThrow();
    // La envoltura anterior sigue siendo válida a nivel criptográfico hasta que
    // el servidor la marca RETIRED y la purga (CRYPTOGRAPHY.md §8, ciclo de vida
    // de VaultKey en DATABASE.md §8): la invalidación es de ciclo de vida, no de cifrado.
    const vdkOld = await unwrapDataKey(material.recoveryWrapped, material.recoveryKeyFormatted, vaultId);
    expect(vdkOld).toEqual(material.vdkRaw);
  });
});

describe("formato de la clave de recuperación (Base32, 52 chars)", () => {
  it("round-trip bytes → formato → bytes", () => {
    const bytes = generateRecoveryKeyBytes();
    const formatted = formatRecoveryKey(bytes);
    expect(formatted.replace(/-/g, "").length).toBe(52);
    expect(parseRecoveryKey(formatted)).toEqual(bytes);
  });

  it("tolera minúsculas, espacios y guiones al parsear", () => {
    const bytes = generateRecoveryKeyBytes();
    const formatted = formatRecoveryKey(bytes).toLowerCase().replace(/-/g, " ");
    expect(parseRecoveryKey(formatted)).toEqual(bytes);
  });

  it("rechaza claves con caracteres inválidos o longitud incorrecta", () => {
    expect(() => parseRecoveryKey("XXXX1-XXXXX-XXXXX")).toThrow();
    expect(() => parseRecoveryKey("AAAA-BBBB")).toThrow(/longitud/i);
  });
});

describe("uso por recuperación con envoltura ausente", () => {
  it("falla de forma controlada sin recoveryWrapped", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    await expect(
      unlockVault({
        recoveryKey: material.recoveryKeyFormatted,
        vaultId,
        passwordWrapped: material.passwordWrapped,
        recoveryWrapped: null,
      }),
    ).rejects.toThrow(/recuperación/);
  });
});

describe("RECOVERY constante de este archivo no debe abrir bóvedas reales", () => {
  it("una clave de recuperación equivocada no desenvuelve", async () => {
    const { vaultId, material } = await createVaultKeyMaterial(MASTER);
    await expect(
      unlockVault({
        recoveryKey: RECOVERY,
        vaultId,
        passwordWrapped: material.passwordWrapped,
        recoveryWrapped: material.recoveryWrapped,
      }),
    ).rejects.toThrow(WrongMasterPasswordError);
  });
});
