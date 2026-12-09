# VaultKeeper — Documento de Seguridad

| | |
|---|---|
| **Documento** | `docs/SECURITY.md` |
| **Fase** | 0 — Análisis y arquitectura |
| **Estado** | Propuesta para aprobación |
| **Fecha** | 2026-12-09 |
| **Relacionados** | [ARCHITECTURE.md](./ARCHITECTURE.md) · [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) · [DATABASE.md](./DATABASE.md) |

---

## 1. Objetivos de seguridad

En orden de prioridad:

1. **Confidencialidad del contenido de la bóveda** frente a cualquier atacante que no posea la contraseña maestra (o la clave de recuperación), incluido el propio servidor y un atacante con volcado completo de la base de datos.
2. **Integridad**: ningún registro cifrado puede ser sustituido, reordenado o revertido sin detección (AAD por registro + cadena de hashes en auditoría + etiquetas GCM).
3. **Disponibilidad razonable** para un servicio personal (una sola cuenta): el objetivo es evitar pérdida de datos y bloqueos accidentales, no resistir ataques DDoS masivos.
4. **Autenticidad de las operaciones**: toda acción sensible queda registrada con usuario, dispositivo y resultado, sin contenido de secretos.

## 2. Activos a proteger

| Activo | Valor para el atacante | Dónde vive | Protección |
|---|---|---|---|
| Contraseña maestra | Máximo (abre todo) | Solo memoria del navegador | Argon2id cliente, nunca sale del dispositivo, nunca persistida |
| Clave de datos (VDK) | Máximo (equivale a la maestra) | Memoria del navegador; envuelta en DB | AES-256-GCM envuelta por KEK derivada de la maestra |
| Clave de recuperación | Máximo | Mostrada 1 vez; papel/archivo offline del usuario | Nunca se almacena; solo su envoltura de la VDK |
| Contraseña de cuenta | Acceso a ciphertexts + sesión | Hash Argon2id en DB | Argon2id servidor, bloqueo progresivo, rate limit |
| Ciphertexts (items, variables, versiones) | Alto (todo el catálogo de secretos) | PostgreSQL | AES-256-GCM + AAD; inútiles sin la VDK |
| Tokens de sesión | Acceso como propietario | Cookie HttpOnly; hash en DB | `Secure; SameSite=Lax`, expiración, revocación, detección de dispositivo nuevo |
| Secretos TOTP de credenciales | Alto (2FA de cuentas terceras) | Ciphertext | Igual que el resto de la bóveda; códigos calculados en cliente |
| Registros de auditoría | Medio (reconocimiento) | PostgreSQL (append-only) | Cadena de hashes SHA-256; sin secretos |
| Copias de seguridad | Alto | Archivos offline del usuario | Cifradas con la VDK; formato versionado; nunca en el servidor |

## 3. Modelo de amenazas

Metodología: enumeración por atacante/vector (inspirada en STRIDE) con supuestos explícitos.

**Supuestos**: el dispositivo del propietario no está infectado durante el uso normal; TLS correcto end-to-end; el proveedor de hosting no es objetivo activo del propietario (con Zero-Knowledge su exposición se limita a metadatos); la contraseña maestra cumple la política mínima de fortaleza.

| ID | Atacante / vector | Amenaza | Impacto | Mitigaciones | Residual |
|----|---|---|---|---|---|
| T1 | Atacante con volcado de BD (brecha del proveedor) | Obtener secretos del ciphertext | Alto | AES-256-GCM; claves nunca en servidor; Argon2id 46 MiB dificulta fuerza bruta offline de la KEK | Solo metadatos expuestos (tipos, fechas); ver DATABASE.md §12 |
| T2 | Atacante en red | Interceptar credenciales/sesión | Alto | HTTPS+HSTS obligatorios; cookies `HttpOnly; Secure; SameSite=Lax`; la contraseña maestra nunca transita | — |
| T3 | Atacante con la contraseña de cuenta (phishing) | Autenticarse y leer ciphertexts | Alto | Bóveda sigue cifrada: necesita además la maestra; MFA TOTP opcional; alerta de nuevo dispositivo; revocación de sesiones | Puede destruir/bloquear datos cifrados (disponibilidad); detección vía auditoría |
| T4 | Fuerza bruta online en login | Adivinar contraseña de cuenta | Medio | Rate limiting por IP+usuario; retardo exponencial tras fallos; Argon2id costoso en servidor | — |
| T5 | Fuerza bruta offline sobre `VaultKey` | Adivinar contraseña maestra desde la clave envuelta | Alto | Argon2id (m=46 MiB, t=1, p=1, salt aleatorio); política de fortaleza mínima (zxcvbn ≥3 y ≥12 caracteres) + comprobación opcional HIBP al crearla | Débil si el usuario elige una maestra débil; mitigado en UX y por la clave de recuperación |
| T6 | XSS mientras la bóveda está desbloqueada | Exfiltrar memoria (items descifrados, VDK) | Crítico | CSP estricta con nonce y `strict-dynamic`; cero `dangerouslySetInnerHTML`; render seguro por defecto de React; auditoría de dependencias; autolock; sin servicios de terceros que carguen JS | **Riesgo residual asumido**: cualquier XSS con bóveda abierta compromete lo que esté en memoria (documentado también en el encargo §16) |
| T7 | Extensión de navegador maliciosa | Leer DOM/memoria del sitio | Alto | Fuera de control de la app; recomendación en UI de usar un perfil de navegador dedicado con extensiones mínimas | Aceptado; se documenta al usuario |
| T8 | Malware/robo del dispositivo | Keylogger, volcado de memoria, archivo de exportación | Crítico | Fuera de alcance técnico de una web app; autolock reduce ventana; exportaciones en claro requieren confirmación y se advierte dónde guardarlas | Aceptado; advertencias explícitas |
| T9 | Supply chain (paquete npm malicioso) | Código malicioso en cliente | Alto | Dependencias mínimas, lockfile comprometido, renovación supervisada, `npm audit` en CI, revisión de diffs al actualizar, sin CDNs de terceros (assets locales) | Aceptado; política en §6 |
| T10 | CSRF | Acciones autenticadas forzadas desde otro sitio | Medio | `SameSite=Lax` + token de verificación de origen en Server Actions (mecanismo nativo de Next.js) + verificación en servicios | — |
| T11 | Manipulación de auditoría | Borrar/modificar rastros | Medio | Cadena de hashes encadenados + endpoint de verificación; tabla sin UPDATE/DELETE en el rol de la app | Un atacante con acceso total a DB puede truncar la tabla, pero no falsificar sin romper la cadena |
| T12 | Sustitución de registros cifrados (swap/revert) | Intercambiar ciphertexts entre registros o restaurar versiones viejas | Medio | AAD que vincula cada sobre a `vaultId`, tipo de registro, id y versión; el swap rompe la etiqueta GCM | — |
| T13 | Fuga vía HIBP | Reconstruir contraseñas desde la consulta | Bajo | Solo 5 hex iniciales del SHA-1 (k-anonymity); sin identificadores; opcional y con aviso explícito de qué sale del dispositivo | — |
| T14 | Clickjacking / embedding | Engañar al usuario para acciones | Bajo | `Content-Security-Policy: frame-ancestors 'none'` + `X-Frame-Options: DENY` | — |
| T15 | Errores verbosos | Fuga de secretos en mensajes/logs de error | Medio | Manejador central de errores; respuestas genéricas al cliente; sanitizador de logs que elimina campos sensibles por nombre y por patrón | — |
| T16 | Portapapeles | Otro proceso lee el secreto copiado | Bajo | Autolimpieza a los 30 s (best-effort) + aviso de que no es garantía absoluta (requisito del encargo §13) | Aceptado |
| T17 | Bóveda propia usada como config de runtime | Secretos de VaultKeeper en VaultKeeper | Medio | Regla arquitectónica: los secretos de producción de la app viven solo en el entorno del servidor; prohibido `NEXT_PUBLIC_*` con valores sensibles (encargo §10.9) | — |

## 4. Principios de defensa aplicados

- **Superficie mínima**: sin registro público, sin endpoints de descubrimiento; la primera cuenta solo se crea desde `/setup` con la base de datos vacía (el endpoint se autodesactiva cuando existe el propietario).
- **No confiar en el frontend**: cada Route Handler / Server Action revalida sesión, entrada (Zod) y propiedad del recurso en el servicio de dominio.
- **Fail closed**: ante error de verificación (sesión, GCM, Zod) la operación se rechaza; nunca se devuelve contenido parcial.
- **Seguridad por defecto**: cifrado por defecto, secretos ocultos por defecto, exportación cifrada por defecto; las opciones inseguras (texto plano) requieren confirmación explícita.

## 5. Decisiones de seguridad

| ID | Decisión | Detalle y justificación |
|----|----------|------------------------|
| SEC-01 | **Dos contraseñas separadas** | La de cuenta (Argon2id en servidor, mejor-auth con hashing personalizado a Argon2id) autentica; la maestra (Argon2id en cliente) desenvelopa la VDK y jamás se envía, ni se guarda en ningún almacenamiento del navegador. Un volcado de la DB no revela la maestra; un compromised de la sesión no abre la bóveda. |
| SEC-02 | **Argon2id en ambos frentes** | Servidor (contraseña de cuenta) y cliente (maestra) con parámetros documentados: baseline `m=46 MiB, t=1, p=1` (configuración de referencia de OWASP Password Storage Cheat Sheet) con salt aleatorio de 128 bits por clave; migrable porque los parámetros se almacenan junto a cada clave envuelta (CRYPTOGRAPHY.md §10). |
| SEC-03 | **AES-256-GCM con AAD** | Cifrado autenticado por registro; el AAD enlaza sobre ↔ bóveda ↔ registro ↔ versión (anti T12). Nonce aleatorio de 96 bits por operación, nunca reutilizado con la misma clave (análisis en CRYPTOGRAPHY.md §10). |
| SEC-04 | **Cookies endurecidas** | Token de sesión de 256 bits; cookie `HttpOnly; Secure; SameSite=Lax`; en DB solo el hash SHA-256 del token; expiración 8 h por defecto y revocación por dispositivo. |
| SEC-05 | **CSP estricta con nonce** | `default-src 'self'`; `script-src 'self' 'nonce-…' 'strict-dynamic'` (requerido por el runtime de Next.js); `object-src 'none'`; `base-uri 'none'`; `frame-ancestors 'none'`; `img-src 'self' data:`; `connect-src 'self' https://api.pwnedpasswords.com`. Sin `unsafe-inline`. Cabeceras añadidas además: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` mínima, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` en producción. |
| SEC-06 | **Rate limiting y bloqueo progresivo** | Límites por IP+ruta (global) y estrictos en `/api/auth/*`: tras N fallos, retardo exponencial y bloqueo temporal por cuenta; todo intento fallido queda en auditoría (sin contraseñas). |
| SEC-07 | **Sesiones gestionadas en servidor** | Modelo Session/Device en DB (ver DATABASE.md §3): listado, revocación individual y global, alerta de dispositivo nuevo, cierre por inactividad. |
| SEC-08 | **Auditoría sin secretos** | Registro append-only con tipo de acción, objetivo (id, no contenido), dispositivo, resultado y timestamp; prohibición explícita de registrar contraseñas, valores de claves o tokens; sanitizador central de logs (`src/lib/security/sanitize.ts`) aplicado a `console`, logger y respuestas de error. |
| SEC-09 | **Cadena de hashes en auditoría** | `entryHash = SHA-256(prevHash ‖ canonical(entry))`; endpoint de verificación que recalcula la cadena; el rol de aplicación no tiene permisos UPDATE/DELETE sobre la tabla. |
| SEC-10 | **Autolock por inactividad** | 5 minutos por defecto (configurable 1–60); destruye la `CryptoKey` y vacía el store; el temporizador se reinicia con interacción real del usuario. |
| SEC-11 | **Portapapeles best-effort** | Autolimpieza a 30 s tras copiar; la UI comunica que es una medida de mejor esfuerzo, no una garantía (requisito §13). |
| SEC-12 | **Exportaciones controladas** | Cifrada (JSON cifrado con la VDK) por defecto; CSV/plano solo con confirmación explícita y advertencia; el servidor nunca recibe ni almacena exportaciones ni backups (ADR-08). |
| SEC-13 | **Validación Zod en 100 % de entradas** | Esquemas compartidos cliente/servidor; rechazo por defecto de propiedades no declaradas; límites de tamaño en payloads (protección ante abusos). |
| SEC-14 | **Protección SQLi** | Prisma parametriza todas las consultas; prohibido SQL crudo con interpolación; si algún día se usa `queryRaw`, será con parámetros y revisión obligatoria. |
| SEC-15 | **CSPRNG obligatorio** | `crypto.getRandomValues` con muestreo por rechazo; `Math.random()` prohibido por regla de ESLint; tests verifican distribución y ausencia de sesgo de módulo. |
| SEC-16 | **Separación de secretos de runtime** | Las variables de entorno de VaultKeeper en producción (DATABASE_URL, AUTH_SECRET…) viven en el entorno del servidor, fuera de la bóveda, del repositorio y de `NEXT_PUBLIC_*`; `.env.example` contiene solo nombres. |

## 6. Política de dependencias

1. **Minimización**: toda dependencia nueva requiere justificación escrita en el PR (qué aporta, mantenimiento, licencia, superficie).
2. **Verificación continua**: `npm audit` (y `pnpm audit` según gestor) en CI con umbral alto=error; renovaciones automatizadas (Renovate/Dependabot) revisadas antes de fusionar; lockfile versionado.
3. **Criptografía solo mantenida**: `hash-wasm`, Web Crypto nativa; prohibido copiar implementaciones de Stack Overflow.
4. **Revisión de diffs**: actualizaciones de librerías relacionadas con criptografía/UI se revisan con atención especial a código ofuscado o cambios de red.
5. **Cadencia**: revisión trimestral de versiones mayores y del estado de mantenimiento (último commit, issues abiertas).

## 7. Riesgos identificados y residuales (resumen ejecutivo)

| ID | Riesgo | Severidad | Mitigación aplicada | Riesgo residual honesto |
|----|--------|-----------|--------------------|------------------------|
| R1 | XSS con bóveda desbloqueada | Crítica | CSP+nonce, React seguro, auditoría de deps, autolock | **Existe**: JS malicioso en el origen puede leer memoria. Es inherente a toda web app; se mitiga, no se elimina |
| R2 | Contraseña maestra débil o perdida | Crítica | Política de fortaleza, Argon2id, clave de recuperación independiente | Si se pierden maestra y recuperación, los datos son irrecuperables (por diseño) |
| R3 | Compromiso del dispositivo | Crítica | Autolock, avisos, exportaciones confirmadas | Fuera de alcance técnico de la aplicación |
| R4 | Compromiso de dependencia | Alta | Política §6 | Residual propio de todo software moderno |
| R5 | Volcado de DB | Alta | Zero-Knowledge | Exposición limitada a metadatos (tipos, fechas, tamaños) |
| R6 | Phishing del login | Media | MFA opcional, alertas de dispositivo nuevo | El atacante obtiene sesión, no bóveda; puede causar daños de disponibilidad |
| R7 | Portapapeles observado | Baja | Autolimpieza best-effort | Aceptado con aviso al usuario |
| R8 | Integraciones futuras mal usadas | Media | Diseño con permisos mínimos y autorización explícita; sin implementación en v1 | Se re-evaluará en cada integración |

## 8. Prohibiciones técnicas vigentes (sección 16 del encargo, operacionalizadas)

1. Prohibido registrar secretos en logs — SEC-08, sanitizador central + revisión de PRs.
2. Prohibido enviar contraseñas a analítica — no se incluye ningún proveedor de analítica; CSP lo bloquearía igualmente.
3. Prohibido guardar claves criptográficas en localStorage/sessionStorage/IndexedDB — store solo en memoria; test e2e verifica que ningún almacenamiento persistente contiene material clave ni plaintext.
4. Prohibido incorporar secretos al repositorio — `.env.example` sin valores; hook pre-commit con detección de patrones (`gitleaks` o equivalente).
5. Prohibido devolver datos descifrados desde las API — los handlers solo transportan sobres; test de integración verifica la ausencia de plaintext en respuestas.
6. Prohibido exponer secretos en errores — manejador central con respuestas genéricas.
7. Prohibido `Math.random()` para secretos — SEC-15 (regla ESLint + tests).
8. Prohibido almacenar exportaciones en el servidor — ADR-08; no existe endpoint receptor.

## 9. Checklist de producción

- [ ] HTTPS válido + HSTS preload; redirección 80→443.
- [ ] Todas las cabeceras de SEC-05 verificadas en producción (script de comprobación en CI post-deploy).
- [ ] `DATABASE_URL` y `AUTH_SECRET` (≥32 bytes aleatorios) solo en el entorno del servidor.
- [ ] Postgres: conexión TLS, rol de aplicación sin UPDATE/DELETE sobre `SecurityAudit`, backups del proveedor habilitados.
- [ ] Rate limiting activo y bloqueo progresivo verificado con pruebas de integración.
- [ ] `/setup` deshabilitado con propietario existente (test e2e).
- [ ] Cadena de auditoría verificada tras el despliegue inicial.
- [ ] `next build` sin warnings de seguridad; `npm audit` limpio en umbrales acordados.
- [ ] Copia de seguridad cifrada inicial generada y guardada offline por el propietario; clave de recuperación impresa/guardada offline.
- [ ] Documentación actualizada (este documento + README) con la versión desplegada.

## 10. Qué NO cubre este documento

- Evaluación de host/RUNTIME del despliegue (OS, contenedor, red del proveedor): se tratará en la Fase 7 (endurecimiento y despliegue) con su propio checklist.
- Pruebas de intrusión: el plan de pruebas (DEVELOPMENT.md §4) cubre pruebas automatizadas de seguridad, no pentesting profesional.
