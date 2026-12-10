"use client";

// F2-10 — Gestión de categorías (renombrar/eliminar solo personalizadas) y
// carpetas, con regla de no-vacío mostrada al usuario.
import { useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { encryptToEnvelope } from "@/modules/crypto/keys";
import { aadForItem } from "@/modules/crypto/aad";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import { createCollection, updateCollection, deleteCollection } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export function CollectionsManager() {
  const { t } = useI18n();
  const meta = useVaultStore((s) => s.meta);
  const dataKey = useVaultStore((s) => s.dataKey);
  const keyId = useVaultStore((s) => s.keyId);
  const categories = useVaultStore((s) => s.categories);
  const folders = useVaultStore((s) => s.folders);
  const refresh = useVaultStore((s) => s.refresh);

  const [newCategory, setNewCategory] = useState("");
  const [newFolder, setNewFolder] = useState("");
  const [renaming, setRenaming] = useState<{ kind: "categories" | "folders"; id: string; current: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function addCategory(): Promise<void> {
    const name = newCategory.trim();
    if (name === "" || meta === null || dataKey === null || keyId === null) return;
    setBusy(true);
    setError(null);
    try {
      const id = crypto.randomUUID();
      const aad = aadForItem({ vaultId: meta.vaultId, recordId: `cat:${id}` });
      const envelope = await encryptToEnvelope(dataKey, name, aad, keyId);
      await createCollection("categories", { id, nameEnc: serializeEnvelope(envelope) });
      setNewCategory("");
      await refresh();
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  }

  async function addFolder(): Promise<void> {
    const name = newFolder.trim();
    if (name === "" || meta === null || dataKey === null || keyId === null) return;
    setBusy(true);
    setError(null);
    try {
      const id = crypto.randomUUID();
      const aad = aadForItem({ vaultId: meta.vaultId, recordId: `folder:${id}` });
      const envelope = await encryptToEnvelope(dataKey, name, aad, keyId);
      await createCollection("folders", { id, nameEnc: serializeEnvelope(envelope) });
      setNewFolder("");
      await refresh();
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  }

  async function commitRename(): Promise<void> {
    const name = renameValue.trim();
    if (renaming === null || name === "" || meta === null || dataKey === null || keyId === null) return;
    setBusy(true);
    setError(null);
    try {
      const aad = aadForItem({
        vaultId: meta.vaultId,
        recordId: `${renaming.kind === "categories" ? "cat" : "folder"}:${renaming.id}`,
      });
      const envelope = await encryptToEnvelope(dataKey, name, aad, keyId);
      await updateCollection(renaming.kind, renaming.id, { nameEnc: serializeEnvelope(envelope) });
      setRenaming(null);
      await refresh();
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(kind: "categories" | "folders", id: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await deleteCollection(kind, id);
      await refresh();
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  }

  function messageFor(err: unknown): string {
    const code = (err as { code?: string }).code;
    if (code === "IN_USE") return t("vault.deleteBlocked");
    if (code === "SYSTEM_CATEGORY") return t("vault.systemLocked");
    return t("errors.generic");
  }

  return (
    <section className="vk-panel rounded-xl p-4">
      <h3 className="mb-3 text-sm font-semibold">{t("vault.collections")}</h3>
      {error !== null && <p className="vk-danger mb-2 text-sm">{error}</p>}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="vk-muted text-xs">{t("field.category")}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2">
                {renaming !== null && renaming.kind === "categories" && renaming.id === c.id ? (
                  <input className="vk-input" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus />
                ) : (
                  <span className="truncate">
                    {c.systemKey !== null ? t(`cat.${c.systemKey}`) : c.name}
                    {c.systemKey !== null && <span className="vk-muted ml-1 text-[10px]">(sistema)</span>}
                  </span>
                )}
                {c.systemKey === null && renaming !== null && renaming.kind === "categories" && renaming.id === c.id ? (
                  <span className="flex gap-1">
                    <button type="button" className="vk-btn-primary px-2 py-1 text-xs" disabled={busy} onClick={() => void commitRename()}>
                      ✓
                    </button>
                    <button type="button" className="vk-muted rounded p-1" onClick={() => setRenaming(null)}>
                      <X size={14} />
                    </button>
                  </span>
                ) : c.systemKey === null ? (
                  <span className="flex gap-1">
                    <button
                      type="button"
                      aria-label={t("vault.rename")}
                      className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                      onClick={() => {
                        setRenaming({ kind: "categories", id: c.id, current: c.name ?? "" });
                        setRenameValue(c.name ?? "");
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={t("common.delete")}
                      className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                      onClick={() => void remove("categories", c.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <input
              className="vk-input"
              placeholder={t("vault.newCategory")}
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
            />
            <button type="button" className="vk-btn-primary whitespace-nowrap" disabled={busy} onClick={() => void addCategory()}>
              +
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className="vk-muted text-xs">{t("field.folder")}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {folders.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2">
                {renaming !== null && renaming.id === f.id ? (
                  <input className="vk-input" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus />
                ) : (
                  <span className="truncate">{f.name}</span>
                )}
                <span className="flex gap-1">
                  {renaming !== null && renaming.id === f.id ? (
                    <>
                      <button type="button" className="vk-btn-primary px-2 py-1 text-xs" disabled={busy} onClick={() => void commitRename()}>
                        ✓
                      </button>
                      <button type="button" className="vk-muted rounded p-1" onClick={() => setRenaming(null)}>
                        <X size={14} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-label={t("vault.rename")}
                        className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                        onClick={() => {
                          setRenaming({ kind: "folders", id: f.id, current: f.name });
                          setRenameValue(f.name);
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={t("common.delete")}
                        className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                        onClick={() => void remove("folders", f.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <input
              className="vk-input"
              placeholder={t("vault.newFolder")}
              value={newFolder}
              onChange={(e) => setNewFolder(e.target.value)}
            />
            <button type="button" className="vk-btn-primary whitespace-nowrap" disabled={busy} onClick={() => void addFolder()}>
              +
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
