// Contexto de petición para auditoría: hashes de IP y de huella de dispositivo
// — nunca IP ni UA en claro en la tabla (SEC-08, DATABASE.md §3).
import type { AuditInput } from "@/lib/audit/service";
import { sha256Hex } from "@/lib/audit/hash";

export function buildAuditRequestContext(
  headerList: Headers,
  base: Pick<AuditInput, "userId" | "action" | "targetType" | "targetId" | "result" | "meta">,
): AuditInput {
  const ip = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = headerList.get("user-agent") ?? "unknown";
  const platform = headerList.get("sec-ch-ua-platform")?.replace(/"/g, "") ?? "unknown";
  return {
    ...base,
    ipHash: ip ? sha256Hex(ip) : null,
    deviceFingerprintHash: sha256Hex(`${userAgent}|${platform}`),
  };
}
