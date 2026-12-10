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
  action: z.enum(["VAULT_UNLOCK", "VAULT_LOCK", "SECRET_REVEALED", "SECRET_COPIED"]),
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

/** Contraseñas maestras: política mínima de SECURITY.md (T5): ≥ 12 caracteres. */
export const masterPasswordSchema = z.string().min(12).max(128);

export const validateMasterPasswordStrength = (password: string): boolean => {
  // zxcvbn-ts llega en Fase 3 (F3-01); F1 aplica heurísticas honestas mínimas.
  const distinct = new Set(password).size;
  return password.length >= 12 && distinct >= 8;
};
