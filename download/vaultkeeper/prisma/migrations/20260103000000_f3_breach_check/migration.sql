-- Fase 3: acción de auditoría para comprobaciones de filtraciones (HIBP)
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'BREACH_CHECK';
