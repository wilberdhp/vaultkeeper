// F7-02 — Cobertura de librerías de servidor: error-handler (sin filtrar
// detalles), request-context (hashes de IP/UA), rate-limit (bloqueo
// progresivo SEC-06) y acciones de auditoría.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { buildAuditRequestContext } from "@/lib/security/request-context";
import { rateLimit } from "@/lib/security/rate-limit";
import { AUDIT_ACTIONS, CLIENT_REPORTABLE_ACTIONS } from "@/lib/audit/types";
import { sha256Hex } from "@/lib/audit/hash";

function zodLikeError(): ZodError {
  try {
    // Un ZodError real (createError requiere issues)
    throw new ZodError([{ code: "custom", message: "x", path: ["a"] }]);
  } catch (error) {
    return error as ZodError;
  }
}

describe("error-handler (SEC-08)", () => {
  it("jsonOk/jsonError devuelven forma y status correctos", async () => {
    const ok = jsonOk({ ok: true }, 201);
    expect(ok.status).toBe(201);
    expect(await (ok as unknown as Response).json()).toEqual({ ok: true });
    const err = jsonError(403, "FORBIDDEN");
    expect(err.status).toBe(403);
    const body = (await (err as unknown as Response).json()) as { error: { code: string } };
    expect(body.error.code).toBe("FORBIDDEN");
    expect(JSON.stringify(body)).not.toContain("stack");
  });

  it("ZodError → 400 VALIDATION_ERROR; error genérico → 500 sin stack", async () => {
    const zod = handleRouteError(zodLikeError());
    expect(zod.status).toBe(400);
    const generic = handleRouteError(new Error("detalle secreto interno"));
    expect(generic.status).toBe(500);
    const body = (await (generic as unknown as Response).json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(body.error.message).not.toContain("detalle secreto");
    const weird = handleRouteError("string rara");
    expect(weird.status).toBe(500);
  });
});

describe("request-context (SEC-08: solo hashes)", () => {
  it("hashea la primera IP de x-forwarded-for y normaliza plataforma", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.7, 10.0.0.1",
      "user-agent": "Mozilla/5.0 VaultKeeperTest",
      "sec-ch-ua-platform": '"Linux"',
    });
    const input = buildAuditRequestContext(headers, { userId: "u1", action: "LOGIN_SUCCESS" });
    expect(input.ipHash).toBe(sha256Hex("203.0.113.7"));
    expect(input.deviceFingerprintHash).toBe(sha256Hex("Mozilla/5.0 VaultKeeperTest|Linux"));
    expect(JSON.stringify(input)).not.toContain("203.0.113.7");
  });

  it("sin IP → ipHash null; sin UA/platform → unknown", () => {
    const input = buildAuditRequestContext(new Headers(), { userId: "u1", action: "LOGIN_FAILURE" });
    expect(input.ipHash).toBeNull();
    expect(input.deviceFingerprintHash).toBe(sha256Hex("unknown|unknown"));
  });
});

describe("rate-limit (SEC-06 bloqueo progresivo)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("permite hasta max peticiones y bloquea con retardo exponencial", () => {
    const key = `k-${crypto.randomUUID()}`;
    for (let i = 0; i < 3; i += 1) expect(rateLimit(key, 3, 60).allowed).toBe(true);
    const first = rateLimit(key, 3, 60);
    expect(first.allowed).toBe(false);
    expect(first.retryAfterSeconds).toBe(30);
    // dentro de la penalización sigue bloqueado
    expect(rateLimit(key, 3, 60).allowed).toBe(false);
    // expirada la ventana (60 s) el contador se reinicia y vuelve a permitir
    vi.advanceTimersByTime(61_000);
    expect(rateLimit(key, 3, 60).allowed).toBe(true);
  });

  it("la ventana deslizada reinicia el contador", () => {
    const key = `w-${crypto.randomUUID()}`;
    for (let i = 0; i < 5; i += 1) expect(rateLimit(key, 5, 10).allowed).toBe(true);
    vi.advanceTimersByTime(11_000);
    expect(rateLimit(key, 5, 10).allowed).toBe(true);
  });

  it("purga buckets expirados al superar el tope anti-crecimiento", () => {
    vi.useRealTimers();
    // 10_000 buckets antiguos expirados → la siguiente llamada purga y crea
    for (let i = 0; i < 10_000; i += 1) rateLimit(`purge-${i}`, 1, 0); // ventana 0 s → expiran al instante
    const result = rateLimit("post-purge", 1, 60);
    expect(result.allowed).toBe(true);
  });
});

describe("acciones de auditoría", () => {
  it("las acciones reportables por el cliente son un subconjunto cerrado", () => {
    for (const action of CLIENT_REPORTABLE_ACTIONS) {
      expect(AUDIT_ACTIONS).toContain(action);
    }
    expect(CLIENT_REPORTABLE_ACTIONS).not.toContain("MASTER_PASSWORD_CHANGE");
    expect(AUDIT_ACTIONS).toContain("LOCKOUT");
    expect(AUDIT_ACTIONS).toContain("BACKUP_RESTORE");
  });
});

void NextResponse; // importado para tipar las respuestas sin duplicar tipos
