-- Fase 6 — Administración:
-- 1) MFA TOTP manual (F6-01): el secreto se guarda CIFRADO en reposo con una
--    clave de servidor derivada de BETTER_AUTH_SECRET (HKDF-SHA-256). El
--    servidor lo necesita para verificar el segundo factor en el login,
--    antes del desbloqueo; nunca viaja al cliente ni se guarda en claro
--    (DATABASE.md §1.1). El plugin oficial de better-auth lo almacena plano
--    y por eso se descarta.
-- 2) Preferencias de usuario (F6-07): tema, idioma y notificaciones.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "totpSecretEnc" TEXT;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "preferences" JSONB;
