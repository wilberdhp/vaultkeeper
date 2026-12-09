# VaultKeeper

Gestor personal de contraseñas y secretos digitales (aplicación web de propietario único, cifrado Zero-Knowledge en el cliente).

## Estado

**Fase 0 — Análisis y arquitectura: completada.** No hay código de aplicación todavía; este directorio contiene la documentación de arquitectura aprobatoria antes de iniciar la Fase 1 (fundamentos y motor criptográfico).

## Documentación (Fase 0)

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
