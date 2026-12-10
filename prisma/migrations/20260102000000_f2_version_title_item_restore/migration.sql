-- Fase 2: snapshot del título en versiones + acción de auditoría ITEM_RESTORE
ALTER TABLE "SecretVersion" ADD COLUMN IF NOT EXISTS "titleEnc" TEXT;
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ITEM_RESTORE';
