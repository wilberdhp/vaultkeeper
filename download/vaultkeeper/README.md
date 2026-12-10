# VaultKeeper

Gestor personal de contraseñas y secretos digitales (aplicación web de propietario único, cifrado Zero-Knowledge en el cliente).

## Estado

**Proyecto completado — las 7 fases del encargo están implementadas y verificadas.**

**Fase 7 — Endurecimiento y despliegue:** revisión de seguridad firmada sin pendientes (`docs/SECURITY-REVIEW.md`, destapó y corrigió un bug real de F2), suite e2e Playwright completa (auth con TOTP, unlock con gates C-09/C-10, CRUD, export, .env C-12, restauración) y cobertura de módulos críticos **94,6 % statements / 96,2 % líneas** con umbral duro ≥90 % en CI; `npm audit` con **0 vulnerabilidades** (zod 4.6.7, vitest 5.1.2, override de postcss); Dockerfile multi-stage + compose con Postgres 16 y guía HTTPS/HSTS (`docs/DEPLOYMENT.md`) con verificación automática de cabeceras; optimización de bundle (qrcode bajo demanda: /settings −28 %); CI en dos jobs (quality + e2e con Postgres real).

Verificado en desarrollo: `tsc --noEmit` limpio, ESLint sin errores, **164/164 pruebas unitarias**, `next build` completo y suite e2e preparada para CI.

Pendiente del entorno del desarrollador: ejecutar `npx prisma migrate deploy` para aplicar las migraciones 1–5 y observar el job e2e de CI (Postgres real) en la primera ejecución del workflow.

## Fases anteriores

**Fase 6 — Administración:** Configuración completa: cuenta (email y contraseña de login vía better-auth), rotación de maestra (re-envoltura de la misma VDK) y regeneración de clave de recuperación; **MFA TOTP manual RFC 6238** con secreto cifrado en reposo con clave de servidor (el plugin oficial de better-auth se descartó por guardar el secreto en claro) y login propio que exige el código cuando está activo, con bloqueo de 5 fallos/5 min auditado; autolock y portapapeles que aplican de inmediato; dispositivos autorizados (registro automático en el login, confiar/olvidar) y sesiones con revocación instantánea; Actividad con filtros y verificación de cadena que detecta manipulación; export/import de bóveda en JSON cifrado versionado con contraseña dedicada (la maestra jamás participa — C-10) y CSV con doble confirmación, ambos con plan de conflictos antes de aplicar y checksum de integridad; registro de backups con metadatos en DB; y personalización por usuario (tema claro/oscuro, idioma, notificaciones).

**Fase 5 — Environment Manager (completada):** proyectos §10.1 con cada campo cifrado (AAD «proj:»), entornos por proyecto (5 tipos + CUSTOM, duplicado independiente confirmado), variables con nombre/valor SIEMPRE cifrados (AAD «var:») con editor completo, import de `.env` 100 % local (gate C-12, sin ejecutar ni interpolar), export en cliente (plantilla o completo con confirmación), comparación de entornos sin valores en claro por defecto, historial versionado con restauración, e indicadores .env que informan antigüedad como hecho, nunca como compromiso (§10.8).

**Fase 4 — Secrets Manager y Centro de Seguridad (completada):** secretos técnicos con los campos §9 completos (proveedor, entorno, permisos, scopes — expiración y rotación como metadata del item), validados con Zod por tipo y retrocompatibles; página Secrets Manager con búsqueda, filtros y estados; módulo de alertas puro (expiración ≤30 d, rotación >90 d, reutilizadas por valor, viejos) con score de bóveda 0–100 en cliente; Centro de Seguridad con score, desglose y auditoría de configuración; enlace secreto↔proyecto con FK `projectId` y gráfico «Secretos por proyecto».

**Fase 3 — Analizador (completada):** motor zxcvbn-ts 100 % local enriquecido con el diccionario español vendido (8192 palabras) porque el paquete oficial `language-es` no existe; feedback íntegramente traducido a es/en (16 avisos + 14 sugerencias); simulador educativo de ataques con los 4 escenarios estándar; y detección de filtraciones HIBP con k-anonymity (SHA-1 local, solo viajan 5 caracteres por un proxy autenticado con `Add-Padding`, comparación local del sufijo, consentimiento explícito y auditoría `BREACH_CHECK`).

**Fase 2 — Dashboard y Mi Bóveda (completada):** layout con sidebar colapsable e i18n es/en, dashboard con indicadores reales + gráficos Recharts, CRUD completo de Mi Bóveda con los 6 tipos de registro (cifrado cliente con sobre v1 + AAD por registro), versionado con diff y restauración, papelera de 24 h con purga automática, visor seguro (revelar/copiar auditados, autolimpieza del portapapeles), filtros y búsqueda local, gestor de categorías/carpetas con regla de no-vacío, y generadores de contraseñas y passphrases ES/EN con diccionarios reales verificados (EN: EFF Large, 7776 palabras; ES: diceware español, 8192 palabras = 2^13 — fuentes y licencias en `scripts/build-dictionaries.mjs`).

## Cómo ejecutar (desarrollo)

```bash
cp .env.example .env            # completa DATABASE_URL y BETTER_AUTH_SECRET
docker compose up -d            # PostgreSQL 16
npm install
npx prisma migrate deploy       # aplica prisma/migrations
npm run dev                     # http://localhost:3000 → /setup (primer arranque)
npm test                        # puerta criptográfica (Vitest)
npm run bench:kdf               # benchmark Argon2id
```

## Documentación

| Documento | Contenido |
|---|---|
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Arquitectura propuesta, diagrama de componentes, flujo de autenticación, módulos de dominio, API, estructura de carpetas y decisiones (ADR) |
| [docs/SECURITY.md](./docs/SECURITY.md) | Modelo de amenazas (T1–T17), decisiones de seguridad (SEC-01…SEC-16), riesgos residuales, política de dependencias y checklist de producción |
| [docs/CRYPTOGRAPHY.md](./docs/CRYPTOGRAPHY.md) | Jerarquía de claves, formato de sobre v1, AAD, flujos (creación, desbloqueo, cambio de maestra, recuperación), parámetros Argon2id/AES-GCM y pruebas criptográficas obligatorias C-01…C-12 |
| [docs/DATABASE.md](./docs/DATABASE.md) | Diagrama entidad-relación, descripción de entidades, correspondencia con el modelo del encargo y borrador de `schema.prisma` |
| [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) | Plan por fases (0–7), backlog detallado con criterios de aceptación, definición de «hecho» y estrategia de pruebas |

## Pilares

1. **Password Manager** — credenciales, favoritos, etiquetas, carpetas, buscador local, historial de versiones.
2. **Security Center** — analizador (zxcvbn local), simulador educativo de ataques, HIBP opcional con k-anonymity, auditoría de la bóveda.
3. **Secrets Manager** — API keys, tokens, credenciales técnicas, claves SSH, notas seguras y gestor de variables de entorno por proyecto/entorno con import/export `.env`.

## Resumen criptográfico

- Contraseña de cuenta (login, Argon2id en servidor) **≠** contraseña maestra (Argon2id en cliente, nunca sale del navegador).
- Clave de datos (VDK, 256 bits) envuelta con AES-256-GCM por la KEK derivada de la maestra y por la clave de recuperación.
- Todo el contenido (items, variables, versiones, backups) viaja como sobre `v1` con nonce único de 96 bits y AAD que vincula registro ↔ bóveda ↔ versión.
- El servidor almacena exclusivamente ciphertext y metadatos mínimos.

## Stack

Next.js (App Router) · React · TypeScript strict · Tailwind CSS · shadcn/ui · Recharts · better-auth · Prisma · PostgreSQL 16 · Zod · hash-wasm (Argon2id) · Web Crypto API · zxcvbn-ts · Vitest · Playwright · Docker Compose (desarrollo).
