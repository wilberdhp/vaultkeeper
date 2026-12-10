# VaultKeeper — Documento Criptográfico

| | |
|---|---|
| **Documento** | `docs/CRYPTOGRAPHY.md` |
| **Fase** | 0 — Análisis y arquitectura |
| **Estado** | Propuesta para aprobación |
| **Fecha** | 2026-12-09 |
| **Relacionados** | [SECURITY.md](./SECURITY.md) · [DATABASE.md](./DATABASE.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) |

> Este documento resuelve la **sección 14** del encargo («obligatorio y antes de implementar el almacenamiento real de secretos»). La Fase 1 no comienza hasta que las pruebas criptográficas de §14 pasen.

---

## 1. Principios

1. **Zero-Knowledge**: el servidor almacena exclusivamente ciphertext opaco, claves envueltas y parámetros criptográficos. No conoce contraseñas, claves ni contenido.
2. **Cero criptografía artesanal**: solo Web Crypto API (nativa del navegador) y hash-wasm (Argon2id, implementación WASM mantenida). Toda otra operación criptográfica está prohibida.
3. **Cifrado autenticado siempre**: AES-256-GCM con AAD por registro; nunca AES-CBC, nunca GCM sin AAD cuando exista contexto vinculable.
4. **Memoria efímera**: la clave de datos y los datos descifrados viven solo en memoria (store Zustand + `CryptoKey` no extraíble); ningún almacenamiento persistente del navegador contiene claves ni plaintext.
5. **Versionado criptográfico desde el día 1**: cada sobre y cada clave envuelta declaran su versión (`v`) y parámetros, para permitir migraciones futuras sin re-crear la bóveda.

## 2. Separación de contraseñas (14.1)

| | Contraseña de cuenta | Contraseña maestra |
|---|---|---|
| Propósito | Autenticar ante el backend (sesión) | Desbloquear criptográficamente la bóveda |
| Dónde se verifica | Servidor (comparación de hash) | Cliente (etiqueta GCM al desenvolver) |
| Almacenamiento | Hash **Argon2id** en PostgreSQL (salt por usuario, parámetros en el registro) | **Nunca se almacena ni se transmite**; tampoco en cookies, localStorage, sessionStorage ni IndexedDB |
| Restablecimiento | Cambiable desde Configuración (verificando la actual) | Cambiable verificando la actual o la clave de recuperación; re-envuelve la misma VDK (§8) |
| Pérdida | Recuperación vía clave de recuperación (permite entrar y cambiarla) | Solo recuperable con la clave de recuperación; si no, datos irrecuperables |

Ambas contraseñas pueden coincidir textualmente (el usuario decide), pero el sistema las trata como secretos independientes con derivaciones, saltes y ciclos de vida separados.

## 3. Jerarquía de claves (14.2)

```mermaid
flowchart TB
    MP["Contraseña maestra<br>(solo memoria del cliente)"]
    RK["Clave de recuperación<br>(256 bits, mostrada 1 vez)"]
    VDK["Clave de datos VDK<br>(256 bits aleatoria, 1 por bóveda)"]

    MP -->|"Argon2id<br>m=46 MiB · t=1 · p=1<br>sal 128 bits"| KEK["KEK de contraseña<br>(clave de protección)"]
    RK -->|"Argon2id<br>parámetros propios<br>sal 128 bits"| RKEK["KEK de recuperación"]

    KEK -->|"AES-256-GCM envolver"| W1["VDK envuelta por contraseña<br>(VaultKey type=PASSWORD)"]
    RKEK -->|"AES-256-GCM envolver"| W2["VDK envuelta por recuperación<br>(VaultKey type=RECOVERY)"]

    VDK -->|"AES-256-GCM + AAD"| E1["Sobre de VaultItem<br>(credenciales, API keys, tokens, SSH, notas)"]
    VDK -->|"AES-256-GCM + AAD"| E2["Sobre de EnvironmentVariable<br>(nombre + valor)"]
    VDK -->|"AES-256-GCM + AAD"| E3["Sobre de SecretVersion<br>(histórico cifrado)"]
    VDK -->|"AES-256-GCM + AAD"| E4["Backup cifrado descargable"]

    style MP fill:#EFF6FF,stroke:#3B82F6,stroke-width:2px,color:#1E293B
    style RK fill:#EFF6FF,stroke:#3B82F6,stroke-width:2px,color:#1E293B
    style VDK fill:#FFF7ED,stroke:#F59E0B,stroke-width:2px,color:#1E293B
    style KEK fill:#F8FAFC,stroke:#94A3B8,stroke-width:1.5px,color:#1E293B
    style RKEK fill:#F8FAFC,stroke:#94A3B8,stroke-width:1.5px,color:#1E293B
    style W1 fill:#F0FDF4,stroke:#10B981,stroke-width:1.5px,color:#1E293B
    style W2 fill:#F0FDF4,stroke:#10B981,stroke-width:1.5px,color:#1E293B
    style E1 fill:#F0FDF4,stroke:#10B981,stroke-width:1.5px,color:#1E293B
    style E2 fill:#F0FDF4,stroke:#10B981,stroke-width:1.5px,color:#1E293B
    style E3 fill:#F0FDF4,stroke:#10B981,stroke-width:1.5px,color:#1E293B
    style E4 fill:#F0FDF4,stroke:#10B981,stroke-width:1.5px,color:#1E293B
```

Roles de cada clave:

1. **VDK (Vault Data Key)** — clave aleatoria de 256 bits generada al crear la bóveda. Cifra *todo* el contenido. Nunca se almacena en claro; solo en versiones envueltas.
2. **KEK de contraseña** — derivada de la contraseña maestra con Argon2id. Solo sirve para desenvolver la VDK. Si la maestra cambia, se re-envuelve la VDK y los datos no se tocan.
3. **KEK de recuperación** — derivada de la clave de recuperación (independiente de la maestra). Desenvuelve una copia de la VDK (§9).
4. **Claves por registro** — AES-GCM usa la VDK directamente con nonces únicos y AAD por registro.

## 4. Formato del sobre cifrado (v1)

Todo contenido cifrado se transporta como un objeto JSON canónico (`envelope v1`), serializado y almacenado como `text` en PostgreSQL:

```jsonc
{
  "v": 1,                                  // versión del formato criptográfico
  "alg": "AES-256-GCM",
  "kdf": null,                             // null en sobres de datos: quien posee la VDK ya la tiene.
                                           // Los parámetros KDF viven solo en las claves envueltas (VaultKey)
  "nonce": "base64(12 bytes)",             // 96 bits aleatorios, únicos por operación
  "ct": "base64(ciphertext + tag GCM)",    // 128 bits de etiqueta de autenticación incluidos por WebCrypto
  "aad": "vk:v1:vault:{vaultId}:item:{itemId}",  // ver §5
  "keyId": "vk_2026_12_a31f…"              // identificador de la VDK activa (rotación de claves futura)
}
```

La clave envuelta (`VaultKey.wrapped`) usa el mismo esquema con `kdf` no nulo:

```jsonc
{
  "v": 1,
  "alg": "AES-256-GCM",
  "kdf": { "alg": "argon2id", "m": 47104, "t": 1, "p": 1, "salt": "base64(16 bytes)" },
  "nonce": "base64(12 bytes)",
  "ct": "base64(VDK + tag)",
  "aad": "vk:v1:vault:{vaultId}:vkey:{keyId}:wrap:PASSWORD",
  "keyId": null                            // la clave envuelta ES la referencia
}
```

Reglas del formato:

- `m` se expresa en **KiB** (47104 KiB = 46 MiB).
- Base64 estándar sin envolturas; JSON con orden de claves estable para hashing/verificación.
- El servidor valida estructura mínima (JSON con `v`, `alg`, `nonce`, `ct`, `aad`, `keyId`) pero **no interpreta** el contenido ni recalcula criptografía: opacidad total.

## 5. Datos adicionales autenticados (AAD)

El AAD evita sustituciones de registros (amenaza T12): un sobre válido movido a otro registro no descifra, porque la etiqueta GCM no corresponde al nuevo AAD.

| Tipo de registro | AAD |
|---|---|
| Item de bóveda | `vk:v1:vault:{vaultId}:item:{itemId}` |
| Variable de entorno | `vk:v1:vault:{vaultId}:envvar:{envVarId}` |
| Versión histórica | `vk:v1:vault:{vaultId}:sversion:{versionId}` |
| Clave envuelta | `vk:v1:vault:{vaultId}:vkey:{keyId}:wrap:{PASSWORD\|RECOVERY}` |
| Backup | `vk:v1:backup:{vaultId}:{backupId}` |

El `vaultId` en el AAD impide además transportar sobres entre bóvedas. La cadena `v1` versiona el esquema de AAD: cambiar el formato en el futuro solo afecta a los sobres creados con esa versión.

## 6. Flujo: creación de la bóveda y clave de recuperación

```mermaid
sequenceDiagram
    actor U as Propietario
    participant B as Cliente (setup)
    participant W as Web Worker (Argon2id)
    participant S as Servidor
    participant DB as PostgreSQL

    U->>B: contraseña maestra (con medidor zxcvbn ≥ 3)
    B->>B: generar VDK (256 bits, getRandomValues)
    B->>W: Argon2id(maestra, sal aleatoria 128 bits, m=46 MiB, t=1, p=1)
    W-->>B: KEK de contraseña
    B->>B: envolver VDK con KEK (AES-256-GCM, AAD vkey)
    B->>B: generar clave de recuperación (256 bits) — formato Base32 en grupos
    B->>W: Argon2id(recuperación, sal propia, parámetros propios)
    W-->>B: KEK de recuperación
    B->>B: envolver copia de la VDK con KEK de recuperación
    B->>S: POST /setup {usuario, hash de cuenta, wrappedKey(PASSWORD), wrappedKey(RECOVERY)}
    S->>DB: crear User, Vault, VaultKey ×2 (transacción)
    S-->>B: bóveda creada
    B-->>U: mostrar clave de recuperación UNA vez + descarga de copia offline
    Note over B: al cerrar /setup se destruyen VDK y KEK de memoria
    Note over DB: la clave de recuperación en claro nunca se transmite ni se almacena
```

Detalles:

- La clave de recuperación se genera con 256 bits de entropía y se muestra en grupos legibles (p. ej. Base32 de 8 caracteres × 8 grupos con guiones). El servidor solo recibe su *derivation input* dentro del cliente; en la BD solo queda la VDK envuelta por ella y sus parámetros/salt.
- La UI exige marcar «He guardado mi clave de recuperación» antes de continuar (checkbox obligatorio) y ofrece descarga de un archivo `vaultkeeper-recovery-YYYYMMDD.txt` (solo en el cliente).
- Advertencia persistente en Configuración: «Si pierdes la contraseña maestra y la clave de recuperación, los datos cifrados no podrán recuperarse» (requisito 14.5).

## 7. Flujo: desbloqueo de la bóveda

```mermaid
sequenceDiagram
    actor U as Propietario
    participant B as Cliente (unlock)
    participant W as Web Worker
    participant S as Servidor
    participant DB as PostgreSQL

    U->>B: contraseña maestra
    B->>S: GET /api/v1/vault/bundle (sesión activa)
    S->>DB: leer VaultKey(PASSWORD), VaultKey(RECOVERY), items, variables, versiones
    DB-->>S: ciphertexts + metadatos
    S-->>B: bundle (solo ciphertext)
    B->>W: Argon2id(maestra, salt y parámetros del VaultKey)
    W-->>B: KEK candidata
    B->>B: desenvolver VDK (AES-256-GCM)
    alt etiqueta GCM válida
        B->>B: importKey("AES-GCM", VDK, { extractable: false })
        B->>W: descifrar por lotes items + variables (AAD por registro)
        W-->>B: registros en claro
        B->>B: cargar store en memoria (Zustand)
        B-->>U: bóveda desbloqueada (búsqueda local activa)
    else etiqueta inválida
        B-->>U: «Contraseña maestra incorrecta» (sin revelar causa interna)
        B->>S: registrar intento fallido en auditoría (sin secretos)
    end
```

Propiedades del desbloqueo:

- La verificación de la maestra es **implícita y silenciosa**: GCM autentica; no hay «password de verificación» independiente que pudiera filtrar información.
- La VDK se importa con `extractable: false`: el código de la aplicación no puede exportarla accidentalmente (ni `JSON.stringify` el store, ni copiarla a almacenamiento).
- El descifrado por lotes se ejecuta en el Web Worker; el hilo principal recibe registros ya descifrados.
- El bloqueo (`lock()`) anula la referencia a la `CryptoKey`, vacía el store y fuerza `GC`; el temporizador de autolock (SEC-10) lo invoca automáticamente.
- La **recuperación** usa el mismo flujo sustituyendo la maestra por la clave de recuperación y el `VaultKey(type=RECOVERY)`; al entrar por recuperación se obliga a fijar una nueva maestra (re-envoltura, §8) antes de continuar.

## 8. Flujo: cifrado/descifrado de un registro y cambio de contraseña maestra

**Escritura (crear/editar)**: el cliente valida con Zod → construye el payload en claro → cifra con la VDK (`nonce` aleatorio nuevo, AAD del registro, `keyId` activo) → envía solo el sobre + metadatos mínimos → el servicio escribe y registra auditoría. En edición, el registro anterior se snapshot-ea en `SecretVersion` (sobre cifrado nuevo con su propio nonce y AAD; la auditoría nunca guarda valores, solo el hecho del cambio).

**Lectura**: ocurre en el desbloqueo (§7). Los re-cifrados puntuales no existen: los datos viajan descifrados solo dentro del mismo navegador.

**Cambio de contraseña maestra** (requisito 14.2: no re-cifrar toda la bóveda):

```mermaid
sequenceDiagram
    actor U as Propietario
    participant B as Cliente
    participant S as Servidor

    U->>B: maestra actual + nueva maestra
    B->>B: verificar maestra actual (desenvuelve VDK correctamente)
    B->>B: Argon2id(nueva maestra, sal NUEVA 128 bits, m=46 MiB, t=1, p=1)
    B->>B: envolver la MISMA VDK con la nueva KEK
    B->>S: POST /api/v1/vault/rotate-password {nuevo sobre, retiro del anterior}
    S->>S: reemplazar VaultKey(PASSWORD) activa, marcar la anterior RETIRED
    S-->>B: OK — items, variables y versiones intactos (sin re-cifrado)
```

El `keyId` de la VDK no cambia: los sobres de datos siguen siendo válidos. La clave anterior se conserva 24 h como `RETIRED` (ventana de seguridad ante errores) y luego se elimina de forma programada.

## 9. Recuperación (14.5)

- La clave de recuperación (256 bits aleatorios) es el único segundo mecanismo de envoltura de la VDK, **independiente** de la maestra.
- Se muestra una sola vez (§6) y se ofrece copia descargable para guardado offline; el sistema no la vuelve a mostrar nunca (solo permite regenerarla, lo que re-envuelve la VDK y anula la anterior).
- Recuperación de acceso: `/unlock?recovery=1` acepta la clave de recuperación, desenvuelve la VDK por esa vía y fuerza el flujo de nueva maestra (§8).
- Pérdida doble (maestra + recuperación): irrecuperable por diseño; la UI lo comunica en el momento de crear la clave y en Configuración. No existe «puerta trasera» ni escrow: es la consecuencia directa del modelo Zero-Knowledge exigido.

## 10. Algoritmos y parámetros

| Operación | Algoritmo | Parámetros v1 | Notas |
|---|---|---|---|
| Derivación (maestra y recuperación) | **Argon2id** (hash-wasm) | `m=47104 KiB (46 MiB), t=1, p=1`, sal aleatoria 128 bits | Configuración de referencia de OWASP Password Storage Cheat Sheet. Los parámetros viajan en cada `VaultKey`, así que una migración futura (p. ej. a `m=64 MiB, t=3` como segunda recomendación de RFC 9106) solo exige re-envolver. **Benchmark Fase 1 (F1-10, Node/WASM en máquina de desarrollo):** baseline 62 ms de media; alternativa RFC 9106 (`m=64 MiB, t=3, p=1`) 237 ms. Se mantiene el baseline del encargo; `scripts/bench-kdf.mjs` queda disponible para re-medir por entorno. |
| Cifrado de contenido | **AES-256-GCM** (Web Crypto) | nonce 96 bits aleatorio por operación; etiqueta 128 bits; AAD por registro | Prohibido reutilizar nonce con la misma clave (ver análisis abajo). |
| Hash de token de sesión | SHA-256 (Web Crypto) | — | Solo para no almacenar tokens en claro. |
| Cadena de auditoría | SHA-256 encadenado | `entryHash = SHA-256(prevHash ‖ JSON canónico)` | Integridad del registro de eventos (SEC-09). |
| SHA-1 | Únicamente HIBP | prefijo de 5 hex, mayúsculas | Requisito del protocolo k-anonymity de Pwned Passwords; SHA-1 no se usa para nada más. |

**Nonces AES-GCM (análisis)**: con nonces aleatorios de 96 bits, la probabilidad de colisión tras *n* operaciones con la misma clave es ≈ n²/2⁹⁷. El volumen personal de escrituras (miles de registros y versiones a lo largo de años) da una probabilidad despreciable (<10⁻¹⁹); además, la rotación de la VDK (recomendada cada año o al exportar/backup mayor) renueva el espacio de nonces. El test unitario C-04 verifica la no-repetición en generación intensiva.

**Entropía estimada (generador)**: contraseña aleatoria = `L × log2(N)` bits (N = tamaño del alfabeto efectivo tras exclusiones); passphrase = `palabras × log2(tamaño del diccionario) + log2(bits extra por dígito/símbolo)`. La UI mostrará ambos cálculos, no «opiniones» de fortaleza.

## 11. Generación aleatoria sin sesgo

- **Contraseñas**: el índice de carácter se obtiene con **muestreo por rechazo** sobre `crypto.getRandomValues` (se descartan valores ≥ `256 − (256 mod N)`) para evitar el sesgo de módulo. `Math.random()` está prohibido (SEC-15).
- **Passphrases**: selección de palabras con el mismo método sobre diccionarios estilo Diceware (ES/EN, ~7.776 palabras cada uno; la lista exacta y su tamaño se fijarán en Fase 2 con la fuente documentada y la entropía por palabra = `log2(N)`). Separador configurable, capitalización opcional, dígitos/símbolos opcionales insertados en posiciones aleatorias sin reducir el orden de las palabras.
- **Claves** (VDK, recuperación, salt, nonces, tokens): `getRandomValues` directo, 256/128/96 bits según el caso.

## 12. Qué se cifra y qué queda en claro (14.4)

| Dato | Estado | Justificación |
|---|---|---|
| Contraseñas, usuarios, correos, URLs | Cifrado | Contenido directo de la credencial |
| Nombres de servicio, títulos de notas, nombres de proyecto | Cifrado | Metadato sensible: revela propósito |
| API Keys, tokens, connection strings, claves SSH, valores de variables | Cifrado | Objetivo principal de la bóveda |
| Nombre de variable de entorno | Cifrado | `OPENAI_API_KEY` como nombre ya filtra información |
| Notas privadas y descripciones | Cifrado | Contenido libre |
| Nombres de categorías personalizadas, carpetas, etiquetas | Cifrado | Taxonomía personal = metadato sensible |
| Secreto TOTP de credenciales | Cifrado | Requisito §6 del encargo |
| Clasificación de variable (secreta/pública/interna/opcional), entorno (LOCAL…PROD) | Claro (enum cerrado) | Enum estándar ya conocido; necesaria para comparación de entornos y UI |
| Tipo de item (`CREDENTIAL`, `API_KEY`…) | Claro (enum cerrado) | Enum de la aplicación; bajo impacto |
| Timestamps (creación, modificación, rotación, expiración) | Claro | Necesarios para alertas de expiración y auditoría; sin contenido |
| Contadores (favorito, obligatoriedad) | Claro | Booleanos de UI |
| Ids, relaciones, tamaños de ciphertext | Claro | Estructura relacional; inevitable en cualquier modelo |

Este equilibrio minimiza los metadatos expuestos (requisito 14.4) sin impedir las consultas estructurales del servidor. Todo indicador que dependa de datos cifrados se calcula en el cliente (ADR-06).

## 13. Versionado criptográfico y migración

- `envelope.v` y `VaultKey.cryptoVersion` identifican el esquema. `v=1` es el formato de este documento.
- **Migración de parámetros KDF** (subir `m`/`t`): al desbloquear, si los parámetros activos son inferiores a los recomendados por la app, se ofrece (no se impone) re-derivación y re-envoltura de la VDK con los nuevos parámetros. Los items no se tocan.
- **Migración de versión de formato** (`v=1 → v=2`): el desbloqueo detecta sobres antiguos, los descifra con el esquema viejo, los re-cifra con el nuevo y actualiza `v` registro a registro (en el Web Worker, con barra de progreso). El flujo se prueba siempre con vectores de la versión anterior antes de desplegar.
- **Rotación de VDK** (opcional, anual o bajo sospecha): genera VDK nueva, re-cifra todos los registros con barra de progreso, envuelve la nueva con la maestra y la recuperación activas, retira la antigua. Es la única operación que re-cifra la bóveda completa.

## 14. Pruebas criptográficas obligatorias (18.2 → criterios de Fase 1)

| ID | Prueba | Criterio de paso |
|----|--------|------------------|
| C-01 | Cifrado/descifrado round-trip de un item | El plaintext original se recupera idéntico (JSON canónico) |
| C-02 | Contraseña maestra incorrecta | El desenvolado falla por etiqueta GCM; mensaje único y sin detalles internos |
| C-03 | Integridad del ciphertext | Alterar 1 bit de `ct` o `nonce` hace fallar el descifrado |
| C-04 | Nonces independientes | 10.000 cifrados consecutivos con la misma VDK: cero nonces repetidos |
| C-05 | AAD anti-sustitución | Un sobre válido de item A no descifra con el AAD de item B ni de otra bóveda |
| C-06 | Cambio de contraseña maestra | Tras la rotación, todos los items se descifran sin re-cifrado; la clave RETIRED deja de funcionar |
| C-07 | Recuperación | El flujo con clave de recuperación desenvuelve la misma VDK; la regeneración anula la envoltura anterior |
| C-08 | Migración de versión | Sobre `v=1` sintético migra a `v=2` (mock) sin pérdida de datos y con `v` actualizado |
| C-09 | Persistencia prohibida | Tras unlock con Playwright: localStorage/sessionStorage/IndexedDB sin material clave ni plaintext |
| C-10 | Verificación de que la maestra nunca viaja | Interceptación de todas las peticiones (Playwright route): ninguna contiene la contraseña maestra |
| C-11 | Generador sin sesgo | Chi-cuadrado sobre 10⁵ generaciones: distribución compatible con uniforme; rechazo de módulo verificado |
| C-12 | dotenv round-trip | Import→export de `.env` con valores multilínea, comillas, `#`, espacios y `=` preserva bytes idénticos |

**Regla de avance**: la Fase 1 no implementa almacenamiento real de secretos hasta que C-01…C-10 pasen en CI. Los tests usan exclusivamente datos ficticios.

## 15. Secretos verificados antes del desbloqueo (F6) y formato backup v1 (F6-04/05)

**Clave de servidor (`src/lib/server-key.ts`)**: HKDF-SHA-256 (extract→expand) sobre
`BETTER_AUTH_SECRET` → AES-256-GCM. Cifra en reposo dos metadatos que el servidor debe
leer SIN la VDK: el secreto TOTP (`user.totpSecretEnc`) y el nombre de dispositivo
(`Device.nameEnc`). Alcance estricto: jamás se aplica a datos de bóveda (esos usan la
VDK del cliente con AAD de registro). El TOTP se implementa manualmente (RFC 6238,
HMAC-SHA-1, 6 dígitos, ventana ±1, comparación en tiempo constante) y el secreto se
valida con los vectores del RFC; el plugin two-factor de better-auth se descartó
porque almacena el secreto en claro (DATABASE.md §1.1).

**Formato de backup/export v1 (`src/modules/backup/format.ts`)**: contenedor
`vaultkeeper-backup` versión 1 con `kdf` Argon2id completo (m=46 MiB, t=1, p=1, salt de
128 bits), `payloadEnc` (sobre v1 con AAD fijo «backup:v1»), `checksum` SHA-256 del
payload EN CLARO (integridad al restaurar) e `itemCount`. La contraseña de backup es
DEDICADA e independiente de la maestra: el cliente re-cifra el estado descifrado en
memoria con Argon2id+AES-256-GCM y la maestra jamás participa ni viaja (C-10, probado
e2e). La importación valida formato/versión/checksum y planifica conflictos antes de
aplicar (`merge.ts`, matching por nombre normalizado); el CSV opcional viaja en claro
solo con doble confirmación y restringido a CREDENTIAL/SECURE_NOTE.
