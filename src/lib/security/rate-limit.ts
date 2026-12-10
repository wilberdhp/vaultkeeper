// Rate limiting en memoria para las rutas propias /api/v1 (SEC-06).
// better-auth cubre /api/auth/*; esto protege setup y rotaciones.
// Aplicación de propietario único: memoria por instancia es suficiente y
// honesta; si se escala horizontalmente, migrar a Redis (documentado).

interface Bucket {
  count: number;
  resetAt: number;
  /** Retardo exponencial acumulado tras fallos (bloqueo progresivo). */
  penaltyUntil: number;
  penalties: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000; // anti-crecimiento ilimitado

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, max: number, windowSeconds: number): RateLimitResult {
  const now = Date.now();
  if (buckets.size >= MAX_BUCKETS) {
    // purga simple de expirados
    for (const [k, b] of buckets) {
      if (b.resetAt < now && b.penaltyUntil < now) buckets.delete(k);
    }
  }
  const bucket = buckets.get(key);
  if (!bucket) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000, penaltyUntil: 0, penalties: 0 });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.penaltyUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.penaltyUntil - now) / 1000) };
  }
  if (bucket.resetAt <= now) {
    bucket.count = 0;
    bucket.resetAt = now + windowSeconds * 1000;
  }
  bucket.count += 1;
  if (bucket.count > max) {
    // Bloqueo progresivo: 30 s, 60 s, 120 s… (SEC-06)
    bucket.penalties += 1;
    const penalty = Math.min(30 * 2 ** (bucket.penalties - 1), 900) * 1000;
    bucket.penaltyUntil = now + penalty;
    return { allowed: false, retryAfterSeconds: Math.ceil(penalty / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function registerFailure(key: string): void {
  const bucket = buckets.get(key);
  if (!bucket) return;
  bucket.penalties += 1;
  const penalty = Math.min(30 * 2 ** (bucket.penalties - 1), 900) * 1000;
  bucket.penaltyUntil = Date.now() + penalty;
}

export function resetKey(key: string): void {
  buckets.delete(key);
}

/** Clave por IP+ruta (la IP llega tras proxies en X-Forwarded-For). */
export function clientKey(route: string, forwardedFor: string | null): string {
  return `${route}:${forwardedFor?.split(",")[0]?.trim() ?? "local"}`;
}
