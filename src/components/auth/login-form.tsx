"use client";

// F6-01 — Login con segundo factor TOTP opcional: primer intento sin código
// (si hay MFA activo el servidor responde totpRequired) y segundo intento con
// el código de 6 dígitos. Los fallos muestran mensajes sin filtrar detalles.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginRequest, ApiError } from "@/lib/client/api";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [totpRequired, setTotpRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await loginRequest(email, password, totpRequired && totpCode !== "" ? totpCode : undefined);
      if (result.totpRequired) {
        setTotpRequired(true);
        return;
      }
      router.replace("/unlock");
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_TOTP") {
        setError("Código TOTP incorrecto. Espera el siguiente y reintenta.");
      } else if (err instanceof ApiError && err.code === "LOCKED_OUT") {
        setError("Demasiados intentos fallidos: espera unos minutos.");
      } else if (err instanceof ApiError && err.code === "INVALID_CREDENTIALS") {
        setError("Credenciales incorrectas.");
      } else {
        setError("No se pudo contactar con el servidor.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Correo electrónico
        <input
          className="vk-input"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Contraseña de cuenta
        <input
          className="vk-input"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {totpRequired && (
        <label className="flex flex-col gap-1 text-sm">
          Código TOTP (6 dígitos)
          <input
            className="vk-input font-mono tracking-widest"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
          />
        </label>
      )}
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? "Verificando…" : totpRequired ? "Verificar código" : "Iniciar sesión"}
      </button>
    </form>
  );
}
