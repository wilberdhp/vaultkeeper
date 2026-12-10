// Manejo de errores central — T15/SEC-08: nunca stack traces ni contenido de
// secretos hacia el cliente; logs del servidor sin valores sensibles.
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function jsonError(status: number, code: string, message?: string): NextResponse {
  return NextResponse.json({ error: { code, message: message ?? code } }, { status });
}

export function handleRouteError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return jsonError(400, "VALIDATION_ERROR");
  }
  // Log del servidor sin volcar el objeto completo (puede contener material sensible).
  console.error("[vaultkeeper] error en ruta:", error instanceof Error ? error.message : "desconocido");
  return jsonError(500, "INTERNAL_ERROR");
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}
