"use client";

// F2-04 — Formulario de creación/edición de registros. Todo se cifra EN el
// cliente (sobre v1 con AAD del registro); el servidor solo recibe ciphertext.
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { encryptToEnvelope } from "@/modules/crypto/keys";
import { aadForItem } from "@/modules/crypto/aad";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import {
  ITEM_TYPES,
  defaultPayload,
  fieldSpecs,
  passwordFields,
  payloadSchemas,
  type ItemType,
  type ItemPayload,
} from "@/modules/vault/item-payloads";
import { generatePassword, DEFAULT_PASSWORD_OPTIONS } from "@/modules/generator";
import { createItem, updateItem, createCollection } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

interface ItemFormProps {
  mode: "create" | "edit";
  itemId?: string;
  initialType?: ItemType;
}

export function ItemForm({ mode, itemId, initialType }: ItemFormProps) {
  const router = useRouter();
  const { t } = useI18n();
  const dataKey = useVaultStore((s) => s.dataKey);
  const keyId = useVaultStore((s) => s.keyId);
  const meta = useVaultStore((s) => s.meta);
  const items = useVaultStore((s) => s.items);
  const categories = useVaultStore((s) => s.categories);
  const folders = useVaultStore((s) => s.folders);
  const tags = useVaultStore((s) => s.tags);
  const projects = useVaultStore((s) => s.projects);
  const refresh = useVaultStore((s) => s.refresh);

  const existing = mode === "edit" && itemId !== undefined ? items.find((i) => i.id === itemId) : undefined;

  const [itemType, setItemType] = useState<ItemType>(initialType ?? "CREDENTIAL");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [payload, setPayload] = useState<ItemPayload>(existing?.payload ?? defaultPayload(initialType ?? "CREDENTIAL"));
  const [favorite, setFavorite] = useState(existing?.favorite ?? false);
  const [categoryId, setCategoryId] = useState<string>(existing?.categoryId ?? "");
  const [folderId, setFolderId] = useState<string>(existing?.folderId ?? "");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(existing?.tagIds ?? []);
  // F4-05: enlace secreto ↔ proyecto (FK real).
  const [projectId, setProjectId] = useState<string>(existing?.projectId ?? "");
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string>(
    existing?.expiresAt !== null && existing?.expiresAt !== undefined ? existing.expiresAt.toISOString().slice(0, 10) : "",
  );
  const [newTagName, setNewTagName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const specs = fieldSpecs[itemType];

  function setField(key: string, value: string | number): void {
    setPayload((prev) => ({ ...prev, [key]: value }));
  }

  /** Selects: el valor vacío elimina la clave (los enums §9 son opcionales). */
  function setEnumField(key: string, value: string): void {
    setPayload((prev) => {
      const next = { ...prev };
      if (value === "") delete next[key];
      else next[key] = value;
      return next;
    });
  }

  async function addProject(): Promise<void> {
    const name = newProjectName.trim();
    if (name === "" || dataKey === null || keyId === null || meta === null) return;
    const id = crypto.randomUUID();
    const aad = aadForItem({ vaultId: meta.vaultId, recordId: `proj:${id}` });
    const envelope = await encryptToEnvelope(dataKey, name, aad, keyId);
    await createCollection("projects", { id, nameEnc: serializeEnvelope(envelope) });
    setNewProjectName("");
    setCreatingProject(false);
    await refresh();
    setProjectId(id);
  }

  function generateInto(key: string): void {
    try {
      setField(key, generatePassword(DEFAULT_PASSWORD_OPTIONS));
    } catch {
      setError(t("gen.needSets"));
    }
  }

  async function addTag(): Promise<void> {
    const name = newTagName.trim();
    if (name === "" || dataKey === null || keyId === null || meta === null) return;
    const tagId = crypto.randomUUID();
    const aad = aadForItem({ vaultId: meta.vaultId, recordId: `tag:${tagId}` });
    const envelope = await encryptToEnvelope(dataKey, name, aad, keyId);
    await createCollection("tags", { id: tagId, nameEnc: serializeEnvelope(envelope) });
    setNewTagName("");
    await refresh();
    setSelectedTagIds((prev) => [...prev, tagId]);
  }

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setOkMessage(null);
    if (dataKey === null || keyId === null || meta === null) return;
    const trimmedTitle = title.trim();
    if (trimmedTitle === "") {
      setError(t("form.titleRequired"));
      return;
    }
    // Los selects §9 con valor vacío se eliminan: los enums son opcionales.
    const normalized: ItemPayload = { ...payload };
    if (normalized.environment === "") delete normalized.environment;
    const parsed = payloadSchemas[itemType].safeParse(normalized);
    if (!parsed.success) {
      setError(t("form.payloadInvalid"));
      return;
    }
    setBusy(true);
    try {
      const id = mode === "create" ? crypto.randomUUID() : (itemId as string);
      const aad = aadForItem({ vaultId: meta.vaultId, recordId: id });
      const titleEnc = await encryptToEnvelope(dataKey, trimmedTitle, aad, keyId);
      const payloadEnc = await encryptToEnvelope(dataKey, JSON.stringify(normalized), aad, keyId);

      // F2-06: rastreo de rotación — si el campo contraseña cambió, se fecha.
      const passwordField = passwordFields[itemType];
      let lastPasswordChange: string | null = existing?.lastPasswordChange?.toISOString() ?? null;
      if (passwordField !== null) {
        const changed =
          mode === "create" || String(existing?.payload[passwordField] ?? "") !== String(payload[passwordField]);
        if (changed) lastPasswordChange = new Date().toISOString();
      }

      const shared = {
        titleEnc: serializeEnvelope(titleEnc),
        payloadEnc: serializeEnvelope(payloadEnc),
        favorite,
        categoryId: categoryId === "" ? null : categoryId,
        folderId: folderId === "" ? null : folderId,
        projectId: projectId === "" ? null : projectId,
        tagIds: selectedTagIds,
        expiresAt: expiresAt === "" ? null : new Date(expiresAt).toISOString(),
        lastPasswordChange,
      };
      if (mode === "create") {
        await createItem({ id, itemType, ...shared });
        setOkMessage(t("form.created"));
      } else {
        await updateItem(id, shared);
        setOkMessage(t("form.updated"));
      }
      await refresh();
      router.push(`/vault/${id}`);
    } catch (err) {
      setError(err instanceof Error && err.message.includes("sesión") ? t("errors.sessionExpired") : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  const categoryLabel = (systemKey: string | null, name: string | null): string =>
    systemKey !== null ? t(`cat.${systemKey}`) : (name ?? "—");

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
      {mode === "create" ? (
        <label className="flex flex-col gap-1 text-sm">
          {t("form.typeSelect")}
          <select
            className="vk-input"
            value={itemType}
            onChange={(e) => {
              const next = e.target.value as ItemType;
              setItemType(next);
              setPayload(defaultPayload(next));
            }}
          >
            {ITEM_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`type.${type}`)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="vk-muted text-sm">
          {t(`type.${itemType}`)} · {t("form.typeFixed")}
        </p>
      )}

      <label className="flex flex-col gap-1 text-sm">
        {t("field.title")}
        <input className="vk-input" value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>

      {specs.map((spec) => (
        <label key={spec.key} className="flex flex-col gap-1 text-sm">
          <span>
            {t(`field.${spec.key}`)}{" "}
            {spec.sensitive && <span className="vk-muted text-xs">({t("common.reveal")} / {t("common.hide")})</span>}
          </span>
          {spec.type === "textarea" ? (
            <textarea
              className="vk-input min-h-24 font-mono text-xs"
              value={String(payload[spec.key] ?? "")}
              onChange={(e) => setField(spec.key, e.target.value)}
            />
          ) : spec.type === "select" ? (
            <select
              className="vk-input"
              value={String(payload[spec.key] ?? "")}
              onChange={(e) => setEnumField(spec.key, e.target.value)}
            >
              <option value="">—</option>
              {(spec.options ?? []).map((option) => (
                <option key={option} value={option}>
                  {t(`env.${option}`)}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex gap-2">
              <input
                className="vk-input"
                type={spec.type === "number" ? "number" : spec.type === "password" ? "password" : "text"}
                value={String(payload[spec.key] ?? "")}
                onChange={(e) =>
                  setField(spec.key, spec.type === "number" ? Number(e.target.value) : e.target.value)
                }
              />
              {passwordFields[itemType] === spec.key && (
                <button type="button" className="vk-btn-primary whitespace-nowrap text-sm" onClick={() => generateInto(spec.key)}>
                  {t("form.useGenerator")}
                </button>
              )}
            </div>
          )}
        </label>
      ))}

      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          {t("field.category")}
          <select className="vk-input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t("vault.filter.all")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c.systemKey, c.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("field.folder")}
          <select className="vk-input" value={folderId} onChange={(e) => setFolderId(e.target.value)}>
            <option value="">{t("vault.filter.all")}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        {/* F4-05: enlace secreto ↔ proyecto */}
        <label className="flex flex-col gap-1 text-sm">
          {t("field.project")} <span className="vk-muted text-xs">({t("common.optional")})</span>
          <select className="vk-input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">—</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {creatingProject ? (
          <div className="flex gap-2">
            <input
              className="vk-input"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder={t("project.newName")}
            />
            <button type="button" className="vk-btn-primary whitespace-nowrap text-sm" disabled={newProjectName.trim() === ""} onClick={() => void addProject()}>
              {t("common.save")}
            </button>
            <button type="button" className="vk-btn-ghost whitespace-nowrap text-sm" onClick={() => setCreatingProject(false)}>
              {t("common.cancel")}
            </button>
          </div>
        ) : (
          <button type="button" className="vk-btn-ghost text-sm" onClick={() => setCreatingProject(true)}>
            {t("project.create")}
          </button>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
          {t("field.favorite")}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("field.expiresAt")} <span className="vk-muted text-xs">({t("common.optional")})</span>
          <input className="vk-input" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1">{t("field.tags")}</legend>
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <label key={tag.id} className={`rounded-full px-3 py-1 ${selectedTagIds.includes(tag.id) ? "bg-[var(--vk-primary)] text-white" : "vk-muted bg-[var(--vk-surface)]"}`}>
              <input
                type="checkbox"
                className="hidden"
                checked={selectedTagIds.includes(tag.id)}
                onChange={() =>
                  setSelectedTagIds((prev) =>
                    prev.includes(tag.id) ? prev.filter((id) => id !== tag.id) : [...prev, tag.id],
                  )
                }
              />
              {tag.name}
            </label>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            className="vk-input"
            placeholder={t("field.tags")}
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
          />
          <button type="button" className="vk-btn-primary whitespace-nowrap" onClick={() => void addTag()}>
            + {t("field.tags")}
          </button>
        </div>
      </fieldset>

      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      {okMessage !== null && <p className="text-sm text-[var(--vk-success)]">{okMessage}</p>}

      <div className="flex gap-3">
        <button className="vk-btn-primary" type="submit" disabled={busy}>
          {busy ? t("common.loading") : mode === "create" ? t("common.create") : t("common.save")}
        </button>
        <Link href={mode === "edit" && itemId !== undefined ? `/vault/${itemId}` : "/vault"} className="vk-muted self-center text-sm underline">
          {t("common.cancel")}
        </Link>
      </div>
    </form>
  );
}
