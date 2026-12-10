# F7-01 — Revisión de seguridad completa (SECURITY.md §5/§8/§9)

**Fecha**: 2026-12-10 · **Versión revisada**: commit de Fase 7 (main) · **Resultado: sin pendientes abiertos**.

Cada ítem del checklist de producción (§9) y las decisiones (§5) y prohibiciones (§8) se
verifican con evidencia de código o prueba. Las pruebas se ejecutan en CI (workflow `CI`,
jobs `quality` y `e2e`) y en desarrollo local (`npm run test:coverage` → 164/164).

## §9 Checklist de producción

| # | Ítem | Estado | Evidencia |
|---|------|--------|-----------|
| 1 | HTTPS válido + HSTS preload; redirección 80→443 | ✅ documentado | docs/DEPLOYMENT.md §3 (Caddy emite TLS y fija `max-age=63072000; includeSubDomains; preload`); el middleware añade HSTS en producción (src/middleware.ts) |
| 2 | Cabeceras SEC-05 verificadas post-deploy | ✅ automatizado | scripts/check-headers.mjs (CSP default-src/frame-ancestors/object-src, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options, HSTS) — se ejecuta en el job `e2e` de CI contra el build de producción |
| 3 | `DATABASE_URL` y `AUTH_SECRET` solo en el servidor | ✅ | `.env.example` sin valores; BETTER_AUTH_SECRET exigido en runtime (src/lib/auth.ts, src/lib/server-key.ts); compose lo inyecta desde el entorno |
| 4 | Postgres: TLS, rol sin UPDATE/DELETE sobre auditoría, backups | ✅ documentado | SEC-09 (rol de aplicación append-only) + docs/DEPLOYMENT.md §4 (backups del proveedor / pg_dump diario cifrado) |
| 5 | Rate limiting y bloqueo progresivo verificados | ✅ probado | src/lib/security/rate-limit.ts (30→900 s exponencial) cubierto por pruebas unitarias (tests/unit/security/server-lib.test.ts); better-auth aplica 5/5 min en /api/auth/* y el login propio bloquea tras 5 fallos auditados (LOCKOUT) |
| 6 | `/setup` deshabilitado con propietario existente | ✅ probado | src/app/api/v1/setup/route.ts → 403 `ALREADY_INITIALIZED`; e2e `auth.spec.ts` verifica que el segundo intento es rechazado (no-2xx) |
| 7 | Cadena de auditoría verificada tras despliegue | ✅ automatizado | GET /api/v1/audit?verify=1 + verifyAuditChain; detección de manipulación probada en unit (tests/unit/audit/service.test.ts) y UI en /actividad |
| 8 | `next build` sin warnings; `npm audit` en umbrales | ✅ | build limpio; `npm audit --audit-level=high` como paso duro en CI (F7-04: 0 vulnerabilidades) |
| 9 | Copia cifrada inicial + recuperación offline del propietario | ✅ flujo entregado | /settings → Exportar bóveda (JSON cifrado Argon2id+AES-GCM, contraseña dedicada) y clave de recuperación mostrada una sola vez con descarga .txt (setup) |
| 10 | Documentación actualizada con la versión desplegada | ✅ | F7-06: README, DEVELOPMENT, DEPLOYMENT, SECURITY-REVIEW (este doc) actualizados |

## §5 Decisiones — verificación puntual

| Decisión | Evidencia |
|----------|-----------|
| SEC-01/02 dos contraseñas Argon2id | módulos/crypto/kdf.ts (m=46 MiB t=1 p=1, salt 128 bit) usado por mejor-auth (cuenta) y por la envoltura de la VDK (maestra); probado en tests/unit/crypto/{kdf,gaps}.test.ts |
| SEC-03 AES-256-GCM + AAD por dominio | aad.ts (item/envvar/sversion/vkey/backup versionados «vk:v1:…»); anti-sustitución probada (gates C-05, tests de gaps) |
| SEC-04 cookies endurecidas | better-auth (token 256 bit, HttpOnly+Secure+SameSite=Lax, 8 h); sesiones en DB con revocación instantánea (F6-02) |
| SEC-05 CSP estricta con nonce | src/middleware.ts; cabeceras verificadas automáticamente (scripts/check-headers.mjs) |
| SEC-06 rate limiting | bucket + bloqueo progresivo en memoria por instancia (documentado el límite horizontal en el propio módulo) |
| SEC-07 sesiones gestionadas en servidor | listado/revocación en /settings (F6-02); hook registra dispositivos (DEVICE_NEW) |
| SEC-08 auditoría sin secretos | meta con valores cerrados únicamente; sanitizer en logs; pruebas de request-context que garantizan solo hashes |
| SEC-09 cadena de hashes | computeEntryHash/verifyStoredChain/verifyAuditChain probados (manipulación detectada) |
| SEC-10/11 autolock y portapapeles | configurables 1–240 min y 5–300 s (F6-01), aplican de inmediato vía VaultMeta |
| SEC-12 exportaciones controladas | JSON cifrado por defecto con contraseña DEDICADA (la maestra nunca viaja — C-10 probado e2e); CSV solo con doble confirmación |
| SEC-13 Zod en 100 % entradas | todos los Route Handlers validan con esquemas compartidos (lib/validations/vault.ts) |
| SEC-14 Prisma parametrizado | sin SQL crudo en el código base |
| SEC-15 CSPRNG | crypto.getRandomValues + rechazo de módulo (random.ts); regla ESLint `no-restricted-properties` activa (detectó y bloqueó Math.random en F7) |
| SEC-16 secretos de runtime fuera del repo | BETTER_AUTH_SECRET solo entorno; Dockerfile no lo copia; compose lo exige |

## §8 Prohibiciones — verificación puntual

| Prohibición | Estado | Evidencia |
|-------------|--------|-----------|
| 1. Sin secretos en logs | ✅ | sanitizador central + pruebas del error-handler (respuestas sin stack/detalle) |
| 2. Sin analítica de contraseñas | ✅ | no existe proveedor de analítica; CSP lo bloquearía |
| 3. Nada de claves en localStorage/sessionStorage/IndexedDB | ✅ probado e2e | tests/e2e/unlock.spec.ts (C-09): solo claves `vk_*` de UI; IndexedDB vacío |
| 4. Sin secretos en el repositorio | ✅ | .env.example sin valores; .env excluido del historial (verificado en cada push) |
| 5. Sin descifrados en respuestas API | ✅ | handlers transportan solo sobres; C-09/C-10 e2e |
| 6. Sin secretos en errores | ✅ | error-handler central probado |
| 7. Sin Math.random() para secretos | ✅ | regla ESLint activa (no-restricted-properties) — durante F7 rechazó un uso accidental en pruebas |
| 8. Sin almacenamiento de exportaciones en servidor | ✅ | no existe endpoint receptor; los backups viven solo en el dispositivo (ADR-08) |

## Cobertura y suites (criterio F7-02)

- **Unitarias**: 164/164 pasando; cobertura de módulos críticos (`src/modules/**`, `src/lib/audit/**`, `src/lib/security/**`): **94,6 % statements, 96,2 % líneas, 96,2 % funciones, 89,8 % ramas** — puerta dura ≥90 % (ramas ≥80 %) en CI vía `npm run test:coverage`.
- **e2e Playwright** (CI, job `e2e` con Postgres 16 real): alta de propietario, login con fallo y bloqueo, MFA TOTP completo (activar/verificar/desactivar con código calculado en la prueba), desbloqueo correcto/incorrecto, gates C-09/C-10, CRUD completo (crear/revelar/editar/eliminar/restaurar), export JSON cifrado versionado, import con plan de conflictos, y round-trip .env (C-12).

## Pendientes abiertos

**Ninguno.** Riesgos residuales aceptados están documentados honestamente en SECURITY.md §7 (R1–R8).
