# F7-03 — Guía de despliegue (HTTPS/HSTS)

## 1. Requisitos

- Docker 24+ y Docker Compose v2 (o Postgres 16 gestionado + Node 20).
- Un secreto de sesión **BETTER_AUTH_SECRET ≥ 32 bytes aleatorios** (`openssl rand -base64 48`).
- Una contraseña de Postgres fuerte para `POSTGRES_PASSWORD`.
- Dominio con DNS apuntando al servidor y certificado TLS (Let's Encrypt recomendado).

## 2. Pasos

```bash
# 1) Entorno del servidor (fuera del repo, SEC-16)
export POSTGRES_PASSWORD="$(openssl rand -base64 32)"
export BETTER_AUTH_SECRET="$(openssl rand -base64 48)"

# 2) Levantar app + base de datos
docker compose up -d --build

# 3) Migraciones (una vez, y tras cada actualización)
DATABASE_URL="postgresql://vaultkeeper:$POSTGRES_PASSWORD@db:5432/vaultkeeper" \
  docker compose exec -T app npx prisma migrate deploy

# 4) Verificación post-deploy de cabeceras (SEC-05) — F7-03
node scripts/check-headers.mjs http://127.0.0.1:3000   # tras el proxy, usar la URL pública https://
```

## 3. HTTPS/HSTS con proxy frontal (Caddy)

La app escucha en `127.0.0.1:3000` del host; el proxy termina TLS y añade
`Strict-Transport-Security` (SEC-05 exige `max-age=63072000; includeSubDomains; preload`):

```caddyfile
vaultkeeper.example.com {
  reverse_proxy 127.0.0.1:3000
  header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"
}
```

Caddy emite/renueva el certificado automáticamente. La redirección 80→443 es
comportamiento por defecto de Caddy; con nginx, añadir un server block en :80
con `return 301 https://$host$request_uri`.

## 4. Verificación y operación (checklist §9 de SECURITY.md)

| Ítem | Verificación |
|------|--------------|
| HTTPS válido + HSTS + redirección 80→443 | `curl -I http://dominio` → 301; `curl -I https://dominio` → cabecera `strict-transport-security` |
| Cabeceras SEC-05 en producción | `node scripts/check-headers.mjs https://dominio` (en CI se ejecuta contra el build de producción) |
| `DATABASE_URL` y `BETTER_AUTH_SECRET` solo en el servidor | `docker compose exec app env` — nunca en el repo ni en `NEXT_PUBLIC_*` |
| Postgres con backups del proveedor | activar PITR/snapshots en el proveedor o `pg_dump` diario cifrado |
| Cadena de auditoría tras el despliegue | `/actividad` → «Verificar cadena» o `GET /api/v1/audit?verify=1` |
| `/setup` deshabilitado con propietario | segundo acceso a `/setup` → estado "ya existe propietario" (e2e en CI) |
| Copia cifrada inicial offline | `/settings` → Exportar bóveda (JSON cifrado) + clave de recuperación impresa |

## 5. Actualizaciones

```bash
git pull
docker compose up -d --build
DATABASE_URL=... docker compose exec -T app npx prisma migrate deploy
node scripts/check-headers.mjs https://dominio
```

Renovación trimestral de dependencias según la política §6 de SECURITY.md
(`npm outdated`, revisión de diffs en librerías criptográficas).
