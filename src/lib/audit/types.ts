// Acciones de auditoría — F1-09. El registro contiene HECHOS, jamás contenido
// de secretos (SEC-08): los campos de texto libre están prohibidos en meta.
export const AUDIT_ACTIONS = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILURE",
  "LOCKOUT",
  "DEVICE_NEW",
  "MASTER_PASSWORD_CHANGE",
  "RECOVERY_USED",
  "RECOVERY_REGENERATED",
  "VAULT_LOCK",
  "VAULT_UNLOCK",
  "SETUP_COMPLETED",
  "ITEM_CREATE",
  "ITEM_UPDATE",
  "ITEM_DELETE",
  "ITEM_RESTORE",
  "ITEM_VERSION_RESTORE",
  "SECRET_REVEALED",
  "SECRET_COPIED",
  "ENV_IMPORT",
  "ENV_EXPORT",
  "PROJECT_CREATE",
  "PROJECT_UPDATE",
  "PROJECT_DELETE",
  "ENV_CREATE",
  "ENV_UPDATE",
  "ENV_DELETE",
  "ENVVAR_CREATE",
  "ENVVAR_UPDATE",
  "ENVVAR_DELETE",
  "ENVVAR_RESTORE",
  "VAULT_EXPORT",
  "VAULT_IMPORT",
  "BACKUP_CREATE",
  "BACKUP_RESTORE",
  "SETTINGS_CHANGE",
  "SESSION_REVOKE",
  "KEY_ROTATE",
  "BREACH_CHECK",
] as const;

export type AuditActionName = (typeof AUDIT_ACTIONS)[number];

/** Acciones que el cliente puede reportar (lista cerrada; todo lo demás se
 * emite solo desde el servidor). */
export const CLIENT_REPORTABLE_ACTIONS: readonly AuditActionName[] = [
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
];
