"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await signIn.email({ email, password });
      if (result.error) {
        setError("Credenciales incorrectas o demasiados intentos. Espera un momento e inténtalo de nuevo.");
        return;
      }
      router.replace("/unlock");
    } catch {
      setError("No se pudo contactar con el servidor.");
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
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? "Verificando…" : "Iniciar sesión"}
      </button>
    </form>
  );
}
