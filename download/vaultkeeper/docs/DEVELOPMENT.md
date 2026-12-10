# VaultKeeper — Plan de Desarrollo y Backlog

| | |
|---|---|
| **Documento** | `docs/DEVELOPMENT.md` |
| **Fase** | 0 — Análisis y arquitectura |
| **Estado** | Fase 0 completada; backlog propuesto para aprobación |
| **Fecha** | 2026-12-09 |
| **Relacionados** | [ARCHITECTURE.md](./ARCHITECTURE.md) · [SECURITY.md](./SECURITY.md) · [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) · [DATABASE.md](./DATABASE.md) |

---

## 1. Estrategia

El desarrollo avanza por **entregas funcionales** (sección 19 del encargo). Ninguna fase se considera cerrada sin frontend + backend + persistencia + validaciones + pruebas de sus historias (definición de hecho, §3). La Fase 1 tiene una **puerta criptográfica**: no se almacena ningún secreto real hasta que las pruebas C-01…C-10 (CRYPTOGRAPHY.md §14) pasen en CI.

| Fase | Nombre | Entregable funcional |
|---|---|---|
| 0 | Análisis y arquitectura | Los 5 documentos de `docs/` (este conjunto) |
| 1 | Fundamentos | App base + auth + motor criptográfico probado + creación/desbloqueo/recuperación de bóveda |
| 2 | Password Manager | Dashboard + Mi Bóveda CRUD + taxonomía + buscador + generador |
| 3 | Analyzer y Security Center | Analizador, simulador de ataques, HIBP, auditoría de bóveda, alertas |
| 4 | Secrets Manager | API keys, tokens, credenciales técnicas, SSH, notas, versiones/rotaciones |
| 5 | Environment Manager | Proyectos, entornos, variables, import/export `.env`, comparación, historial |
| 6 | Administración | Configuración, MFA, sesiones/dispositivos, import/export general, backups, auditoría completa |
| 7 | Endurecimiento y despliegue | Pruebas finales, revisión de seguridad, Docker, config producción |

## 2. Backlog detallado

Convención: `F<n>-<nn>`. Las dependencias se indican solo cuando no son evidentes por orden. Los criterios de aceptación son verificables (test manual o automatizado).

### Fase 1 — Fundamentos (puerta criptográfica)

| ID | Tarea | Criterio de aceptación |
|----|-------|------------------------|
| F1-01 | Scaffolding Next.js (App Router, TS strict, Tailwind, ESLint, Prettier, rutas vacías) | `next build` limpio; CI con lint+typecheck |
| F1-02 | `docker-compose.yml` con PostgreSQL 16 + Prisma: schema de DATABASE.md §5, migración inicial | `prisma migrate deploy` reproducible en CI |
| F1-03 | Autenticación: better-auth con sesiones en DB, cookies endurecidas, rate limiting, bloqueo progresivo | Tests de integración: login ok / fallo / bloqueo / expiración / revocación (18.1) |
| F1-04 | Verificar hashing Argon2id configurable en better-auth; si no procede, aplicar plan B (Auth.js + node-argon2) | Registro en ADR-04 con resultado y parámetros usados |
| F1-05 | Motor criptográfico cliente (`modules/crypto`): envelope v1, Argon2id en Web Worker, AAD, CSPRNG | Tests C-01…C-05 y C-11 en Vitest (CRYPTOGRAPHY.md §14) |
| F1-06 | `/setup` de primer arranque: crea propietario + bóveda + VDK + claves envueltas + clave de recuperación (mostrada 1 vez) | C-06…C-07; `/setup` se desactiva con propietario existente (test e2e) |
| F1-07 | `/unlock`: bundle + desenvolver + descifrado por lotes + store en memoria + autolock | C-09, C-10; unlock con maestra errónea falla limpio |
| F1-08 | Flujo de recuperación y cambio de contraseña maestra | C-06, C-07 pasan en CI |
| F1-09 | Auditoría base: servicio append-only con cadena de hashes + eventos de login/unlock | Verificación de cadena con endpoint; sin secretos en `meta` |
| F1-10 | Documentación actualizada con parámetros finales medidos (benchmark Argon2id) | CRYPTOGRAPHY.md §10 actualizado |

### Fase 2 — Password Manager

| ID | Tarea | Criterio de aceptación |
|----|-------|------------------------|
| F2-01 | Layout `(dashboard)`: sidebar (8 secciones), VaultGate, tema oscuro/claro, i18n ES/EN, responsive | Navegación completa; sidebar colapsa en móvil |
| F2-02 | Dashboard: tarjetas estadísticas (10 indicadores del encargo §5) calculadas en cliente desde datos reales | Los números coinciden con los registros; sin datos ficticios |
| F2-03 | Dashboard: 4 gráficos Recharts (distribución, fortaleza, actividad, proyectos) + panel de recomendaciones dinámico | Gráficos reflejan datos; recomendaciones derivan de reglas reales |
| F2-04 | CRUD de credenciales (todos los campos del encargo §6) con modales, Zod y versionado automático | Crear/editar/eliminar genera SecretVersion; AAD correcto |
| F2-05 | Favoritos, buscador local, filtros, carpetas, etiquetas, detección de duplicados | Búsqueda por nombre/categoría/usuario/URL/etiqueta funciona tras unlock |
| F2-06 | Revelar/copiar/abrir URL con registro de auditoría (`SECRET_REVEALED`, `SECRET_COPIED`) + autolimpieza de portapapeles | Ningún secreto visible sin interacción explícita |
| F2-07 | Generador de contraseñas (aleatorio: 8–128, clases, exclusión de ambiguos, múltiple) con entropía mostrada | C-11 sin sesgo; guardar en bóveda con un clic |
| F2-08 | Generador de passphrases (palabras ES/EN, separador, capitalización, dígitos, símbolos) | Entropía = palabras × log2(N) mostrada; fuente del diccionario documentada |
| F2-09 | Categorías personalizadas + presembradas | Las 10 de sistema existen; creación de personalizadas cifradas |
| F2-10 | Estados: skeletons, vacíos, errores, confirmaciones destructivas | Revisión UX completa de las pantallas de la fase |

### Fase 3 — Analyzer y Security Center

| ID | Tarea | Criterio de aceptación |
|----|-------|------------------------|
| F3-01 | Analizador individual con zxcvbn-ts (local): fortaleza, patrones, repeticiones, secuencias, sustituciones, recomendaciones | La contraseña introducida no sale del cliente (test C-10 aplicado) |
| F3-02 | Simulador de ataques (5 modelos matemáticos) con parámetros configurables y aviso de aproximación | Fórmulas documentadas; sin ejecución de ataques reales |
| F3-03 | HIBP opcional k-anonymity con consentimiento explícito | Solo 5 hex del SHA-1 viajan (verificado por test de red); comparación local |
| F3-04 | Auditoría de bóveda: débiles, reutilizadas, similares, comprometidas, antiguas, sin MFA | Todas las comprobaciones en cliente; resultados coherentes con la bóveda |
| F3-05 | Centro de Seguridad v1: paneles de contraseñas/cuentas/secretos/app + alertas (advertencia TOTP en la misma bóveda incluida) | Indicadores de la encargo §11 presentes y calculados |
| F3-06 | Registro de alertas del encargo (login, fallos, dispositivo nuevo, cambio de maestra, lock/unlock, export/import, config, rotación) | Cada evento genera fila de auditoría con cadena correcta |

### Fase 4 — Secrets Manager

| ID | Tarea | Criterio de aceptación |
|----|-------|------------------------|
| F4-01 | Vistas de API Keys / Tokens / Credenciales técnicas / SSH / Notas sobre el modelo polimórfico | Cada tipo muestra sus campos específicos en el payload cifrado |
| F4-02 | Campos completos del encargo §9 (proveedor, proyecto, entorno, permisos, expiración, rotación, scopes) | Formularios validados con Zod por tipo |
| F4-03 | Copiar/mostrar/ocultar, búsqueda, filtros, historial de versiones por secreto | Igual que F2-06 aplicado a todos los tipos |
| F4-04 | Alertas de expiración y recordatorios de rotación (indicadores calculados en cliente) | Las fechas `expiresAt/rotatedAt` alimentan Dashboard y Centro de Seguridad |
| F4-05 | Enlace secreto ↔ proyecto (FK `projectId`) | Los gráficos «proyectos y secretos» incluyen estos registros |

### Fase 5 — Environment Manager

| ID | Tarea | Criterio de aceptación |
|----|-------|------------------------|
| F5-01 | CRUD de proyectos (campos §10.1) | Nombres y notas cifrados |
| F5-02 | Entornos (6 tipos + CUSTOM) por proyecto, sin compartición automática | Duplicar configuración exige confirmación y copia independiente |
| F5-03 | Editor de variables: tabla + vista editor, mostrar/ocultar, copiar, buscar, filtrar, ordenar, duplicados, obligatorias, descripciones | C-12 round-trip dotenv; multilínea y caracteres especiales íntegros |
| F5-04 | Import `.env`: parse local, vista previa, detección de duplicadas/vacías/inválidas/existentes/diferencias | No se ejecuta contenido ni interpola; sin subida al servidor |
| F5-05 | Export `.env`: selección de variables o entorno completo; completo vs plantilla; confirmación y advertencia | El servidor no recibe exportaciones; valores reales exigen unlock + confirmación |
| F5-06 | Comparación de entornos (presentes, exclusivas, diferentes, vacías, obligatorias ausentes) | Sin valores en claro por defecto; revelado explícito |
| F5-07 | Historial de variables: cambios, restauración, comparación, rotaciones | Restauración genera versión nueva; auditoría sin valores |
| F5-08 | Indicadores de seguridad `.env` (antiguos, sin descripción, duplicadas, expuestas, ausentes, rotación) | Sin afirmar compromiso por antigüedad (requisito §10.8) |

### Fase 6 — Administración

| ID | Tarea | Criterio de aceptación |
|----|-------|------------------------|
| F6-01 | Configuración: cuenta, cambio de credenciales de login, cambio de maestra, MFA TOTP, autolock, preferencias de bóveda/portapapeles | Todos los ajustes persisten y aplican de inmediato |
| F6-02 | Sesiones activas y dispositivos autorizados (listar, revocar, confiar) | Revocación invalida al instante (test) |
| F6-03 | Actividad: historial con filtros por fecha/acción/tipo, verificación de cadena | Los filtros funcionan; la verificación detecta manipulación simulada |
| F6-04 | Export/import bóveda: JSON cifrado (por defecto), CSV con confirmación, importación propia y CSV compatibles | C-10 aplica; import valida y reporta conflictos antes de aplicar |
| F6-05 | Backups: crear/descargar/restaurar/validar integridad con formato versionado | Restaurar en bóveda nueva reproduce los datos; checksum correcto |
| F6-06 | Clave de recuperación: regeneración con re-envoltura | C-07 completo |
| F6-07 | Personalización: tema, idioma, notificaciones | Preferencias persistidas por usuario |

### Fase 7 — Endurecimiento y despliegue

| ID | Tarea | Criterio de aceptación |
|----|-------|------------------------|
| F7-01 | Revisión de seguridad completa contra SECURITY.md §5/§8 (checklist firmado) | Sin pendientes abiertos |
| F7-02 | Suite e2e Playwright completa (auth, unlock, CRUD, export, .env, restauración) + suite Vitest en CI | CI verde; cobertura de módulos críticos ≥ 90 % |
| F7-03 | Dockerfile producción + compose con Postgres + guía de despliegue HTTPS/HSTS | Despliegue reproducible; cabeceras verificadas post-deploy |
| F7-04 | Revisión de dependencias y política §6 aplicada (audit, renovación) | `npm audit` sin altos |
| F7-05 | Optimización (bundle, worker, bundle de unlock) | Métricas documentadas |
| F7-06 | Documentación final (README, ARCHITECTURE/SECURITY/CRYPTOGRAPHY/DATABASE/DEVELOPMENT actualizados) | Documentos reflejan la versión desplegada |

## 3. Definición de «hecho» (por historia)

1. Frontend funcional con estados de carga/errores/vacíos y confirmaciones para acciones destructivas.
2. Backend (Route Handler y/o Server Action) con validación Zod y autorización en el servicio.
3. Persistencia en PostgreSQL con migración versionada.
4. Pruebas correspondientes (unit/integración/e2e según la tabla §4) pasando en CI.
5. Eventos de auditoría emitidos; ningún secreto en logs ni en respuestas.
6. Documentación tocada si la decisión técnica cambió.

## 4. Estrategia de pruebas por fase

| Fase | Unit (Vitest) | Integración | E2E (Playwright) |
|---|---|---|---|
| 1 | Crypto C-01…C-05, C-11 | Auth (18.1), servicios + DB | setup, unlock, recuperación |
| 2 | Generador, duplicados | CRUD + versiones | flujo completo de credencial |
| 3 | zxcvbn wrapper, simulador | — | analizador, HIBP (mock de red) |
| 4 | — | versiones/rotación | ciclo de API key |
| 5 | dotenv codec (C-12), diff | proyectos/entornos/variables | import/export/comparar `.env` |
| 6 | backup codec | sesiones, backups | restauración de backup |
| 7 | — | suite completa | suite completa + humo post-deploy |

Pruebas transversales permanentes (18.5): ningún secreto en logs (sanitizador bajo test), APIs devuelven solo ciphertext, la maestra nunca viaja por la red (intercepción de peticiones), controles de authZ (401/403), CSP/CSRF/rate limit verificados. Todos los tests usan datos ficticios.

## 5. Riesgos del desarrollo

| Riesgo | Fase | Plan |
|---|---|---|
| better-auth no permite Argon2id como hashing de credenciales | 1 | Plan B ADR-04 (Auth.js + node-argon2 o hashing propio con la misma librería Argon2id); decisión documentada |
| Argon2id 46 MiB demasiado lento en dispositivos objetivo | 1 | Benchmark (F1-10) y ajuste documentado de parámetros (migrable por diseño) |
| Diccionarios ES/EN de passphrase con tamaño/fuente dudosa | 2 | Se fijan fuentes verificadas (estilo Diceware) y se documenta el tamaño exacto antes de UI |
| Tamaño del bundle de unlock con muchas variables | 5 | Trocear bundle por tipo si la medición lo justifica (DATABASE.md §7) |
| Alcance de integraciones (GitHub/Vercel) creciendo prematuramente | 5+ | Interfaces definidas, implementación prohibida hasta autorización explícita (ADR/encargo §10.9) |

## 6. Estado actual

- **Fase 0: completada** — arquitectura, modelo de amenazas, diseño criptográfico, modelo de datos y backlog entregados en `docs/`.
- **Fase 1: completada (código)** — F1-01…F1-09 implementados y verificados en entorno de desarrollo:
  - TypeScript estricto sin errores; `next build` de producción compila (13 rutas + middleware CSP).
  - **Puerta criptográfica superada**: 25/25 pruebas unitarias (C-01…C-05, C-04 nonces, C-06 re-envoltura, C-07 recuperación, C-11 sesgo CSPRNG + cadena de auditoría).
  - F1-04 resuelto por plan A: better-auth 1.7.30 permite `emailAndPassword.password.hash/verify` con Argon2id (hash-wasm).
  - Benchmark Argon2id (F1-10) documentado en CRYPTOGRAPHY.md §10.
  - **Pendiente del entorno del desarrollador** (este repositorio se verifica aquí sin Docker/PostgreSQL): pruebas de integración F1-03 contra Postgres real (`docker compose up -d && npm run db:migrate`), pruebas e2e Playwright C-09/C-10 (persistencia prohibida y maestra que nunca viaja) y el arranque manual de `/setup → /unlock`.
- **Fase 2: completada (código)** — F2-01…F2-10 implementados y verificados en entorno de desarrollo:
  - **F2-01** Layout: sidebar colapsable (preferencia en localStorage: solo UI, sin secretos) con las 8 secciones, autolock armado en el gate, i18n es/en completa (`src/i18n`) con selector en la barra lateral.
  - **F2-02** Dashboard: 10 indicadores en tiempo real + 4 gráficos Recharts (tipos, actividad 6 meses, top categorías, edad de contraseñas), todo calculado en el cliente desde el bundle descifrado.
  - **F2-03/04** CRUD de Mi Bóveda con los 6 tipos polimórficos, cifrado cliente (sobre v1 + AAD por registro), versionado server-side (snapshot del estado anterior en cada edición, con `titleEnc` añadido por migración 2) y papelera de 24 h con purga oportunista.
  - **F2-05/06** Listado con búsqueda local en memoria y filtros (tipo/categoría/carpeta/etiqueta/favoritos/papelera); visor seguro con campos enmascarados, revelar auditado y copiar con autolimpieza del portapapeles (SEC-11).
  - **F2-07** Historial: descifrado bajo demanda de versiones, diff campo a campo respecto al estado actual y restauración con snapshot previo (motivo RESTORE).
  - **F2-08** Generador de contraseñas: CSPRNG, garantía ≥1 carácter por conjunto, exclusión de ambiguos, entropía H = L·log2(|pool|) mostrada en vivo.
  - **F2-09** Generador de passphrases: diccionarios REALES vendidos y verificados por código — EN: EFF Large Wordlist (7776 palabras, CC-BY según eff.org/dice); ES: diceware de ulif/diceware (8192 palabras = 2^13, GPL-3.0 en el repositorio fuente — atribución completa en los JSON y en `scripts/build-dictionaries.mjs`). El script falla si el recuento deduplicado cae por debajo de 7776.
  - **F2-10** Categorías (10 de sistema protegidas + personalizadas cifradas) y carpetas: creación/renombrado cifrado en cliente y regla de no-vacío aplicada en servidor.
  - Verificación: tsc estricto OK, ESLint sin errores, **49/49 pruebas unitarias** (las 25 de la puerta criptográfica + generadores/passphrases/diff/métricas), `next build` compila (25 rutas).
- **Fase 3: completada (código)** — F3-01…F3-05 implementados y verificados en entorno de desarrollo:
  - **F3-01** Analizador zxcvbn-ts 100 % local (`src/modules/analyzer/zxcvbn.ts`): imports diferidos con code-splitting; diccionarios `passwords`+`diceware`+EN (`commonWords`, `firstnames`, `lastnames`, `wikipedia`) **más el diccionario español vendido (8192 palabras) como diccionario adicional `es_diceware`** — decisión documentada: `@zxcvbn-ts/language-es` no existe en el registro. Sin paquete de traducciones: zxcvbn devuelve claves crudas que se resuelven con la i18n propia (16 avisos + 14 sugerencias mapeados a es/en). Integrado en el visor de cada registro con contraseña («Analizar seguridad») y en la página Analizador (por registro y manual).
  - **F3-02** Simulador educativo de ataques: los 4 escenarios estándar de zxcvbn (en línea con/sin límite, hash lento/rápido fuera de línea) sobre la contraseña analizada y sobre búsqueda exhaustiva paramétrica (alfabeto × longitud), con disclaimers honestos (los atacantes reales usan diccionarios y reglas).
  - **F3-03** HIBP Pwned Passwords con k-anonymity (SEC-14): SHA-1 calculado en el cliente, SOLO viajan 5 caracteres del hex vía `/api/v1/security/pwned` (proxy autenticado, rate-limited 30/min, cabecera `Add-Padding`); el sufijo de 35 se compara localmente. Consentimiento explícito en la UI antes de la única conexión externa; auditoría `BREACH_CHECK` con hechos (comprobados/hallados — migración 3).
  - **F3-04** Página Analizador completa: análisis por registro, análisis manual, simulador y comprobación masiva de filtraciones.
  - **F3-05** 18 pruebas nuevas (hash/prefijo/parseo HIBP con spec de 35 hex, humanización de tiempos, fuerza bruta, zxcvbn con expectativas medidas y un guard que falla si el analizador llega a hacer `fetch`).
  - Verificación: tsc estricto OK, ESLint sin errores, **67/67 pruebas**, `next build` compila.
- **Fase 4: completada (código)** — F4-01…F4-05 implementados y verificados en entorno de desarrollo:
  - **F4-01/02** Secretos técnicos con campos §9 completos: `provider`, `environment` (PROD/STAGING/QA/DEV/LOCAL como select traducido), `permissions` y `scopes` en el payload cifrado de API_KEY/TOKEN/TECH_CREDENTIAL/SSH_KEY, con validación Zod por tipo y **retrocompatibilidad total** con los registros de F2 (todos los campos nuevos opcionales). Expiración (`expiresAt`) y rotación (`lastPasswordChange`) ya existían como metadata del item desde F0 — sin migración nueva.
  - **F4-03** Secrets Manager: página dedicada a los 5 tipos técnicos con búsqueda local (título/proveedor), filtros (tipo, entorno, proyecto, estado) y chips de estado (expirado / por expirar / rotación vencida) con enlaces a visor, edición e historial existentes.
  - **F4-04** Alertas y Centro de Seguridad: módulo puro `src/modules/security/alerts.ts` (expiración con ventana de 30 días, rotación a 90 días, reutilizadas por valor idéntico en memoria, viejos >90 días y score 0–100 con −5 por registro afectado). Página con score y desglose, secciones de alertas con enlaces y auditoría de configuración (autobloqueo y portapapeles). Las alertas alimentan también el Dashboard (2 tarjetas nuevas; «env» se retira hasta F5). La detección de débiles usa zxcvbn 100 % local.
  - **F4-05** Enlace secreto ↔ proyecto: la FK `projectId` ya existía en el esquema desde F0 — se hidrata en el bundle, se acepta en la validación de items (con pertenencia a la bóveda), se expone selector + creación inline cifrada en el formulario (API `/api/v1/projects` con AAD de colección «proj:» y regla de no-vacío al borrar) y el Dashboard estrena el gráfico «Secretos por proyecto». El CRUD completo de proyectos (§10.1) queda para F5-01.
  - 20 pruebas nuevas (límites de expiración/rotación, agrupación de reutilizadas que nunca expone el valor, suelo del score, retrocompatibilidad de payloads y validación de los campos §9).
  - Verificación: tsc estricto OK, ESLint sin errores, **87/87 pruebas**, `next build` compila (rutas nuevas `/api/v1/projects[+/[id]]`).
- **Fase 5: completada (código)** — F5-01…F5-08 implementados y verificados en entorno de desarrollo:
  - **F5-01** CRUD completo de proyectos §10.1: nombre, descripción, repo, stack, ruta y notas — cada campo viaja en su propio sobre v1 con AAD «proj:<id>»; PATCH con actualización parcial; auditoría PROJECT_CREATE/UPDATE/DELETE.
  - **F5-02** Entornos por proyecto (LOCAL/DEVELOPMENT/TESTING/STAGING/PRODUCTION + CUSTOM con nombre cifrado, AAD «env:<id>»), unicidad por [proyecto, tipo, nombre] y **duplicar con confirmación que genera copias independientes** re-cifradas (sin compartición automática).
  - **F5-03** Editor y tabla de variables: nombre/valor SIEMPRE cifrados (incluso públicos), descripción, tipo (STRING/NUMBER/BOOLEAN/JSON/MULTI_LINE/URL), clasificación (SECRET/PUBLIC_CONFIG/INTERNAL_CONFIG/OPTIONAL), obligatoriedad, búsqueda/filtros/orden, duplicadas avisadas en vivo, mostrar/ocultar y copiar auditados con autolimpieza del portapapeles.
  - **F5-04** Import `.env` 100 % local (gate C-12): parseo sin ejecutar ni interpolar, vista previa con estados (nueva/existente igual/existente distinta/duplicada en archivo/vacía/inválida), creación cifrada por selección. El archivo jamás se sube al servidor.
  - **F5-05** Export `.env` en cliente: plantilla (solo nombres) o completo (valores reales con confirmación y advertencia explícita); ámbito de entorno completo o selección de la tabla; descarga por Blob — el servidor no recibe exportaciones (ADR-08) y se audita ENV_EXPORT.
  - **F5-06** Comparación de entornos: iguales, diferentes, exclusivas, valores vacíos y obligatorias ausentes (ambos sentidos) — nombres y estados, sin valores en claro por defecto, revelado explícito por fila.
  - **F5-07** Historial de variables: cada edición de contenido genera `SecretVersion` (parentType ENV_VARIABLE, snapshot JSON de sobres con el AAD de la variable); vista con campos cambiados y restauración que genera versión nueva (RESTORE) sin descifrar en servidor.
  - **F5-08** Indicadores de seguridad .env: antiguas (≥90 días sin cambios, informadas como hecho — nunca como compromiso, §10.8), sin descripción, duplicadas, posible mala clasificación (nombre que sugiere secreto sin ser SECRET), obligatorias ausentes entre entornos y recordatorio de rotación. El dashboard recupera la tarjeta de variables activas.
  - Migración 4: acciones de auditoría PROJECT_*/ENV_*/ENVVAR_* (+ ENV_UPDATE); los hechos se registran, jamás valores (DATABASE.md §1.4).
  - 19 pruebas nuevas: round-trip C-12 (comillas, escapes, multilínea, `=`, `#`, `${}`/`$()` literales), detección de duplicadas/vacías/inválidas, plantilla sin valores, estados de comparación sin filtrar valores y las 6 reglas de indicadores.
  - Verificación: tsc estricto OK, ESLint sin errores, **106/106 pruebas**, `next build` compila (rutas nuevas `/api/v1/environments[+/variables]`, `/api/v1/variables[+/restore-version]`, `/projects[+/[id]]`).
- **Fase 6: completada (código)** — F6-01…F6-07 implementados y verificados en entorno de desarrollo:
  - **F6-01** Configuración: cuenta (email y contraseña de login vía better-auth), cambio de maestra (re-envoltura de la misma VDK, sin re-cifrado), MFA **TOTP manual RFC 6238** (secreto cifrado en reposo con clave de servidor HKDF-SHA-256 sobre BETTER_AUTH_SECRET; el plugin oficial de better-auth se descartó porque almacena el secreto en claro — DATABASE.md §1.1), autolock y portapapeles con aplicación inmediata (VaultMeta del bundle alimenta el temporizador y la limpieza).
  - **F6-02** Dispositivos y sesiones: registro automático en el hook de sesión (fingerprint SHA-256 de UA, nombre cifrado con clave de servidor, DEVICE_NEW), listado, confiar/olvidar y revocación de sesión instantánea (sesiones en DB verificadas en cada petición).
  - **F6-03** Actividad con filtros por fecha/acción/tipo y verificación de cadena: `verifyStoredChain` puro detecta manipulación simulada (cambio de meta o eslabón eliminado) en pruebas unitarias; el endpoint `?verify=1` recalcula en servidor.
  - **F6-04** Export/import: JSON cifrado versionado (contraseña de backup DEDICADA con Argon2id + AES-GCM, sobre v1 con AAD «backup:v1» — C-10: la maestra jamás participa ni viaja) y CSV RFC 4180 con doble confirmación; import valida formato/checksum y presenta plan de conflictos (duplicadas por tipo+título normalizado, colecciones/entornos/variables nuevas) ANTES de aplicar, con remap de nombres→ids y creación cifrada registro a registro.
  - **F6-05** Backups: registro de metadatos en DB (versión, items, bytes, checksum SHA-256 del payload en claro), listado/borrado y marca `restoredAt` cuando el checksum coincide durante una restauración.
  - **F6-06** Regeneración de clave de recuperación con re-envoltura (flujo F1 `rotateRecoveryKey` + UI en Configuración; la clave se muestra una sola vez).
  - **F6-07** Personalización por usuario: tema (oscuro por defecto + claro con `data-theme`), idioma y notificaciones (las alertas de expiración/rotación del dashboard se ocultan si se desactivan); persistidas en `user.preferences`.
  - Login propio `POST /api/v1/auth/login`: verifica credenciales (Argon2id), exige TOTP si está activo (dos fases sin estado), crea la sesión vía better-auth (cookies/hooks estándar) y aplica bloqueo propio: 5 fallos/5 min → LOCKOUT auditado. El formulario de login integra el paso de código.
  - Migración 5: `user.totpSecretEnc` (secreto cifrado en reposo) y `user.preferences` (JSON de UI).
  - 21 pruebas nuevas: vectores RFC 6238/Base32/ventana ±1/URI otpauth (9) y backup round-trip/checksum anti-manipulación/formatos/plan de conflictos/CSV RFC 4180/cadena de auditoría con manipulación simulada (12).
  - Verificación: tsc estricto OK, ESLint sin errores, **127/127 pruebas**, `next build` compila (rutas nuevas `/api/v1/auth/login`, `/api/v1/account/[totp|preferences|devices]`, `/api/v1/backups[+/[id]]`, `/api/v1/vault/settings`).
- **Fase 7: completada** — Endurecimiento y despliegue:
  - **F7-01** Revisión de seguridad firmada en `docs/SECURITY-REVIEW.md`: checklist §9 completo (10/10 ítems con evidencia), 16 decisiones §5 y 8 prohibiciones §8 verificadas — **sin pendientes abiertos**. La revisión destapó y corrigió un bug real de F2 (`defaultPayload` iniciaba `environment: ""` violando el enum del esquema; los items sin tocar el select quedarían corruptos al hidratar).
  - **F7-02** Suite e2e Playwright (`tests/e2e/`, 4 specs + helpers con reset de BD por test): alta de propietario, login con fallo y bloqueo progresivo, **MFA TOTP completo** (activar con QR/secreto → login exige código → erróneo y correcto → desactivar; el código se calcula en la prueba con RFC 6238), desbloqueo correcto/incorrecto, **C-09** (storage sin material clave) y **C-10** (la maestra nunca aparece en ninguna petición interceptada), CRUD completo, export JSON cifrado versionado, import con plan de conflictos y round-trip `.env` (C-12). Cobertura de módulos críticos (`src/modules/**`, `src/lib/audit/**`, `src/lib/security/**`): **94,6 % statements / 96,2 % líneas / 96,2 % funciones / 89,8 % ramas** — puerta dura ≥90 % (≥80 % ramas) en CI con `npm run test:coverage`.
  - **F7-03** `Dockerfile` multi-stage (usuario no privilegiado, healthcheck), `docker-compose.yml` con Postgres 16 + app, y `docs/DEPLOYMENT.md` (HTTPS/HSTS con Caddy, migraciones, verificación post-deploy). `scripts/check-headers.mjs` valida las cabeceras SEC-05 en CI contra el build de producción.
  - **F7-04** `npm audit`: **0 vulnerabilidades** — zod 3→4.6.7, vitest 2→5.1.2, fix prisma/@prisma/config y override de postcss para no saltar a Next 16; puerta `npm audit --audit-level=high` en CI.
  - **F7-05** Optimización: `qrcode` bajo demanda (first-load de /settings **31,9 → 22,9 kB, −28 %**). Métricas del build final: shared 103 kB; /login 105 kB; /setup 147 kB; /settings 191 kB; /vault 174 kB; /dashboard 289 kB.
  - **F7-06** Documentos actualizados: README, DEVELOPMENT (este), DEPLOYMENT, SECURITY-REVIEW, DATABASE (migración 5) y CRYPTOGRAPHY (clave de servidor TOTP + formato backup v1).
  - CI (`.github/workflows/ci.yml`): job `quality` (prisma validate, lint, typecheck, unit+cobertura con umbrales, `npm audit`) y job `e2e` (Postgres 16 real, migraciones, build, Playwright chromium, verificación de cabeceras, artefactos de fallo).
- **Estado final**: las 7 fases del encargo están implementadas y verificadas. Pendiente de entorno real: `npx prisma migrate deploy` y observar el job e2e de CI con Postgres (la suite está preparada para ello).
