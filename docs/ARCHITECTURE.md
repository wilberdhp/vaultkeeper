# VaultKeeper — Documento de Arquitectura

| | |
|---|---|
| **Proyecto** | VaultKeeper — Gestor personal de contraseñas y secretos digitales |
| **Documento** | `docs/ARCHITECTURE.md` |
| **Fase** | 0 — Análisis y arquitectura |
| **Estado** | Propuesta para aprobación |
| **Fecha** | 2026-12-09 |
| **Documentos relacionados** | [SECURITY.md](./SECURITY.md) · [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) · [DATABASE.md](./DATABASE.md) · [DEVELOPMENT.md](./DEVELOPMENT.md) |

---

## 1. Visión general

VaultKeeper es una aplicación **web privada de propietario único** que funciona como centro de administración de credenciales y secretos digitales. No hay registro público, ni multitenancy, ni funcionalidades sociales: un único usuario (el propietario) autentica contra el backend y administra la totalidad de la bóveda.

La aplicación se organiza en tres pilares funcionales:

1. **Password Manager** (`Mi Bóveda`): almacenamiento y organización de credenciales de cuentas, con historial de versiones, favoritos, etiquetas, carpetas y búsqueda local.
2. **Security Center** (`Analizador` + `Centro de Seguridad`): análisis de fortaleza de contraseñas, simulador educativo de ataques, comprobación opcional de filtraciones (HIBP con k-anonymity), auditoría completa de la bóveda e indicadores de seguridad calculados a partir de datos reales.
3. **Secrets Manager** (`Secrets Manager` + `Variables de entorno`): API Keys, tokens, credenciales técnicas, claves SSH, notas seguras y un gestor de variables de entorno por proyecto y entorno (`.env`) con importación, exportación, comparación de entornos e historial versionado.

**Principio rector**: arquitectura **Zero-Knowledge con cifrado en el cliente**. El servidor autentica al propietario y almacena ciphertext opaco; nunca conoce la contraseña maestra, las claves criptográficas ni ningún contenido en claro de la bóveda.

## 2. Principios arquitectónicos

| # | Principio | Consecuencia práctica |
|---|-----------|----------------------|
| A1 | **Zero-Knowledge** | El backend solo persiste ciphertext + metadatos criptográficos (sal, nonce, versión). El descifrado ocurre exclusivamente en memoria del navegador. |
| A2 | **Separación autenticación / desbloqueo** | La contraseña de cuenta (login) y la contraseña maestra (bóveda) son conceptos independientes. La contraseña maestra nunca cruza la red. |
| A3 | **Lógica de dominio centralizada** | Todos los servicios (`src/modules/*/services`) son consumidos tanto por Route Handlers como por Server Actions. Cero duplicación de reglas de negocio. |
| A4 | **Monolito modular** | Un único despliegue Next.js con módulos de dominio desacoplados por carpetas. Sin microservicios: la complejidad operativa no está justificada para una app de un usuario. |
| A5 | **Autorización en el servidor** | Cada Route Handler / Server Action valida sesión y propiedad del recurso. El frontend nunca es la barrera de seguridad. |
| A6 | **Criptografía solo con librerías mantenidas** | Web Crypto API (AES-256-GCM) + hash-wasm (Argon2id). Prohibido implementar primitivas propias. |
| A7 | **Datos honestos en la UI** | Todos los indicadores del Dashboard y Centro de Seguridad se calculan a partir de registros reales. Ningún botón decorativo ni dato simulado. |
| A8 | **Extensibilidad sin complejidad prematura** | Los puntos de extensión (integraciones CI/CD, passkeys) se definen como interfaces, pero no se implementan en v1. |

## 3. Alcance de la versión 1

**Incluido**: gestor de contraseñas, generador (aleatorio + passphrase), analizador con zxcvbn, simulador de ataques matemático, HIBP opcional, Secrets Manager completo (API keys, tokens, credenciales técnicas, SSH, notas), gestor de variables de entorno con proyectos/entornos, import/export `.env`, comparación de entornos, versiones y rotaciones, centro de seguridad, actividad/auditoría, configuración (MFA TOTP, bloqueo automático, sesiones, dispositivos, backups cifrados, export/import bóveda, tema claro/oscuro, ES/EN).

**Excluido en v1** (definido, no implementado): multitenancy, registro público, planes de suscripción, publicación automática de secretos en servicios externos (GitHub Actions, Vercel, Railway, Docker), passkeys/WebAuthn (se diseña el hook de autenticación para incorporarlos sin refactor; se evalúa el plugin de la librería de autenticación elegida antes de comprometer fecha).

## 4. Stack tecnológico y justificación

### 4.1 Frontend

| Capa | Tecnología | Justificación |
|------|------------|---------------|
| Framework | **Next.js (App Router) + React + TypeScript `strict`** | Requisito del encargo; App Router permite co-ubicar Server Components, Route Handlers y Server Actions en un solo despliegue. |
| Estilos | **Tailwind CSS** | Utilidades consistentes con el sistema de diseño (paleta oscura `#0B1120` / paneles `#172033`, ver §11). |
| Componentes UI | **shadcn/ui + Lucide Icons** | Componentes accesibles y copiables en el repo (no dependencia de runtime), coherentes con Tailwind. |
| Tipografía | **Geist** (vía `next/font`) | Tipografía principal indicada; se autohospeda evitando peticiones externas (compatible con CSP estricta). |
| Gráficos | **Recharts** | Gráficos del Dashboard (distribución de credenciales, fortaleza, actividad, proyectos). |
| Formularios | **React Hook Form + Zod** | Validación compartida cliente/servidor mediante los mismos esquemas de `src/lib/validations`. |
| Estado servidor | **TanStack Query** | Cache de datos cifrados del bundle de bóveda, invalidación tras mutaciones, estados de carga/error tipificados. |
| Estado cliente | **Zustand (store en memoria)** | La bóveda descifrada (items, proyectos, variables) vive en memoria mientras está desbloqueada. **Nunca se persiste** en localStorage/sessionStorage/IndexedDB. |

### 4.2 Backend

| Capa | Tecnología | Justificación |
|------|------------|---------------|
| API | **Route Handlers REST `/api/v1/*`** | Operaciones de lectura/escritura de ciphertext; fácil de auditar, versionable. |
| Mutaciones de formularios | **Server Actions** | Usadas solo para flujos de formulario (crear/editar item); llaman a los mismos servicios de dominio (A3). |
| Validación | **Zod** | Esquemas únicos en `src/lib/validations`, reutilizados en cliente y servidor. |
| ORM | **Prisma** | Modelo relacional tipado, migraciones reproducibles (`prisma migrate`), ver DATABASE.md. |
| Base de datos | **PostgreSQL 16** | Requisito del encargo; transaccional, maduro, adecuado para integridad referencial del modelo versionado. |
| Autenticación | **better-auth** | Librería mantenida y adecuada para producción, TypeScript-first, con **sesiones en base de datos**, **rate limiting integrado**, y plugins oficiales de **TOTP (2FA)** y **passkey (WebAuthn)** — exactamente los requisitos de las secciones 13 y 14 del encargo. La contraseña de cuenta se hasheará con Argon2id mediante su configuración de hashing personalizable (verificación explícita incluida en el backlog F1-04; plan B documentado: Auth.js + `node-argon2`). |

**Por qué no otras alternativas**: Auth.js v5 sigue en beta prolongada y su soporte de passkeys es experimental; una sesión propia hecha a mano (~100 líneas) es auditable pero el encargo exige una librería mantenida y duplicaría superficie de errores conocidos (rotación, revocación, rate limit). La decisión se registra como ADR-04.

### 4.3 Criptografía y utilidades

| Necesidad | Herramienta | Nota |
|-----------|-------------|------|
| Cifrado autenticado | **Web Crypto API** (`AES-GCM`, `crypto.subtle`) | Nativa del navegador, no se descarga código criptográfico. |
| Derivación de claves | **hash-wasm** (`argon2id`) | Implementación WASM mantenida de Argon2id; se ejecuta en Web Worker para no bloquear la UI. |
| Evaluación de contraseñas | **@zxcvbn-ts/core + locale es/en** | Evaluación 100 % local, sin transmisión al servidor. |
| TOTP del propietario (login) | plugin TOTP de better-auth | Verificación en servidor del segundo factor. |
| TOTP de credenciales almacenadas | **otpauth** (cliente) | Códigos calculados localmente a partir del secreto cifrado. |
| CSPRNG | `crypto.getRandomValues` + **muestreo por rechazo** | Prohibido `Math.random()`; evita sesgo de módulo en el generador (ver CRYPTOGRAPHY.md §11). |
| Pruebas | **Vitest** (unit/integración) + **Playwright** (e2e) | Requisito del encargo. |
| Calidad | ESLint + Prettier + `typescript-eslint` strict | Requisito del encargo. |
| Postgres local | **Docker Compose** | Solo desarrollo; producción se despliega con Postgres gestionado (HTTPS obligatorio, ver SECURITY.md §9). |

## 5. Arquitectura de alto nivel

```mermaid
flowchart TB
    subgraph CLIENTE["Navegador — zona de confianza cuando la bóveda está desbloqueada"]
        UI["UI React / Next.js<br>(shadcn, Recharts)"]
        STORE["Store en memoria (Zustand)<br>items descifrados — nunca persistido"]
        CRYPTO["Motor criptográfico<br>Web Crypto + Argon2id"]
        WORKER["Web Worker<br>Argon2id + cifrado por lotes"]
        TOOLS["Generador y Analizador<br>CSPRNG + zxcvbn (local)"]
    end

    subgraph SERVIDOR["Servidor Next.js — no confía en el contenido"]
        AUTH["Autenticación (better-auth)<br>sesiones DB + TOTP + rate limit"]
        RH["Route Handlers /api/v1"]
        SA["Server Actions"]
        SVC["Servicios de dominio<br>vault · secrets · env · audit · backup"]
        PRISMA["Prisma ORM"]
    end

    DB[("PostgreSQL<br>solo ciphertext + metadatos mínimos")]
    HIBP["API Pwned Passwords<br>(k-anonymity)"]

    UI --> STORE
    UI --> CRYPTO
    CRYPTO --> WORKER
    UI --> TOOLS
    UI -->|sesión autenticada| RH
    UI -->|mutaciones de formularios| SA
    RH --> SVC
    SA --> SVC
    AUTH --> PRISMA
    SVC --> PRISMA
    PRISMA --> DB
    CRYPTO -.->|"solo prefijo SHA-1 (5 hex)"| HIBP

    style CLIENTE fill:#EFF6FF,stroke:#3B82F6,stroke-width:1.5px,color:#1E293B
    style SERVIDOR fill:#FFF7ED,stroke:#F59E0B,stroke-width:1.5px,color:#1E293B
    style DB fill:#F0FDF4,stroke:#10B981,stroke-width:1.5px,color:#1E293B
    style HIBP fill:#F8FAFC,stroke:#94A3B8,stroke-width:1.5px,color:#1E293B
```

### 5.1 Reparto de responsabilidades

- **Navegador (confiable solo mientras está desbloqueado y sin XSS)**: derivación de claves, cifrado/descifrado, búsqueda sobre datos descifrados, cálculo de todos los indicadores del Dashboard/Centro de Seguridad, generación de contraseñas, evaluación zxcvbn, construcción de `.env` para import/export, códigos TOTP de credenciales.
- **Servidor (semi-confiable)**: verificación de identidad y MFA, gestión de sesiones y dispositivos, rate limiting, persistencia de ciphertext, registro de auditoría, control de acceso por recurso. **No puede** leer ni alterar el contenido de la bóveda sin romper las etiquetas de autenticación GCM.
- **PostgreSQL**: almacena ciphertext, claves envueltas y metadatos mínimos (ver DATABASE.md §12 para el detalle campo a campo de qué es plaintext y qué cifrado).

### 5.2 Límites de confianza

1. **Navegador ↔ Servidor**: TLS 1.2+ (HSTS en producción) y cookies de sesión `HttpOnly; Secure; SameSite=Lax`.
2. **Servidor ↔ Base de datos**: red privada + credenciales en variables de entorno del servidor (nunca `NEXT_PUBLIC_*`); cifrado en reposo a nivel de volumen del proveedor.
3. **Navegador ↔ HIBP**: única comunicación externa del motor criptográfico; voluntaria, con consentimiento explícito en UI, y limitada al prefijo de 5 caracteres hexadecimales del SHA-1 (k-anonymity). Nunca se envían contraseñas, hashes completos ni identificadores.
4. **Dentro del navegador**: la bóveda desbloqueada expone secretos en memoria; una vulnerabilidad XSS en ese estado puede comprometerlos (riesgo residual documentado en SECURITY.md §7).

## 6. Flujo de autenticación (cuenta)

La autenticación de cuenta verifica identidad y crea la sesión. Es **independiente** del desbloqueo criptográfico (A2).

```mermaid
sequenceDiagram
    actor U as Propietario
    participant B as Navegador
    participant S as Servidor (better-auth)
    participant DB as PostgreSQL

    U->>B: email + contraseña de cuenta
    B->>S: POST /api/auth/sign-in (credentials)
    S->>DB: leer usuario + hash Argon2id
    DB-->>S: registro de usuario
    S->>S: verificar hash + rate limit + bloqueo progresivo
    alt 2FA TOTP habilitado
        U->>B: código TOTP
        B->>S: segundo factor
        S->>S: verificar TOTP (ventana ±1)
    end
    S->>DB: crear Session (token 256 bits, hash SHA-256 en DB)
    S-->>B: cookie HttpOnly Secure SameSite=Lax
    B-->>U: redirigir a /unlock
    Note over B,DB: La sesión NO desbloquea la bóveda:<br>el ciphertext sigue opaco hasta /unlock
```

Reglas de sesión (detalle en SECURITY.md §5, SEC-08):

- Token de sesión aleatorio de 256 bits; en DB solo se guarda su hash SHA-256.
- Expiración configurable (defecto 8 h) con revocación manual por dispositivo desde Configuración.
- Cada sesión queda vinculada a un `Device` (fingerprint de UA + plataforma, no identificadores globales intrusivos) para el módulo de dispositivos autorizados.
- Bloqueo progresivo tras fallos repetidos (retardo exponencial + ventana temporal) y rate limiting por IP/ruta.

## 7. Flujo de desbloqueo (bóveda)

El desbloqueo es un proceso **criptográfico del lado del cliente** que no emite ninguna credencial al servidor: se descarga el bundle cifrado, se deriva la clave desde la contraseña maestra y se desenvuelve la clave de datos. El diagrama completo (con envoltura por contraseña, envoltura por clave de recuperación y cambio de contraseña maestra) está en [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) §6–§9. En resumen:

1. `GET /api/v1/vault/bundle` devuelve: parámetros KDF + salt, claves de datos envueltas (por contraseña y por recuperación) y todos los ciphertexts de items/variables/versiones.
2. El cliente ejecuta Argon2id(m=46 MiB, t=1, p=1) sobre la contraseña maestra en un Web Worker y desenvuelve la clave de datos con AES-256-GCM (la etiqueta de autenticación detecta una contraseña incorrecta sin mensajes de error ambiguos).
3. La clave se importa como `CryptoKey` **no extraíble** y se retiene solo en memoria del store; los ciphertexts se descifran por lotes en el Web Worker.
4. Búsqueda, filtros y estadísticas operan sobre los datos ya descifrados en memoria (requisito Zero-Knowledge de la sección 6 del encargo).
5. El bloqueo automático (defecto 5 min, configurable) destruye la clave y vacía el store.

## 8. Módulos de dominio

| Módulo (`src/modules/`) | Responsabilidad | Servicios principales |
|---|---|---|
| `auth` | Sesión, MFA TOTP, dispositivos, bloqueo por intentos | `sessionService`, `deviceService` |
| `crypto` | Jerarquía de claves, sobre cifrado, AAD, migración de versión | `vaultKeyService`, `envelopeService` (cliente) |
| `vault` | CRUD de items, categorías, carpetas, etiquetas, favoritos, duplicados | `vaultItemService`, `taxonomyService` |
| `generator` | Generador aleatorio y passphrase (CSPRNG, muestreo por rechazo) | `passwordGenerator`, `passphraseGenerator` |
| `analyzer` | zxcvbn local, patrones, simulador de ataques, HIBP | `analyzerService`, `hibpClient`, `attackSimulator` |
| `secrets` | API keys, tokens, credenciales técnicas, SSH, notas | `secretItemService` (reutiliza `vaultItemService` con tipos específicos) |
| `env-manager` | Proyectos, entornos, variables, import/export `.env`, comparación | `projectService`, `envVarService`, `dotenvCodec`, `envDiff` |
| `security` | Auditoría de bóveda, indicadores, recomendaciones, alertas | `securityCenterService` (cálculo en cliente) |
| `backup` | Copias cifradas, validación de integridad, restauración | `backupService` |
| `audit` | Registro append-only con cadena de hashes | `auditService` |

Cada módulo expone **servicios** (lógica pura) consumidos por la capa de transporte (Route Handlers / Server Actions). Las reglas de negocio (p. ej. «no se puede restaurar una versión sin sesión activa», «toda mutación escribe en auditoría») viven en los servicios, no en los handlers.

## 9. Diseño de API

Todos los endpoints bajo `/api/v1/*` exigen sesión válida (middleware + validación en el servicio). Los datos sensibles viajan **solo como ciphertext**; el servidor no devuelve nunca datos descifrados.

| Recurso | Endpoints (resumen) | Notas |
|---|---|---|
| Bóveda | `GET /vault/bundle`, `POST /vault/rotate-password`, `POST /vault/rotate-recovery` | El bundle agrupa todo el ciphertext para el desbloqueo en una sola petición. |
| Items | `GET/POST /items`, `GET/PATCH/DELETE /items/:id`, `POST /items/:id/versions/:v/restore` | Payload: sobre cifrado + metadatos mínimos. |
| Taxonomía | `GET/POST /categories`, `/folders`, `/tags` | Categorías de sistema presembradas; personalizadas cifradas. |
| Proyectos | `GET/POST /projects`, `PATCH/DELETE /projects/:id` | — |
| Entornos | `GET/POST /projects/:id/environments`, `DELETE …/:envId` | Enum fijo + `CUSTOM`. |
| Variables | `GET/POST /env-vars`, `PATCH/DELETE /env-vars/:id`, `POST /env-vars/:id/duplicate` | Nombre y valor cifrados. |
| Versiones | `GET /versions?ref=…`, restauración vía items/env-vars | Historial polimórfico (ver DATABASE.md §4). |
| Sesiones | `GET /sessions`, `DELETE /sessions/:id` | Lista y revocación. |
| Auditoría | `GET /audit?action=&type=&from=&to=` | Lectura de la cadena de hashes; verificación incluida. |
| Backups | `GET /backups` (metadatos), `POST /backups/verify` | El contenido de la copia nunca se sube: se genera y descarga en el cliente. |
| Claves | `GET /vault-key`, `POST /vault-key/wrap` | Solo claves envueltas. |

**Server Actions** (alternativa a REST para formularios): `createItem`, `updateItem`, `deleteItem`, `createEnvVar`, `updateEnvVar`, `updateSettings`. Todas llaman a los mismos servicios y registran auditoría. Regla A3: si una operación necesita ambos (p. ej. acceso programático futuro), la lógica está en el servicio y el handler es una línea.

Convenciones transversales: entrada validada con Zod (`src/lib/validations`), errores tipificados vía un manejador central (`src/lib/security/error-handler`) que nunca devuelve stack traces ni contenido de secretos, rate limiting global + específico en `/api/auth/*`, y `Content-Type: application/json` estricto.

## 10. Arquitectura frontend

**Gate de desbloqueo**: las rutas de `(dashboard)` son accesibles solo con sesión activa **y** bóveda desbloqueada. El guard es doble: middleware de Next (sesión en cookie) + componente `VaultGate` (estado del store). Sin sesión → `/login`; con sesión y bóveda bloqueada → `/unlock`.

**Store en memoria (Zustand)**:

```text
vaultStore {
  status: 'locked' | 'unlocking' | 'unlocked' | 'error'
  dataKey: CryptoKey (no extraíble)      // solo memoria, nunca persistida
  items: VaultItem[]                     // descifrados
  projects, environments, envVars        // descifrados
  tags, folders, categories
}
```

**Comportamientos de seguridad en UI** (requisitos de la sección 3 del encargo):

- Secretos ocultos por defecto; revelar/copiar exige interacción explícita por registro.
- Portapapeles: autolimpieza a los 30 s (best-effort, se advierte en Configuración que no es una garantía absoluta).
- Autolock: temporizador configurable con reinicio por actividad; al bloquear, se anula la `CryptoKey` y se vacía el store.
- Confirmación explícita y advertencia antes de toda acción destructiva y de toda exportación en claro.
- Skeleton loaders, estados vacíos y errores en todos los listados; nada de estados «falsos».

**Navegación**: sidebar con las 8 secciones del encargo (Dashboard, Mi Bóveda, Generador, Analizador, Secrets Manager, Centro de Seguridad, Actividad, Configuración). Secrets Manager despliega sus 6 subsecciones (API Keys, Tokens, Credenciales técnicas, Variables de entorno, Claves SSH, Notas técnicas). La sidebar colapsa a un menú inferior/hamburguesa en móvil (responsive obligatorio).

**Tema y idioma**: tema oscuro por defecto con la paleta del encargo (`#0B1120`, `#111827`, `#172033`, azul `#2563EB`, semánticos verde/amarillo/rojo, texto `#F9FAFB`/`#94A3B8`); tema claro incluido. i18n ES/EN con diccionarios planos; ES por defecto.

## 11. Sistema de diseño

| Elemento | Especificación |
|---|---|
| Fondos | app `#0B1120` · superficies `#111827` · paneles `#172033` |
| Acción primaria | `#2563EB` (hover `#3B82F6`) |
| Semánticos | éxito `#10B981` · advertencia `#F59E0B` · peligro `#EF4444` |
| Texto | principal `#F9FAFB` · secundario `#94A3B8` |
| Tema claro | contraparte derivada (mantener contraste AA en todos los pares texto/fondo) |
| Métricas de fortaleza | mapa directo a semánticos: muy fuerte/verde, fuerte/azul, media/amarillo, débil/naranja, comprometida/rojo |

## 12. Estructura de carpetas definitiva

Adaptada de la propuesta del encargo (sección 17), con las concreciones necesarias para el monolito modular:

```text
vaultkeeper/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── public/                          # solo assets estáticos (favicon, manifest)
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   ├── unlock/page.tsx
│   │   │   └── setup/page.tsx       # primer arranque: crea propietario + bóveda
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx           # sidebar + VaultGate + autolock
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── vault/page.tsx
│   │   │   ├── generator/page.tsx
│   │   │   ├── analyzer/page.tsx
│   │   │   ├── secrets/
│   │   │   │   ├── api-keys/page.tsx
│   │   │   │   ├── tokens/page.tsx
│   │   │   │   ├── credentials/page.tsx
│   │   │   │   ├── env/page.tsx
│   │   │   │   ├── ssh/page.tsx
│   │   │   │   └── notes/page.tsx
│   │   │   ├── security/page.tsx
│   │   │   ├── activity/page.tsx
│   │   │   └── settings/page.tsx
│   │   ├── api/
│   │   │   ├── auth/[...all]/route.ts
│   │   │   └── v1/…                 # Route Handlers (§9)
│   │   ├── layout.tsx               # fuentes Geist, ThemeProvider, i18n
│   │   └── middleware.ts            # CSP por nonce, cabeceras, gate de sesión
│   ├── components/
│   │   ├── ui/                      # shadcn/ui
│   │   ├── layout/                  # Sidebar, Topbar, VaultGate
│   │   ├── dashboard/               # tarjetas, gráficos, recomendaciones
│   │   ├── vault/                   # tabla, modales, revelar/copiar, historial
│   │   ├── generator/
│   │   ├── analyzer/                # analizador, simulador, HIBP
│   │   ├── secrets/                 # api keys, tokens, ssh, notas, env
│   │   └── security/
│   ├── modules/                     # lógica de dominio (§8)
│   │   ├── auth/ crypto/ vault/ generator/ analyzer/
│   │   ├── secrets/ env-manager/ security/ backup/ audit/
│   ├── lib/
│   │   ├── prisma.ts
│   │   ├── auth.ts                  # instancia better-auth
│   │   ├── validations/             # esquemas Zod compartidos
│   │   ├── security/                # rate-limit, csp, error-handler, sanitize
│   │   └── utils/
│   ├── hooks/                       # useVault, useAutoLock, useClipboard
│   ├── stores/                      # vaultStore (Zustand, solo memoria)
│   ├── types/
│   ├── workers/                     # crypto.worker.ts (Argon2id + cifrado por lotes)
│   ├── config/                      # paleta, constantes de seguridad, límites
│   └── i18n/                        # es.ts, en.ts
├── tests/
│   ├── unit/                        # crypto, dotenv codec, generador, simulador
│   ├── integration/                 # servicios + DB (con Postgres de compose)
│   └── e2e/                         # Playwright: login, unlock, CRUD, export
├── docs/                            # este conjunto de documentos
├── .env.example                     # sin secretos reales, solo nombres
├── .gitignore
├── Dockerfile
├── docker-compose.yml               # PostgreSQL 16 para desarrollo
├── package.json
└── README.md
```

## 13. Decisiones arquitectónicas (ADR)

| ID | Decisión | Alternativas descartadas | Justificación |
|----|----------|--------------------------|---------------|
| ADR-01 | Monolito Next.js modular | Microservicios; SPA+API separadas | Un usuario, un despliegue; la separación en módulos da la modularidad sin coste operativo. |
| ADR-02 | `VaultItem` polimórfico con `itemType` | Tabla por tipo de secreto | Versionado, etiquetas, favoritos y auditoría idénticos para todos los tipos; evita 6 tablas gemelas. La entidad `AccountCredential` del modelo inicial queda absorbida como `itemType=CREDENTIAL` (justificado en DATABASE.md §4). |
| ADR-03 | Cifrado 100 % cliente con sobre versionado | Cifrado en servidor con KMS | El encargo exige Zero-Knowledge; el sobre versionado permite migrar parámetros sin rediseñar la bóveda (CRYPTOGRAPHY.md §13). |
| ADR-04 | better-auth con sesiones en DB | Auth.js v5 (beta), sesión propia | Única alternativa mantenida con TOTP + passkey + rate limit integrados; hashing configurable a Argon2id. **Verificado en Fase 1 (F1-04)** contra better-auth 1.7.30: `emailAndPassword.password.hash/verify` presentes en su contrato de tipos y operativos con hash-wasm (Argon2id m=46 MiB, t=1, p=1). |
| ADR-05 | Bundle único de ciphertext al desbloquear | Descifrado perezoso por petición | La búsqueda Zero-Knowledge requiere los datos descifrados en memoria; un volumen personal cabe íntegro y simplifica el modelo. |
| ADR-06 | Indicadores calculados en cliente | Pre-cálculo en servidor | Los valores dependen de datos cifrados (fortaleza, duplicados, similitud); el servidor no puede calcularlos sin romper Zero-Knowledge. |
| ADR-07 | Auditoría con cadena de hashes en DB | Log externo inmutable (WORM) | Suficiente resistencia a manipulación para v1 sin infraestructura adicional; verificable con un endpoint. |
| ADR-08 | Export/import y backups solo en cliente | Subida y almacenamiento de backups | El encargo prohíbe almacenar exportaciones en el servidor; el backup se genera cifrado y se descarga. |
| ADR-09 | HIBP opcional con k-anonymity | Base local de filtraciones / no ofrecer | Req. sección 8; el diseño k-anonymity (5 hex del SHA-1) no expone la contraseña; consentimiento explícito en UI. |
| ADR-10 | Web Worker para Argon2id y cifrado por lotes | Hilo principal | 46 MiB de Argon2id bloquearían la UI; el worker mantiene la interfaz fluida durante unlock. |

## 14. Extensibilidad futura

- **Integraciones (GitHub Actions, Vercel, Railway, Docker, CI/CD)**: interfaz `SecretPublisher { provider, authorize(), publish(envVar[], scope) }` definida en `src/modules/env-manager/integrations/` con implementaciones vacías explícitamente marcadas como no operativas. Cualquier integración exigirá autorización explícita y permisos mínimos (sección 10.9).
- **Passkeys/WebAuthn**: el gate de autenticación se abstrae tras `AuthProvider`; añadir el plugin passkey de better-auth no cambia la jerarquía de claves (el desbloqueo sigue dependiendo de la contraseña maestra o de la clave de recuperación).
- **Multitenancy**: el modelo ya separa `User → Vault → datos`; convertir a multiusuario requiere añadir unicidad por usuario, no refactor criptográfico.
- **Migración de parámetros KDF / versión criptográfica**: los sobres incluyen `v` (versión) y los `VaultKey` parámetros KDF; la migración se ejecuta re-cifrando al desbloquear (CRYPTOGRAPHY.md §13).

## 15. Correspondencia con los requisitos del encargo

| Sección del encargo | Resuelta en |
|---|---|
| 2. Stack | §4 |
| 3. Diseño/UX y componentes | §10, §11 (detalle visual en Fase 2) |
| 4. Navegación | §10 (sidebar) |
| 5–13. Módulos funcionales | §8, §9, §10 y DEVELOPMENT.md (fases 2–6) |
| 14. Arquitectura criptográfica | CRYPTOGRAPHY.md (completo) |
| 15. Modelo de datos | DATABASE.md (completo) |
| 16. Seguridad de la aplicación | SECURITY.md (modelo de amenazas, decisiones, checklist) |
| 17. Estructura de carpetas | §12 |
| 18. Pruebas | DEVELOPMENT.md §4 + CRYPTOGRAPHY.md §14 |
| 19. Fases | DEVELOPMENT.md |
