// F2-03/04 — Payloads por tipo de item (contrato cliente; el servidor nunca
// ve estos campos: viajan cifrados dentro del sobre v1).
import { z } from "zod";

export const ITEM_TYPES = [
  "CREDENTIAL",
  "API_KEY",
  "TOKEN",
  "TECH_CREDENTIAL",
  "SSH_KEY",
  "SECURE_NOTE",
] as const;

export type ItemType = (typeof ITEM_TYPES)[number];

export interface FieldSpec {
  key: string;
  /** Clave i18n del label: field.<key> */
  type: "text" | "password" | "textarea" | "url" | "number" | "select";
  /** Se oculta en el visor hasta revelar (y se audita su revelado). */
  sensitive: boolean;
  /** Solo para type "select": valores literales (labels vía i18n env.<v>). */
  options?: readonly string[];
}

/** Entornos estándar del encargo §9 (F4). La customización llega con F5. */
export const ENVIRONMENTS = ["PROD", "STAGING", "QA", "DEV", "LOCAL"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

const optField = (max: number) => z.string().max(max).optional();
const optEnv = z.enum(ENVIRONMENTS).optional();

export const payloadSchemas: Record<ItemType, z.ZodTypeAny> = {
  CREDENTIAL: z.object({
    username: z.string().max(320),
    password: z.string().max(512),
    url: z.string().max(2048),
    notes: z.string().max(5000),
  }),
  // F4-02: campos §9 (proveedor, proyecto→FK projectId del item, entorno,
  // permisos, expiración/rotación→metadata del item, scopes). Todos opcionales
  // para mantener retrocompatibilidad con los registros creados en F2.
  API_KEY: z.object({
    key: z.string().max(2048),
    service: z.string().max(120),
    baseUrl: z.string().max(2048),
    provider: optField(120),
    environment: optEnv,
    scopes: optField(500),
    notes: z.string().max(5000),
  }),
  TOKEN: z.object({
    token: z.string().max(2048),
    service: z.string().max(120),
    provider: optField(120),
    environment: optEnv,
    scopes: optField(500),
    notes: z.string().max(5000),
  }),
  TECH_CREDENTIAL: z.object({
    host: z.string().max(255),
    port: z.number().int().min(1).max(65535),
    user: z.string().max(120),
    password: z.string().max(512),
    provider: optField(120),
    environment: optEnv,
    permissions: optField(500),
    notes: z.string().max(5000),
  }),
  SSH_KEY: z.object({
    publicKey: z.string().max(4096),
    privateKey: z.string().max(16384),
    passphrase: z.string().max(512),
    environment: optEnv,
    permissions: optField(500),
    notes: z.string().max(5000),
  }),
  SECURE_NOTE: z.object({
    text: z.string().max(20000),
  }),
};

/** Especificación de campos para formularios y visor, por tipo. */
export const fieldSpecs: Record<ItemType, FieldSpec[]> = {
  CREDENTIAL: [
    { key: "username", type: "text", sensitive: false },
    { key: "password", type: "password", sensitive: true },
    { key: "url", type: "url", sensitive: false },
    { key: "notes", type: "textarea", sensitive: false },
  ],
  API_KEY: [
    { key: "service", type: "text", sensitive: false },
    { key: "provider", type: "text", sensitive: false },
    { key: "baseUrl", type: "url", sensitive: false },
    { key: "environment", type: "select", sensitive: false, options: ENVIRONMENTS },
    { key: "scopes", type: "text", sensitive: false },
    { key: "key", type: "password", sensitive: true },
    { key: "notes", type: "textarea", sensitive: false },
  ],
  TOKEN: [
    { key: "service", type: "text", sensitive: false },
    { key: "provider", type: "text", sensitive: false },
    { key: "environment", type: "select", sensitive: false, options: ENVIRONMENTS },
    { key: "scopes", type: "text", sensitive: false },
    { key: "token", type: "password", sensitive: true },
    { key: "notes", type: "textarea", sensitive: false },
  ],
  TECH_CREDENTIAL: [
    { key: "host", type: "text", sensitive: false },
    { key: "port", type: "number", sensitive: false },
    { key: "user", type: "text", sensitive: false },
    { key: "provider", type: "text", sensitive: false },
    { key: "environment", type: "select", sensitive: false, options: ENVIRONMENTS },
    { key: "permissions", type: "text", sensitive: false },
    { key: "password", type: "password", sensitive: true },
    { key: "notes", type: "textarea", sensitive: false },
  ],
  SSH_KEY: [
    { key: "publicKey", type: "textarea", sensitive: false },
    { key: "privateKey", type: "textarea", sensitive: true },
    { key: "passphrase", type: "password", sensitive: true },
    { key: "environment", type: "select", sensitive: false, options: ENVIRONMENTS },
    { key: "permissions", type: "text", sensitive: false },
    { key: "notes", type: "textarea", sensitive: false },
  ],
  SECURE_NOTE: [{ key: "text", type: "textarea", sensitive: true }],
};

/** Campos tipo contraseña (para lastPasswordChange y métricas de edad). */
export const passwordFields: Record<ItemType, string | null> = {
  CREDENTIAL: "password",
  API_KEY: null,
  TOKEN: null,
  TECH_CREDENTIAL: "password",
  SSH_KEY: null,
  SECURE_NOTE: null,
};

/** Campo que porta el VALOR secreto analizable (F4: score, reutilizadas). */
export const secretValueFields: Record<ItemType, string | null> = {
  CREDENTIAL: "password",
  API_KEY: "key",
  TOKEN: "token",
  TECH_CREDENTIAL: "password",
  SSH_KEY: "passphrase",
  SECURE_NOTE: null,
};

export type ItemPayload = Record<string, string | number | undefined>;

export function defaultPayload(type: ItemType): ItemPayload {
  switch (type) {
    case "CREDENTIAL":
      return { username: "", password: "", url: "", notes: "" };
    // F7 — corrección (bug F2): `environment` es un ENUM opcional; empezar en
    // "" violaba el propio esquema y podía guardar items corruptos al
    // hidratar. `undefined` (clave ausente tras el parse) es el estado válido.
    case "API_KEY":
      return { service: "", provider: "", baseUrl: "", environment: undefined, scopes: "", key: "", notes: "" };
    case "TOKEN":
      return { token: "", service: "", provider: "", environment: undefined, scopes: "", notes: "" };
    case "TECH_CREDENTIAL":
      return { host: "", port: 22, user: "", password: "", provider: "", environment: undefined, permissions: "", notes: "" };
    case "SSH_KEY":
      return { publicKey: "", privateKey: "", passphrase: "", environment: undefined, permissions: "", notes: "" };
    case "SECURE_NOTE":
      return { text: "" };
  }
}

/** Valida y normaliza el payload descifrado. */
export function parsePayload(type: ItemType, raw: string): ItemPayload {
  const json: unknown = JSON.parse(raw);
  return payloadSchemas[type].parse(json) as ItemPayload;
}
