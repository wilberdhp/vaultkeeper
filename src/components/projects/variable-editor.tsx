"use client";

// F5-03 — Editor de variables: nombre, valor (multilínea y caracteres
// especiales íntegros), tipo, clasificación, obligatoriedad y descripción.
// Todo se cifra EN el cliente con AAD «var:<id>»; duplicadas avisadas en vivo.
import { useMemo, useState } from "react";
import { aadForItem } from "@/modules/crypto/aad";
import { encryptToEnvelope } from "@/modules/crypto/keys";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import { createEnvVar, updateEnvVar } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { DecryptedEnvVar } from "@/stores/vault-types";

const VAR_TYPES = ["STRING", "NUMBER", "BOOLEAN", "JSON", "MULTI_LINE", "URL"] as const;
const CLASSIFICATIONS = ["SECRET", "PUBLIC_CONFIG", "INTERNAL_CONFIG", "OPTIONAL"] as const;

export interface VarDraft {
  name: string;
  value: string;
  description: string;
  varType: (typeof VAR_TYPES)[number];
  classification: (typeof CLASSIFICATIONS)[number];
  required: boolean;
}

interface VariableEditorProps {
  environmentId: string;
  editing: DecryptedEnvVar | undefined;
  /** El propio editor no se cierra: la página decide tras guardar. */
  onDone: () => void;
  onCancel: () => void;
}

export function VariableEditor({ environmentId, editing, onDone, onCancel }: VariableEditorProps) {
  const { t } = useI18n();
  const dataKey = useVaultStore((s) => s.dataKey);
  const keyId = useVaultStore((s) => s.keyId);
  const meta = useVaultStore((s) => s.meta);
  const envVars = useVaultStore((s) => s.envVars);
  const refresh = useVaultStore((s) => s.refresh);

  const [draft, setDraft] = useState<VarDraft>({
    name: editing?.name ?? "",
    value: editing?.value ?? "",
    description: editing?.description ?? "",
    varType: editing?.varType ?? "STRING",
    classification: editing?.classification ?? "SECRET",
    required: editing?.required ?? false,
  });
  const [showValue, setShowValue] = useState(editing === undefined && draft.classification !== "SECRET");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const duplicate = useMemo(() => {
    const name = draft.name.trim();
    if (name === "") return false;
    return envVars.some(
      (v) => v.environmentId === environmentId && v.status === "ACTIVE" && v.name === name && v.id !== editing?.id,
    );
  }, [draft.name, envVars, environmentId, editing?.id]);

  function set<K extends keyof VarDraft>(key: K, value: VarDraft[K]): void {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  async function envelopeFor(value: string, varId: string): Promise<string> {
    if (dataKey === null || keyId === null || meta === null) throw new Error("locked");
    const aad = aadForItem({ vaultId: meta.vaultId, recordId: `var:${varId}` });
    return serializeEnvelope(await encryptToEnvelope(dataKey, value, aad, keyId));
  }

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    if (dataKey === null || keyId === null || meta === null) return;
    if (draft.name.trim() === "") {
      setError(t("envmgr.nameRequired"));
      return;
    }
    setBusy(true);
    try {
      if (editing === undefined) {
        const id = crypto.randomUUID();
        await createEnvVar(environmentId, {
          id,
          nameEnc: await envelopeFor(draft.name.trim(), id),
          valueEnc: await envelopeFor(draft.value, id),
          ...(draft.description.trim() === "" ? {} : { descriptionEnc: await envelopeFor(draft.description, id) }),
          varType: draft.varType,
          classification: draft.classification,
          required: draft.required,
        });
      } else {
        const changed = {
          name: draft.name.trim() !== editing.name,
          value: draft.value !== editing.value,
          description: draft.description !== (editing.description ?? ""),
          meta: draft.varType !== editing.varType || draft.classification !== editing.classification || draft.required !== editing.required,
        };
        await updateEnvVar(editing.id, {
          ...(changed.name ? { nameEnc: await envelopeFor(draft.name.trim(), editing.id) } : {}),
          ...(changed.value ? { valueEnc: await envelopeFor(draft.value, editing.id) } : {}),
          ...(changed.description
            ? { descriptionEnc: draft.description.trim() === "" ? null : await envelopeFor(draft.description, editing.id) }
            : {}),
          ...(changed.meta ? { varType: draft.varType, classification: draft.classification, required: draft.required } : {}),
        });
      }
      await refresh();
      onDone();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3 rounded-xl bg-[var(--vk-surface)] p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          {t("envmgr.varName")}
          <input className="vk-input font-mono" value={draft.name} onChange={(e) => set("name", e.target.value)} required />
          {duplicate && <span className="text-xs text-[var(--vk-warning)]">{t("envmgr.duplicateInEnv")}</span>}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("envmgr.classification")}
          <select className="vk-input" value={draft.classification} onChange={(e) => set("classification", e.target.value as VarDraft["classification"])}>
            {CLASSIFICATIONS.map((c) => (
              <option key={c} value={c}>
                {t(`envmgr.class.${c}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="flex items-center justify-between">
          {t("envmgr.varValue")}
          <button type="button" className="vk-muted text-xs underline" onClick={() => setShowValue((prev) => !prev)}>
            {showValue ? t("common.hide") : t("common.reveal")}
          </button>
        </span>
        {draft.varType === "MULTI_LINE" || showValue ? (
          <textarea
            className="vk-input min-h-24 font-mono text-xs"
            value={draft.value}
            onChange={(e) => set("value", e.target.value)}
          />
        ) : (
          <input className="vk-input font-mono" type="password" value={draft.value} onChange={(e) => set("value", e.target.value)} />
        )}
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          {t("envmgr.varType")}
          <select className="vk-input" value={draft.varType} onChange={(e) => set("varType", e.target.value as VarDraft["varType"])}>
            {VAR_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`envmgr.type.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("envmgr.description")}
          <input className="vk-input" value={draft.description} onChange={(e) => set("description", e.target.value)} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={draft.required} onChange={(e) => set("required", e.target.checked)} />
        {t("envmgr.required")}
      </label>
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="vk-btn-primary text-sm" disabled={busy}>
          {t("common.save")}
        </button>
        <button type="button" className="vk-btn-ghost text-sm" onClick={onCancel} disabled={busy}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );
}
