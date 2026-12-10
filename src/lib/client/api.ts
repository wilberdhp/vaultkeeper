"use client";

// Utilidades cliente para hablar con /api/v1 (cookies same-origin por defecto).
import type { VaultBundle } from "@/types/vault";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, { ...init, credentials: "same-origin" });
  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    try {
      const body = (await response.json()) as { error?: { code?: string } };
      code = body.error?.code ?? code;
    } catch {
      // cuerpo sin JSON: mantener código HTTP
    }
    throw new ApiError(response.status, code);
  }
  return (await response.json()) as T;
}

export function fetchVaultBundle(): Promise<VaultBundle> {
  return request<VaultBundle>("/api/v1/vault/bundle");
}

export function reportVaultEvent(action: "VAULT_UNLOCK" | "VAULT_LOCK"): void {
  void request("/api/v1/audit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action }),
  }).catch(() => undefined); // fire & forget: nunca bloquea la UI ni filtra detalles
}

export async function downloadTextFile(filename: string, content: string): Promise<void> {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
