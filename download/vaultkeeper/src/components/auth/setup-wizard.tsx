"use client";

// F1-06 — Asistente de primer arranque (§6 de CRYPTOGRAPHY.md):
// 1) datos del propietario + contraseñas; 2) generación local de VDK y
// envolturas; 3) POST /api/v1/setup; 4) clave de recuperación mostrada UNA vez.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createVaultKeyMaterial } from "@/modules/crypto/vault-flows";
import { validateMasterPasswordStrength } from "@/lib/validations/vault";
import { ApiError, downloadTextFile } from "@/lib/client/api";
import { recoveryKeyDownloadText } from "@/modules/crypto/recovery";

type Step = "form" | "recovery-shown" | "done";

export function SetupWizard() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedConfirmation, setSavedConfirmation] = useState(false);

  const [email, setEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [masterPassword, setMasterPassword] = useState("");
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string>("");

  function passwordHint(pw: string): string {
    if (pw.length === 0) return "Mínimo 12 caracteres (SECURITY.md T5).";
    const bits = Math.round(pw.length * Math.log2(Math.max(new Set(pw).size, 2)));
    return `Entropía estimada ≈ ${bits} bits · ${validateMasterPasswordStrength(pw) ? "aceptable" : "insuficiente (mín. 12 caracteres y 8 símbolos distintos)"}`;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!validateMasterPasswordStrength(masterPassword)) {
      setError("La contraseña maestra no cumple la política mínima.");
      return;
    }
    setBusy(true);
    try {
      const created = await createVaultKeyMaterial(masterPassword);
      const response = await fetch("/api/v1/setup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          vaultId: created.vaultId,
          email,
          accountPassword,
          passwordKey: { keyId: created.material.passwordWrapped.keyId, wrapped: created.material.passwordWrapped.envelope },
          recoveryKey: { keyId: created.material.recoveryWrapped.keyId, wrapped: created.material.recoveryWrapped.envelope },
        }),
      });
      if (!response.ok) {
        let code = `HTTP_${response.status}`;
        try {
          const body = (await response.json()) as { error?: { code?: string } };
          code = body.error?.code ?? code;
        } catch {
          /* sin cuerpo JSON */
        }
        if (code === "ALREADY_INITIALIZED") {
          setError("La bóveda ya está inicializada. Inicia sesión en su lugar.");
        } else {
          setError(`No se pudo inicializar la bóveda (${code}).`);
        }
        return;
      }
      setRecoveryKey(created.material.recoveryKeyFormatted);
      setCreatedAt(new Date().toISOString());
      setStep("recovery-shown");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error inesperado durante la inicialización.");
    } finally {
      setBusy(false);
    }
  }

  if (step === "recovery-shown" && recoveryKey !== null) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Clave de recuperación — se muestra UNA sola vez</h2>
        <p className="vk-muted text-sm">
          Guárdala offline. Si pierdes la contraseña maestra y esta clave, los datos cifrados no
          podrán recuperarse (no existe puerta trasera).
        </p>
        <code className="vk-panel rounded-lg p-4 text-sm break-all">{recoveryKey}</code>
        <button
          type="button"
          className="vk-btn-primary"
          onClick={() => void downloadTextFile("vaultkeeper-recovery.txt", recoveryKeyDownloadText(recoveryKey, createdAt))}
        >
          Descargar copia offline (.txt)
        </button>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={savedConfirmation}
            onChange={(e) => setSavedConfirmation(e.target.checked)}
            className="mt-1"
          />
          He guardado la clave de recuperación en un lugar seguro y offline.
        </label>
        <button
          type="button"
          className="vk-btn-primary"
          disabled={!savedConfirmation}
          onClick={() => router.replace("/unlock")}
        >
          Continuar al desbloqueo
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Correo electrónico del propietario
        <input className="vk-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Contraseña de cuenta (login; Argon2id en servidor)
        <input
          className="vk-input"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          value={accountPassword}
          onChange={(e) => setAccountPassword(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Contraseña maestra (desbloqueo; Argon2id en cliente, nunca sale del dispositivo)
        <input
          className="vk-input"
          type="password"
          autoComplete="new-password"
          required
          value={masterPassword}
          onChange={(e) => setMasterPassword(e.target.value)}
        />
        <span className="vk-muted text-xs">{passwordHint(masterPassword)}</span>
      </label>
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? "Generando y envolviendo claves…" : "Crear propietario y bóveda"}
      </button>
      <p className="vk-muted text-xs">
        Las claves se generan y envuelven aquí mismo (AES-256-GCM + Argon2id). El servidor solo
        recibe ciphertext: ni la maestra ni la clave de recuperación ni la VDK lo atraviesan.
      </p>
    </form>
  );
}
