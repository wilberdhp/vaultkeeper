"use client";

// F1-08 — Cambio de contraseña maestra (re-envuelve la misma VDK; los datos
// no se re-cifran). CRYPTOGRAPHY.md §8.
import { useState } from "react";
import { fetchVaultBundle, ApiError } from "@/lib/client/api";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { rotateMasterPassword, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";
import { validateMasterPasswordStrength } from "@/lib/validations/vault";

export function ChangeMasterPasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    if (!validateMasterPasswordStrength(next)) {
      setMessage({ kind: "err", text: "La nueva maestra no cumple la política mínima (≥12 caracteres)." });
      return;
    }
    setBusy(true);
    try {
      const bundle = await fetchVaultBundle();
      const passwordKey = bundle.keys.find((k) => k.keyType === "PASSWORD" && k.status === "ACTIVE");
      if (!passwordKey) throw new Error("sin clave activa");
      const { newWrapped } = await rotateMasterPassword({
        vaultId: bundle.vault.vaultId,
        currentMasterPassword: current,
        newMasterPassword: next,
        passwordWrapped: { keyId: passwordKey.keyId, keyType: "PASSWORD", envelope: parseEnvelope(passwordKey.wrapped) },
      });
      const response = await fetch("/api/v1/vault/rotate-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wrapped: newWrapped.envelope }),
      });
      if (!response.ok) {
        const code = await response.json().catch(() => ({ error: { code: "HTTP_ERROR" } }));
        setMessage({ kind: "err", text: `El servidor rechazó la nueva envoltura (${JSON.stringify(code)}).` });
        return;
      }
      setMessage({
        kind: "ok",
        text: "Contraseña maestra actualizada: la clave de datos no cambió y tus registros siguen intactos.",
      });
      setCurrent("");
      setNext("");
    } catch (err) {
      if (err instanceof WrongMasterPasswordError) {
        setMessage({ kind: "err", text: "La contraseña maestra actual no es correcta." });
      } else if (err instanceof ApiError && err.status === 401) {
        setMessage({ kind: "err", text: "Sesión expirada: vuelve a iniciar sesión." });
      } else {
        setMessage({ kind: "err", text: "No se pudo completar el cambio." });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <h3 className="font-semibold">Cambiar contraseña maestra</h3>
      <input
        className="vk-input"
        type="password"
        placeholder="Maestra actual"
        autoComplete="current-password"
        required
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
      />
      <input
        className="vk-input"
        type="password"
        placeholder="Nueva maestra (mín. 12 caracteres)"
        autoComplete="new-password"
        required
        value={next}
        onChange={(e) => setNext(e.target.value)}
      />
      {message !== null && (
        <p className={`text-sm ${message.kind === "ok" ? "text-[var(--vk-success)]" : "vk-danger"}`}>{message.text}</p>
      )}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? "Re-envolviendo…" : "Actualizar envoltura"}
      </button>
    </form>
  );
}
