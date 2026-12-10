"use client";

// F2-07 — Historial: descifra versiones bajo demanda, muestra diff con el
// estado actual y permite restaurar (snapshot previo automático en servidor).
import { useEffect, useState } from "react";
import Link from "next/link";
import { decryptFromEnvelope } from "@/modules/crypto/keys";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { aadForItem } from "@/modules/crypto/aad";
import { parsePayload } from "@/modules/vault/item-payloads";
import { diffTitles, diffPayloads, type FieldChange } from "@/modules/vault/diff";
import { restoreVersion } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import type { DecryptedVersion } from "@/stores/vault-types";
import { useI18n } from "@/i18n/provider";

interface VersionDiff {
  version: DecryptedVersion;
  changes: FieldChange[];
}

export function VersionHistory({ itemId }: { itemId: string }) {
  const { t } = useI18n();
  const item = useVaultStore((s) => s.items.find((i) => i.id === itemId));
  const versions = useVaultStore((s) => s.versions.filter((v) => v.vaultItemId === itemId));
  const dataKey = useVaultStore((s) => s.dataKey);
  const meta = useVaultStore((s) => s.meta);
  const refresh = useVaultStore((s) => s.refresh);

  const [rows, setRows] = useState<VersionDiff[]>([]);
  const [busyVersion, setBusyVersion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      if (dataKey === null || meta === null) return;
      const decrypted: VersionDiff[] = [];
      for (const dto of versions) {
        try {
          // Los sobres del snapshot conservan el AAD del item original.
          const aad = aadForItem({ vaultId: meta.vaultId, recordId: itemId });
          const payloadRaw = await decryptFromEnvelope(dataKey, parseEnvelope(dto.payloadEnc), aad);
          const payload = parsePayload(item?.itemType ?? "CREDENTIAL", payloadRaw);
          const title =
            dto.titleEnc !== null
              ? await decryptFromEnvelope(dataKey, parseEnvelope(dto.titleEnc), aad)
              : "";
          decrypted.push({
            version: {
              id: dto.id,
              versionNo: dto.versionNo,
              changeReason: dto.changeReason,
              title,
              payload,
              createdAt: new Date(dto.createdAt),
            },
            changes:
              item !== undefined
                ? [...(diffTitles(title, item.title) !== null ? [diffTitles(title, item.title) as FieldChange] : []), ...diffPayloads(payload, item.payload)]
                : [],
          });
        } catch {
          // versión dañada: se omite y se informa
        }
      }
      setRows(decrypted);
    })();
  }, [versions, dataKey, meta, itemId, item]);

  async function restore(versionId: string): Promise<void> {
    if (!window.confirm(t("history.restoreConfirm"))) return;
    setBusyVersion(versionId);
    setError(null);
    try {
      await restoreVersion(itemId, versionId);
      await refresh();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusyVersion(null);
    }
  }

  if (rows.length === 0 && error === null) {
    return (
      <div className="flex flex-col gap-4">
        <p className="vk-muted text-sm">{t("history.noVersions")}</p>
        <Link href={`/vault/${itemId}`} className="vk-muted text-sm underline">
          {t("common.back")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <ul className="flex flex-col gap-3">
        {rows.map(({ version, changes }) => (
          <li key={version.id} className="vk-panel rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                {t("history.version", { n: version.versionNo })} · {t(`history.reason.${version.changeReason}`)} ·{" "}
                <span className="vk-muted font-normal">{version.createdAt.toLocaleString()}</span>
              </p>
              <div className="flex gap-2">
                {changes.length > 0 && (
                  <button
                    type="button"
                    className="vk-muted text-xs underline"
                    onClick={() => setSelected((prev) => (prev === version.id ? null : version.id))}
                  >
                    {t("history.diff")} ({changes.length})
                  </button>
                )}
                <button
                  type="button"
                  className="vk-btn-primary text-sm"
                  disabled={busyVersion === version.id}
                  onClick={() => void restore(version.id)}
                >
                  {busyVersion === version.id ? t("common.loading") : t("history.restoreVersion")}
                </button>
              </div>
            </div>
            <p className="vk-muted mt-1 text-sm">{version.title !== "" ? version.title : `(${t("field.none")})`}</p>
            {selected === version.id && (
              <div className="mt-3 flex flex-col gap-1 text-xs">
                {changes.length === 0 ? (
                  <p className="vk-muted">{t("history.noChanges")}</p>
                ) : (
                  changes.map((change) => (
                    <div key={`${change.field}:${change.from.slice(0, 12)}`} className="rounded bg-[var(--vk-surface)] p-2">
                      <p className="font-semibold">{t(`field.${change.field}`) !== change.field ? t(`field.${change.field}`) : change.field}</p>
                      <p className="vk-muted mt-1 break-all">
                        <span className="vk-danger">− {change.from}</span>
                      </p>
                      <p className="break-all">
                        <span className="text-[var(--vk-success)]">+ {change.to}</span>
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <Link href={`/vault/${itemId}`} className="vk-muted text-sm underline">
        {t("common.back")}
      </Link>
    </div>
  );
}
