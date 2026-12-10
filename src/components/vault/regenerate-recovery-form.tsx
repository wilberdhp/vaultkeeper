"use client";

// F1-08 — Regeneración de la clave de recuperación (§9): exige la maestra,
// genera una clave nueva y re-envuelve la VDK por esa vía. La anterior deja
// de valer definitivamente.
import { useState } from "react";
import { fetchVaultBundle, ApiError, downloadTextFile } from "@/lib/client/api";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { rotateRecoveryKey, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";
import { recoveryKeyDownloadText } from "@/modules/crypto/recovery";

export function RegenerateRecoveryKeyForm() {
  const [masterPassword, setMasterPassword] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      const bundle = await fetchVaultBundle();
      const passwordKey = bundle.keys.find((k) => k.keyType === "PASSWORD" && k.status === "ACTIVE");
      if (!passwordKey) throw new Error("sin clave activa");
      const { newWrapped, recoveryKeyFormatted } = await rotateRecoveryKey({
        vaultId: bundle.vault.vaultId,
        masterPassword,
        passwordWrapped: { keyId: passwordKey.keyId, keyType: "PASSWORD", envelope: parseEnvelope(passwordKey.wrapped) },
      });
      const response = await fetch("/api/v1/vault/rotate-recovery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wrapped: newWrapped.envelope }),
      });
      if (!response.ok) {
        setMessage({ kind: "err", text: `El servidor rechazó la nueva envoltura (HTTP ${response.status}).` });
        return;
      }
      setNewKey(recoveryKeyFormatted);
      setMessage({ kind: "ok", text: "Clave de recuperación regenerada. La anterior ya no es válida." });
      setMasterPassword("");
    } catch (err) {
      if (err instanceof WrongMasterPasswordError) {
        setMessage({ kind: "err", text: "La contraseña maestra no es correcta." });
      } else if (err instanceof ApiError && err.status === 401) {
        setMessage({ kind: "err", text: "Sesión expirada: vuelve a iniciar sesión." });
      } else {
        setMessage({ kind: "err", text: "No se pudo regenerar la clave de recuperación." });
      }
    } finally {
      setBusy(false);
    }
  }

  if (newKey !== null) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">Nueva clave de recuperación (se muestra una sola vez)</h3>
        <code className="vk-panel rounded-lg p-4 text-sm break-all">{newKey}</code>
        <button
          type="button"
          className="vk-btn-primary"
          onClick={() =>
            void downloadTextFile(
              "vaultkeeper-recovery.txt",
              recoveryKeyDownloadText(newKey, new Date().toISOString()),
            )
          }
        >
          Descargar copia offline (.txt)
        </button>
        <button type="button" className="vk-muted text-left text-sm underline" onClick={() => setNewKey(null)}>
          He guardado la clave — cerrar
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <h3 className="font-semibold">Regenerar clave de recuperación</h3>
      <input
        className="vk-input"
        type="password"
        placeholder="Contraseña maestra actual"
        autoComplete="current-password"
        required
        value={masterPassword}
        onChange={(e) => setMasterPassword(e.target.value)}
      />
      {message !== null && (
        <p className={`text-sm ${message.kind === "ok" ? "text-[var(--vk-success)]" : "vk-danger"}`}>{message.text}</p>
      )}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? "Re-envolviendo…" : "Generar nueva clave"}
      </button>
      <p className="vk-muted text-xs">
        La clave actual queda anulada. Hazlo solo si crees que pudo quedar expuesta.
      </p>
    </form>
  );
}
