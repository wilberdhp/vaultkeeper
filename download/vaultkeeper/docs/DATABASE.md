# VaultKeeper — Modelo de Datos

| | |
|---|---|
| **Documento** | `docs/DATABASE.md` |
| **Fase** | 0 — Análisis y arquitectura |
| **Estado** | Propuesta para aprobación |
| **Fecha** | 2026-12-09 |
| **Relacionados** | [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) (qué se cifra) · [ARCHITECTURE.md](./ARCHITECTURE.md) |

---

## 1. Principios del modelo

1. **Nada de secretos en claro**: ninguna columna almacena contraseñas, API keys, tokens, valores de variables o claves SSH en texto plano; se guardan como sobres cifrados (`envelope v1`, CRYPTOGRAPHY.md §4) en columnas `text`.
2. **Metadatos mínimos**: en claro solo quedan enums cerrados, timestamps, booleanos de UI e identificadores (justificado campo a campo en CRYPTOGRAPHY.md §12).
3. **Entornos inequívocos**: las variables de entorno nunca flotan; siempre pertenecen a `ProjectEnvironment`, que porta el enum de entorno. No hay compartición automática entre entornos.
4. **Historial versionado y cifrado**: cada edición relevante de un item o variable genera un `SecretVersion` cuyo contenido es un sobre cifrado independiente (nonce y AAD propios). La auditoría registra el *hecho*, nunca el valor.
5. **Borrado destructivo y simple**: v1 usa borrado físico (DELETE) con `ON DELETE CASCADE` en los dependientes; los backups offline del usuario son la red de seguridad. Sin soft-delete innecesario en una app personal.

## 2. Diagrama entidad-relación

```mermaid
erDiagram
    USER ||--|| VAULT : "posee"
    VAULT ||--o{ VAULT_KEY : "claves envueltas"
    VAULT ||--o{ VAULT_ITEM : "contiene"
    VAULT ||--o{ PROJECT : "registra"
    VAULT ||--o{ BACKUP : "metadatos de copias"
    CATEGORY ||--o{ VAULT_ITEM : "clasifica"
    FOLDER ||--o{ VAULT_ITEM : "agrupa"
    TAG ||--o{ VAULT_ITEM_TAG : "etiqueta"
    VAULT_ITEM ||--o{ VAULT_ITEM_TAG : "con"
    VAULT_ITEM ||--o{ SECRET_VERSION : "versiona"
    PROJECT ||--o{ VAULT_ITEM : "agrupa secretos"
    PROJECT ||--o{ PROJECT_ENVIRONMENT : "define"
    PROJECT_ENVIRONMENT ||--o{ ENV_VARIABLE : "contiene"
    ENV_VARIABLE ||--o{ SECRET_VERSION : "versiona"
    USER ||--o{ DEVICE : "autoriza"
    USER ||--o{ SESSION : "abre"
    DEVICE ||--o{ SESSION : "sostiene"
    USER ||--o{ SECURITY_AUDIT : "genera"

    USER {
        string id PK
        string email UK
        string password_hash
        string totp_secret_enc
        boolean totp_enabled
        string locale
        string theme
        string display_name_enc
        datetime created_at
    }
    VAULT {
        string id PK
        string user_id FK
        string crypto_version
        datetime created_at
        datetime locked_at
        int auto_lock_minutes
    }
    VAULT_KEY {
        string id PK
        string vault_id FK
        string key_id
        string key_type
        text wrapped_envelope
        json kdf_params
        string crypto_version
        string status
        datetime created_at
        datetime retired_at
        datetime last_used_at
    }
    VAULT_ITEM {
        string id PK
        string vault_id FK
        string item_type
        text title_enc
        text payload_enc
        bool favorite
        string category_id FK
        string folder_id FK
        string project_id FK
        string key_id
        datetime last_password_change
        datetime expires_at
        datetime created_at
        datetime updated_at
    }
    CATEGORY {
        string id PK
        string vault_id FK
        string system_key
        text name_enc
        int sort_order
    }
    FOLDER {
        string id PK
        string vault_id FK
        text name_enc
        datetime created_at
    }
    TAG {
        string id PK
        string vault_id FK
        text name_enc
        string color
    }
    VAULT_ITEM_TAG {
        string item_id PK "FK a VaultItem"
        string tag_id PK "FK a Tag"
    }
    SECRET_VERSION {
        string id PK
        string vault_id FK
        string parent_type
        string vault_item_id FK
        string env_var_id FK
        int version_no
        text payload_enc
        string change_reason
        string key_id
        datetime created_at
    }
    PROJECT {
        string id PK
        string vault_id FK
        text name_enc
        text description_enc
        text repo_url_enc
        text tech_stack_enc
        text path_enc
        text notes_enc
        datetime created_at
        datetime updated_at
    }
    PROJECT_ENVIRONMENT {
        string id PK
        string project_id FK
        string env_type
        text custom_name_enc
        datetime created_at
    }
    ENV_VARIABLE {
        string id PK
        string environment_id FK
        text name_enc
        text value_enc
        text description_enc
        string value_type
        string classification
        bool required
        string status
        datetime rotated_at
        string key_id
        datetime created_at
        datetime updated_at
    }
    DEVICE {
        string id PK
        string user_id FK
        string fingerprint_hash
        text name_enc
        string platform
        boolean trusted
        datetime first_seen_at
        datetime last_seen_at
    }
    SESSION {
        string id PK
        string user_id FK
        string device_id FK
        string token_hash
        datetime expires_at
        datetime revoked_at
        string ip_hash
        datetime created_at
    }
    SECURITY_AUDIT {
        string id PK
        string user_id FK
        string session_id FK
        string action
        string target_type
        string target_id
        string result
        json meta
        string device_fingerprint_hash
        string ip_hash
        string prev_hash
        string entry_hash
        datetime created_at
    }
    BACKUP {
        string id PK
        string vault_id FK
        string format_version
        int item_count
        int byte_size
        string checksum
        datetime created_at
        datetime restored_at
    }
```

## 3. Descripción de entidades principales

| Entidad | Rol | Decisiones clave |
|---|---|---|
| `User` | El propietario (única fila esperada) | `password_hash` es el hash Argon2id de la **contraseña de cuenta** (gestionado por better-auth + su esquema propio de cuenta/sesión; el modelo aquí muestra las columnas de interés de VaultKeeper). `totp_secret_enc` guarda el secreto TOTP del propietario cifrado con la VDK (nunca en claro en la BD). |
| `Vault` | La bóveda (1:1 con User) | `cryptoVersion` global y `autoLockMinutes` (preferencia). No guarda contenido, solo metadatos de estado. |
| `VaultKey` | Copias envueltas de la VDK | `keyType`: `PASSWORD` (envuelta por la maestra) o `RECOVERY` (envuelta por la clave de recuperación). `status`: `ACTIVE`/`RETIRED` (rota en cambio de maestra). `kdfParams` (json) porta `alg/m/t/p/salt` para migraciones de parámetros. `keyId` identifica la VDK activa en los sobres. |
| `VaultItem` | Registro universal de secretos | `itemType` ∈ `CREDENTIAL, API_KEY, TOKEN, TECH_CREDENTIAL, SSH_KEY, SECURE_NOTE`. `titleEnc` (nombre visible) y `payloadEnc` (JSON del tipo, cifrado) son sobres v1. `projectId` enlaza secretos técnicos a proyectos. `expiresAt` soporta alertas de expiración de API keys/tokens. |
| `Category / Folder / Tag` | Taxonomía | Categorías de sistema presembradas con `systemKey` fijo (nombre en claro conocido por la app, sin dato sensible); personalizadas con `nameEnc`. Etiquetas y carpetas siempre `nameEnc`. `VaultItemTag` resuelve N:M. |
| `SecretVersion` | Historial cifrado polimórfico | `parentType` ∈ `VAULT_ITEM, ENV_VARIABLE` + FK correspondiente (CHECK: exactamente una no nula). Cada versión es un sobre independiente; `changeReason` ∈ `CREATE, EDIT, DELETE, ROTATE, RESTORE`. La comparación de versiones ocurre en el cliente. |
| `Project` | Proyecto del gestor `.env` | Todo nombre/descripción/URL/stack/ruta/notas cifrados: los nombres de proyecto son metadato sensible (14.4). |
| `ProjectEnvironment` | Entorno de un proyecto | `envType` ∈ `LOCAL, DEVELOPMENT, TESTING, STAGING, PRODUCTION, CUSTOM` + `customNameEnc` para `CUSTOM`. Unicidad `(projectId, envType, customName)`. |
| `EnvVariable` | Variable de entorno | `nameEnc` + `valueEnc` + `descriptionEnc` (el nombre ya filtra propósito). `classification` ∈ `SECRET, PUBLIC_CONFIG, INTERNAL_CONFIG, OPTIONAL`; `required` marca obligatoriedad; `status` ∈ `ACTIVE, ARCHIVED`; `rotatedAt` para recordatorios de rotación. Unicidad lógica por nombre dentro del entorno (verificada en cliente, dado el cifrado). |
| `Device` | Dispositivos autorizados | `fingerprintHash` = SHA-256 de UA+plataforma normalizados (no identificadores globales intrusivos); `trusted` requiere confirmación del propietario; alimenta el módulo de dispositivos y la alerta de dispositivo nuevo. |
| `Session` | Sesiones activas | Solo `tokenHash` (SHA-256 del token de 256 bits); `expiresAt` + `revokedAt` para expiración y revocación; `ipHash` para el log de actividad sin guardar IP en claro. |
| `SecurityAudit` | Registro append-only | Cadena `prevHash → entryHash` (SEC-09); `meta` (json) contiene datos no sensibles (p. ej. contador de items importados). Prohibido por diseño almacenar secretos: el tipo no lo permite y el sanitizador lo impone. |
| `Backup` | Metadatos de copias | La copia cifrada vive solo como archivo offline del usuario; aquí se registra fecha, versión de formato, tamaño, checksum y conteo para el indicador «última copia de seguridad» del Centro de Seguridad. |

## 4. Correspondencia con las entidades del encargo (sección 15)

El encargo lista entidades iniciales; el diseño final introduce dos fusiones justificadas (instrucción 21.11):

| Entidad del encargo | Diseño final | Justificación |
|---|---|---|
| `User`, `Vault`, `VaultItem`, `Category`, `Tag`, `Folder`, `Project`, `ProjectEnvironment`, `EnvironmentVariable`, `Device`, `Session`, `SecurityAudit`, `Backup` | Se conservan tal cual | Sin cambios estructurales |
| `AccountCredential` | Absorbida por `VaultItem` con `itemType=CREDENTIAL` | Los 6 tipos de secreto comparten versionado, etiquetas, favoritos, auditoría y ciclos de vida; separarla duplicaría la infraestructura. El tipo distingue el modelo de campos en el cliente. |
| `VaultKey` | Se conserva y **absorbe `RecoveryKey`** | La recuperación es una segunda copia envuelta de la misma VDK (`keyType=RECOVERY`); la tabla ya porta sal, parámetros KDF y estado. Una tabla aparte duplicaría el esquema de envoltura. |
| — (nuevo) | `VaultItemTag` | Tabla puente N:M estándar |
| — (nuevo) | `Session.ipHash`, `Device.fingerprintHash` | Concreción de los requisitos de actividad/dispositivos sin almacenar IP en claro |

## 5. Borrador de `schema.prisma`

Borrador de Fase 0 (se refinará en F1-02 antes de la primera migración):

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum ItemType {
  CREDENTIAL
  API_KEY
  TOKEN
  TECH_CREDENTIAL
  SSH_KEY
  SECURE_NOTE
}

enum KeyType {
  PASSWORD
  RECOVERY
}

enum KeyStatus {
  ACTIVE
  RETIRED
}

enum EnvType {
  LOCAL
  DEVELOPMENT
  TESTING
  STAGING
  PRODUCTION
  CUSTOM
}

enum VarClassification {
  SECRET
  PUBLIC_CONFIG
  INTERNAL_CONFIG
  OPTIONAL
}

enum VarType {
  STRING
  NUMBER
  BOOLEAN
  JSON
  MULTI_LINE
  URL
}

enum VersionParent {
  VAULT_ITEM
  ENV_VARIABLE
}

enum ChangeReason {
  CREATE
  EDIT
  DELETE
  ROTATE
  RESTORE
}

enum AuditAction {
  LOGIN_SUCCESS
  LOGIN_FAILURE
  LOCKOUT
  DEVICE_NEW
  MASTER_PASSWORD_CHANGE
  RECOVERY_USED
  RECOVERY_REGENERATED
  VAULT_LOCK
  VAULT_UNLOCK
  ITEM_CREATE
  ITEM_UPDATE
  ITEM_DELETE
  ITEM_VERSION_RESTORE
  SECRET_REVEALED
  SECRET_COPIED
  ENV_IMPORT
  ENV_EXPORT
  VAULT_EXPORT
  VAULT_IMPORT
  BACKUP_CREATE
  BACKUP_RESTORE
  SETTINGS_CHANGE
  SESSION_REVOKE
  KEY_ROTATE
}

enum AuditResult {
  SUCCESS
  FAILURE
}

model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  displayName  Bytes?   // sobre cifrado (14.4)
  totpSecret   Bytes?   // secreto TOTP del propietario, cifrado con la VDK
  totpEnabled  Boolean  @default(false)
  locale       String   @default("es")
  theme        String   @default("dark")
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  vault       Vault?
  devices     Device[]
  sessions    Session[]
  auditEvents SecurityAudit[]
}

model Vault {
  id               String   @id @default(cuid())
  userId           String   @unique
  user             User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  cryptoVersion    String   @default("1")
  autoLockMinutes  Int      @default(5)
  clipboardSeconds Int      @default(30)
  lockedAt         DateTime?
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  keys        VaultKey[]
  items       VaultItem[]
  categories  Category[]
  folders     Folder[]
  tags        Tag[]
  projects    Project[]
  backups     Backup[]
  versions    SecretVersion[]
}

model VaultKey {
  id            String    @id @default(cuid())
  vaultId       String
  vault         Vault     @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  keyId         String    // identificador público de la VDK (aparece en sobres);
                          // NO es único: se repite entre envolturas PASSWORD/RECOVERY
                          // e históricos RETIRED de la misma VDK (corrección aplicada en F1)
  keyType       KeyType
  status        KeyStatus @default(ACTIVE)
  wrapped       String    // sobre v1: { v, alg, kdf, nonce, ct, aad }
  kdfParams     Json      // { alg, m, t, p, salt } — migrable (14.2/14.3)
  cryptoVersion String    @default("1")
  createdAt     DateTime  @default(now())
  retiredAt     DateTime?
  lastUsedAt    DateTime?

  @@index([vaultId, keyType, status])
  @@index([keyId])
}

model VaultItem {
  id                 String    @id @default(cuid())
  vaultId            String
  vault              Vault     @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  itemType           ItemType
  titleEnc           String    // sobre v1
  payloadEnc         String    // sobre v1: JSON específico del tipo
  favorite           Boolean   @default(false)
  categoryId         String?
  category           Category? @relation(fields: [categoryId], references: [id], onDelete: SetNull)
  folderId           String?
  folder             Folder?   @relation(fields: [folderId], references: [id], onDelete: SetNull)
  projectId          String?
  project            Project?  @relation(fields: [projectId], references: [id], onDelete: SetNull)
  keyId              String    // VaultKey.keyId de la VDK usada
  lastPasswordChange DateTime?
  expiresAt          DateTime?
  createdAt          DateTime  @default(now())
  updatedAt          DateTime  @updatedAt
  deleted            Boolean   @default(false) // gravedad para rollback de borrado en 24h (fase 6)
  deletedAt          DateTime?

  tags      VaultItemTag[]
  versions  SecretVersion[]

  @@index([vaultId, itemType])
  @@index([vaultId, favorite])
  @@index([categoryId])
  @@index([folderId])
}

model Category {
  id        String   @id @default(cuid())
  vaultId   String
  vault     Vault    @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  systemKey String?  // 'WEB_ACCOUNT', 'SOCIAL', … (categorías de sistema)
  nameEnc   String?  // categorías personalizadas: sobre v1
  sortOrder Int      @default(0)
  createdAt DateTime @default(now())

  items VaultItem[]

  @@unique([vaultId, systemKey])
}

model Folder {
  id        String   @id @default(cuid())
  vaultId   String
  vault     Vault    @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  nameEnc   String
  createdAt DateTime @default(now())

  items VaultItem[]
}

model Tag {
  id      String  @id @default(cuid())
  vaultId String
  vault   Vault   @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  nameEnc String
  color   String?

  items VaultItemTag[]

  @@index([vaultId])
}

model VaultItemTag {
  itemId String
  tagId  String

  item VaultItem @relation(fields: [itemId], references: [id], onDelete: Cascade)
  tag  Tag       @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([itemId, tagId])
}

model SecretVersion {
  id          String        @id @default(cuid())
  vaultId     String
  vault       Vault         @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  parentType  VersionParent
  vaultItemId String?
  vaultItem   VaultItem?    @relation(fields: [vaultItemId], references: [id], onDelete: Cascade)
  envVarId    String?
  envVar      EnvVariable?  @relation(fields: [envVarId], references: [id], onDelete: Cascade)
  versionNo   Int
  payloadEnc  String        // sobre v1: snapshot completo del registro
  changeReason ChangeReason
  keyId       String
  createdAt   DateTime      @default(now())

  @@index([vaultItemId, versionNo])
  @@index([envVarId, versionNo])
}

model Project {
  id             String   @id @default(cuid())
  vaultId        String
  vault          Vault    @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  nameEnc        String
  descriptionEnc String?
  repoUrlEnc     String?
  techStackEnc   String?
  pathEnc        String?
  notesEnc       String?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  environments ProjectEnvironment[]
  items        VaultItem[]

  @@index([vaultId])
}

model ProjectEnvironment {
  id            String   @id @default(cuid())
  projectId     String
  project       Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  envType       EnvType
  customNameEnc String?  // solo para CUSTOM
  createdAt     DateTime @default(now())

  variables EnvVariable[]

  @@unique([projectId, envType, customNameEnc])
}

model EnvVariable {
  id             String            @id @default(cuid())
  environmentId  String
  environment    ProjectEnvironment @relation(fields: [environmentId], references: [id], onDelete: Cascade)
  nameEnc        String            // sobre v1
  valueEnc       String            // sobre v1 (siempre cifrado, incluso no secretas)
  descriptionEnc String?
  varType        VarType           @default(STRING)
  classification VarClassification @default(SECRET)
  required       Boolean           @default(false)
  status         String            @default("ACTIVE") // ACTIVE | ARCHIVED
  rotatedAt      DateTime?
  keyId          String
  createdAt      DateTime          @default(now())
  updatedAt      DateTime          @updatedAt

  versions SecretVersion[]

  @@index([environmentId])
}

model Device {
  id              String   @id @default(cuid())
  userId          String
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  fingerprintHash String   // SHA-256 de UA+plataforma normalizados
  nameEnc         String
  platform        String?
  trusted         Boolean  @default(false)
  firstSeenAt     DateTime @default(now())
  lastSeenAt      DateTime @updatedAt

  sessions Session[]

  @@unique([userId, fingerprintHash])
}

model Session {
  id        String    @id @default(cuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  deviceId  String?
  device    Device?   @relation(fields: [deviceId], references: [id], onDelete: SetNull)
  tokenHash String    @unique
  ipHash    String?
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime  @default(now())

  @@index([userId])
}

model SecurityAudit {
  id                    String      @id @default(cuid())
  userId                String
  user                  User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  sessionId             String?
  action                AuditAction
  targetType            String?     // 'vault_item' | 'env_var' | 'session' | …
  targetId              String?     // id, jamás contenido
  result                AuditResult
  meta                  Json?       // solo datos no sensibles
  deviceFingerprintHash String?
  ipHash                String?
  prevHash              String?     // null en el primer registro
  entryHash             String      // SHA-256(prevHash ‖ entrada canónica)
  createdAt             DateTime    @default(now())

  @@index([userId, createdAt])
  @@index([action])
  @@index([targetType, targetId])
}

model Backup {
  id            String    @id @default(cuid())
  vaultId       String
  vault         Vault     @relation(fields: [vaultId], references: [id], onDelete: Cascade)
  formatVersion String    // versión del formato de backup
  itemCount     Int
  byteSize      Int
  checksum      String    // SHA-256 del archivo descargado (verificación local)
  createdAt     DateTime  @default(now())
  restoredAt    DateTime?
}
```

Notas del esquema:

- Los campos `Bytes`/`String` con sufijo `Enc` contienen **sobres v1 completos** (JSON serializado), no bytes crudos de ciphertext: así el servidor valida estructura sin conocer contenido.
- `Session`/`Device` son el modelo de referencia; en Fase 1 se mapearán a las tablas de better-auth (su esquema de account/session se adaptará a este diseño, preservando los campos de VaultKeeper).
- `VaultItem.deleted` permite «papelera de 24 h» como protección contra borrados accidentales (se activa en Fase 6); el borrado físico definitivo purga también las versiones (cascade).
- El rol de aplicación en PostgreSQL no tendrá permisos UPDATE/DELETE sobre `SecurityAudit` (SEC-09).

## 6. Estrategia de migraciones

1. `prisma migrate dev --init` con el esquema de F1-02; cada cambio de modelo en una migración nombrada (`add_env_var_rotation`, `audit_hash_chain`, …), nunca `db push` sobre entornos con datos.
2. La migración inicial crea también las **categorías de sistema** (10 del encargo) vía seed idempotente marcado solo para desarrollo — en producción se insertan en el flujo `/setup` dentro de la misma transacción de creación de bóveda.
3. Sin datos sensibles en seeds: los datos de prueba de los tests se generan con cifrado real en el entorno de test, nunca commiteados.
4. Migraciones reproducibles: `prisma migrate deploy` en CI contra un Postgres efímero para validar el historial completo.

## 7. Rendimiento e índices

- El acceso dominante es `bundle` por bóveda (unlock): índices por `vaultId` en todas las tablas de contenido; el volumen personal (miles de filas) no requiere paginación del bundle.
- `SecurityAudit` puede crecer mucho: índice `(userId, createdAt)` + `action` para la pantalla de Actividad con filtros y paginación del servidor.
- `SecretVersion` indexa por su padre para el historial de un registro; la comparación de versiones ocurre en el cliente tras descargar los sobres.
- Cifrado/descifrado en Web Worker: el tamaño del bundle con miles de registros es manejable (el sobre JSON añade ~30 % sobre el plaintext); se medirá en Fase 1 y si fuera necesario se troceará el bundle por tipo.

## 8. Retención y borrado

| Dato | Retención | Borrado |
|---|---|---|
| Items y variables | Hasta borrado por el usuario | Papelera 24 h (opcional) → DELETE físico con cascade de versiones |
| SecretVersion | Mientras exista el padre | Cascade con el padre; purga manual opcional «limpiar historial > N versiones» |
| VaultKey RETIRED | 24 h | Purga programada (job de arranque del servidor) |
| Session | Expirada/revocada | Purga > 30 días |
| SecurityAudit | Indefinida (app personal) | Exportable; borrado manual solo con confirmación destructiva |
| Backup (metadatos) | Hasta confirmación de restauración o borrado manual | DELETE físico |

## 9. Notas de las fases finales (F6/F7)

**Migración 5 (F6):** `user.totpSecretEnc TEXT` y `user.preferences JSONB`. El secreto
TOTP se guarda cifrado en reposo con una clave de SERVIDOR (HKDF-SHA-256 sobre
`BETTER_AUTH_SECRET`, ver CRYPTOGRAPHY.md §15): el login necesita verificar el segundo
factor antes del desbloqueo, por lo que no puede depender de la VDK del cliente. Nunca
viaja al navegador ni se registra en claro; `preferences` solo contiene datos de UI
(tema/idioma/notificaciones). La tabla `Device` (fingerprint SHA-256 de UA, nombre
cifrado con la misma clave de servidor, `trusted` manual) se registra desde el hook de
creación de sesión (F6-02).
