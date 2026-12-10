// Esquemas Zod compartidos cliente/servidor (A3, SEC-13).
import { z } from "zod";
import { envelopeSchema } from "@/modules/crypto/envelope";

export const setupRequestSchema = z.object({
  vaultId: z.string().uuid(),
  email: z.string().email().max(320),
  accountPassword: z.string().min(10).max(128),
  displayName: z.string().min(1).max(120).default("Propietario"),
  locale: z.enum(["es", "en"]).default("es"),
  passwordKey: z.object({
    keyId: z.string().regex(/^[0-9a-f]{16}$/),
    wrapped: envelopeSchema,
  }),
  recoveryKey: z.object({
    keyId: z.string().regex(/^[0-9a-f]{16}$/),
    wrapped: envelopeSchema,
  }),
});

export type SetupRequest = z.infer<typeof setupRequestSchema>;

export const rotatePasswordSchema = z.object({
  wrapped: envelopeSchema,
});

export const clientAuditEventSchema = z.object({
  action: z.enum([
    "VAULT_UNLOCK",
    "VAULT_LOCK",
    "SECRET_REVEALED",
    "SECRET_COPIED",
    "BREACH_CHECK",
    "ENV_IMPORT",
    "ENV_EXPORT",
    "VAULT_EXPORT",
    "VAULT_IMPORT",
    "SETTINGS_CHANGE",
  ]),
  meta: z.record(z.string(), z.string().max(64)).optional(),
});

export type ClientAuditEvent = z.infer<typeof clientAuditEventSchema>;

// ─── F2: items, categorías, carpetas y etiquetas ─────────────────────────────

export const itemTypeSchema = z.enum([
  "CREDENTIAL",
  "API_KEY",
  "TOKEN",
  "TECH_CREDENTIAL",
  "SSH_KEY",
  "SECURE_NOTE",
]);

export const createItemSchema = z.object({
  id: z.string().uuid(),
  itemType: itemTypeSchema,
  titleEnc: envelopeSchema,
  payloadEnc: envelopeSchema,
  favorite: z.boolean().default(false),
  categoryId: z.string().min(1).max(40).nullable().optional(),
  folderId: z.string().min(1).max(40).nullable().optional(),
  // F4-05: enlace secreto ↔ proyecto (FK real a Project, F4 puente de F5-01).
  projectId: z.string().min(1).max(40).nullable().optional(),
  tagIds: z.array(z.string().min(1).max(40)).max(20).default([]),
  expiresAt: z.string().datetime().nullable().optional(),
  lastPasswordChange: z.string().datetime().nullable().optional(),
});

export const updateItemSchema = createItemSchema.omit({ id: true, itemType: true });

export const restoreVersionSchema = z.object({
  versionId: z.string().min(1).max(40),
});

export const createNamedCollectionSchema = z.object({
  id: z.string().uuid(),
  nameEnc: envelopeSchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
});

export const renameNamedCollectionSchema = z.object({
  nameEnc: envelopeSchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
});

// ─── Fase 5 — Environment Manager ────────────────────────────────────────────

const optionalEnvelope = envelopeSchema.nullable().optional();

/** §10.1 — campos del proyecto. Todos los textos viajan cifrados. */
export const projectExtraSchema = z.object({
  descriptionEnc: optionalEnvelope,
  repoUrlEnc: optionalEnvelope,
  techStackEnc: optionalEnvelope,
  pathEnc: optionalEnvelope,
  notesEnc: optionalEnvelope,
});

export const updateProjectSchema = projectExtraSchema.extend({
  nameEnc: optionalEnvelope,
});

export const createEnvironmentSchema = z.object({
  id: z.string().uuid(),
  envType: z.enum(["LOCAL", "DEVELOPMENT", "TESTING", "STAGING", "PRODUCTION", "CUSTOM"]),
  customNameEnc: optionalEnvelope,
});

export const updateEnvironmentSchema = z.object({
  customNameEnc: optionalEnvelope,
});

export const createEnvVarSchema = z.object({
  id: z.string().uuid(),
  nameEnc: envelopeSchema,
  valueEnc: envelopeSchema,
  descriptionEnc: optionalEnvelope,
  varType: z.enum(["STRING", "NUMBER", "BOOLEAN", "JSON", "MULTI_LINE", "URL"]).default("STRING"),
  classification: z.enum(["SECRET", "PUBLIC_CONFIG", "INTERNAL_CONFIG", "OPTIONAL"]).default("SECRET"),
  required: z.boolean().default(false),
});

export const updateEnvVarSchema = z.object({
  nameEnc: optionalEnvelope,
  valueEnc: optionalEnvelope,
  descriptionEnc: optionalEnvelope,
  varType: z.enum(["STRING", "NUMBER", "BOOLEAN", "JSON", "MULTI_LINE", "URL"]).optional(),
  classification: z.enum(["SECRET", "PUBLIC_CONFIG", "INTERNAL_CONFIG", "OPTIONAL"]).optional(),
  required: z.boolean().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export const restoreEnvVarVersionSchema = z.object({
  versionId: z.string().min(1).max(40),
});

/** Contraseñas maestras: política mínima de SECURITY.md (T5): ≥ 12 caracteres. */
export const masterPasswordSchema = z.string().min(12).max(128);

export const validateMasterPasswordStrength = (password: string): boolean => {
  // zxcvbn-ts llega en Fase 3 (F3-01); F1 aplica heurísticas honestas mínimas.
  const distinct = new Set(password).size;
  return password.length >= 12 && distinct >= 8;
};

// ─── Fase 6 — Administración ─────────────────────────────────────────────────

export const loginRequestSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(10).max(128),
  totpCode: z.string().regex(/^\d{6}$/).max(9).optional(),
});

export const totpVerifySchema = z.object({
  code: z.string().regex(/^\d{6}$/),
});

export const vaultSettingsSchema = z.object({
  autoLockMinutes: z.number().int().min(1).max(240).optional(),
  clipboardSeconds: z.number().int().min(5).max(300).optional(),
});

export const preferencesSchema = z.object({
  theme: z.enum(["system", "light", "dark"]).optional(),
  locale: z.enum(["es", "en"]).optional(),
  notifications: z.boolean().optional(),
});

export const deviceUpdateSchema = z.object({
  trusted: z.boolean(),
});

export const backupRecordSchema = z.object({
  formatVersion: z.string().min(1).max(20),
  itemCount: z.number().int().min(0).max(100000),
  byteSize: z.number().int().min(0).max(100 * 1024 * 1024),
  checksum: z.string().length(64),
});
