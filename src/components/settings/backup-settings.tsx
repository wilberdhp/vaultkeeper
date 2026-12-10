"use client";

// F6-04/F6-05 — Export/Import de bóveda y backups. El JSON cifrado usa
// contraseña de backup DEDICADA (Argon2id + sobre v1, C-10: la maestra jamás
// participa ni viaja); el import planifica con conflictos ANTES de aplicar y
// valida el checksum. El CSV viaja en claro: exige confirmación explícita.
import { useEffect, useMemo, useState } from "react";
import { buildBackup, openBackup, BACKUP_VERSION, type BackupPayload, type BackupContainer } from "@/modules/backup/format";
import { planImport } from "@/modules/backup/merge";
import { csvRowToItem, exportCsv, parseCsv, payloadToCsvRows } from "@/modules/backup/csv";
import { aadForItem } from "@/modules/crypto/aad";
import { encryptToEnvelope } from "@/modules/crypto/keys";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import {
  createItem,
  createCollection,
  createEnvironment,
  createEnvVar,
  createBackupRecord,
  fetchBackups,
  deleteBackupRecord,
  markBackupRestored,
  reportVaultEvent,
  updateProject,
  type BackupRecordDto,
} from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export function BackupSettings() {
  const { t } = useI18n();
  const meta = useVaultStore((s) => s.meta);
  const dataKey = useVaultStore((s) => s.dataKey);
  const keyId = useVaultStore((s) => s.keyId);
  const items = useVaultStore((s) => s.items);
  const categories = useVaultStore((s) => s.categories);
  const folders = useVaultStore((s) => s.folders);
  const tags = useVaultStore((s) => s.tags);
  const projects = useVaultStore((s) => s.projects);
  const environments = useVaultStore((s) => s.environments);
  const envVars = useVaultStore((s) => s.envVars);
  const refresh = useVaultStore((s) => s.refresh);

  const [backupPassword, setBackupPassword] = useState("");
  const [importPassword, setImportPassword] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<{ payload: BackupPayload; duplicates: number; news: number } | null>(null);
  const [csvAck, setCsvAck] = useState(false);
  const [csvReport, setCsvReport] = useState<{ rows: number; invalid: number[] } | null>(null);
  const [records, setRecords] = useState<BackupRecordDto[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetchBackups()
      .then((response) => setRecords(response.backups))
      .catch(() => setRecords([]));
  }, []);

  async function envelopeFor(value: string, recordId: string): Promise<string> {
    if (dataKey === null || keyId === null || meta === null) throw new Error("locked");
    const aad = aadForItem({ vaultId: meta.vaultId, recordId });
    return serializeEnvelope(await encryptToEnvelope(dataKey, value, aad, keyId));
  }

  function currentPayload(): BackupPayload {
    const categoryNameOf = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;
    const folderNameOf = (id: string | null) => folders.find((f) => f.id === id)?.name ?? null;
    const projectNameOf = (id: string | null) => projects.find((p) => p.id === id)?.name ?? null;
    return {
      items: items
        .filter((item) => !item.deleted)
        .map((item) => ({
          itemType: item.itemType,
          title: item.title,
          payload: JSON.stringify(item.payload),
          favorite: item.favorite,
          tags: item.tagIds.map((tagId) => tags.find((tag) => tag.id === tagId)?.name ?? "").filter((name) => name !== ""),
          categoryName: categoryNameOf(item.categoryId),
          folderName: folderNameOf(item.folderId),
          projectName: projectNameOf(item.projectId),
        })),
      tags: tags.map((tag) => ({ name: tag.name, color: tag.color })),
      projects: projects.map((project) => ({
        name: project.name,
        description: project.description,
        repoUrl: project.repoUrl,
        techStack: project.techStack,
        path: project.path,
        notes: project.notes,
        environments: environments
          .filter((environment) => environment.projectId === project.id)
          .map((environment) => ({
            envType: environment.envType,
            customName: environment.customName,
            variables: envVars
              .filter((variable) => variable.environmentId === environment.id && variable.status === "ACTIVE")
              .map((variable) => ({
                name: variable.name,
                value: variable.value,
                description: variable.description,
                varType: variable.varType,
                classification: variable.classification,
                required: variable.required,
              })),
          })),
      })),
    };
  }

  async function handleExportJson(): Promise<void> {
    setErr(null);
    setMsg(null);
    if (backupPassword.length < 12) {
      setErr(t("settings.backupPasswordShort"));
      return;
    }
    setBusy(true);
    try {
      const payload = currentPayload();
      const container = await buildBackup(payload, backupPassword);
      const json = JSON.stringify(container, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `vaultkeeper-backup-${new Date().toISOString().slice(0, 10)}.vkbak`;
      anchor.click();
      URL.revokeObjectURL(url);
      await createBackupRecord({
        formatVersion: String(BACKUP_VERSION),
        itemCount: payload.items.length,
        byteSize: json.length,
        checksum: container.checksum,
      });
      const { backups } = await fetchBackups();
      setRecords(backups);
      reportVaultEvent("VAULT_EXPORT", { itemCount: String(payload.items.length), format: "json-encrypted" });
      setMsg(t("settings.backupExported"));
      setBackupPassword("");
    } catch {
      setErr(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handlePlanImport(): Promise<void> {
    setErr(null);
    setMsg(null);
    if (importFile === null || importPassword === "") {
      setErr(t("settings.importNeedFileAndPassword"));
      return;
    }
    setBusy(true);
    try {
      const raw = await importFile.text();
      const container = JSON.parse(raw) as BackupContainer;
      const opened = await openBackup(container, importPassword);
      if (!opened.ok) {
        setErr(t(`settings.backupOpen.${opened.reason}`));
        return;
      }
      const plan = planImport(opened.payload, {
        itemKeys: items.filter((item) => !item.deleted).map((item) => ({ itemType: item.itemType, title: item.title })),
        categoryNames: categories.map((category) => category.name ?? ""),
        folderNames: folders.map((folder) => folder.name),
        tagNames: tags.map((tag) => tag.name),
        projectNames: projects.map((project) => project.name),
        envKeys: environments.map((environment) => {
          const project = projects.find((p) => p.id === environment.projectId);
          return `${(project?.name ?? "").toLowerCase()}\u0000${environment.envType}\u0000${(environment.customName ?? "").toLowerCase()}`;
        }),
        varKeys: environments.flatMap((environment) => {
          const project = projects.find((p) => p.id === environment.projectId);
          const envKey = `${(project?.name ?? "").toLowerCase()}\u0000${environment.envType}\u0000${(environment.customName ?? "").toLowerCase()}`;
          return envVars
            .filter((variable) => variable.environmentId === environment.id && variable.status === "ACTIVE")
            .map((variable) => `${envKey}\u0000${variable.name.toLowerCase()}`);
        }),
      });
      setPlan({ payload: opened.payload, duplicates: plan.duplicateCount, news: plan.items.filter((entry) => !entry.duplicate).length });
      // Marcar el registro como restaurado si coincide el checksum.
      try {
        const { backups } = await fetchBackups();
        const record = backups.find((entry) => entry.checksum === container.checksum);
        if (record !== undefined) await markBackupRestored(record.id);
      } catch {
        // el marcado es best-effort
      }
      setImportPassword("");
    } catch {
      setErr(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyImport(): Promise<void> {
    if (plan === null || dataKey === null || keyId === null || meta === null) return;
    setBusy(true);
    setErr(null);
    try {
      const payload = plan.payload;
      // Remaps de nombres → ids (creando lo que falte).
      const categoryIds = new Map<string, string>();
      const folderIds = new Map<string, string>();
      const tagIds = new Map<string, string>();
      const projectIds = new Map<string, string>();
      const envIds = new Map<string, string>();

      for (const name of [...new Set(payload.items.map((entry) => entry.categoryName).filter((name): name is string => name !== null))]) {
        const existing = categories.find((category) => (category.name ?? "").toLowerCase() === name.toLowerCase());
        if (existing !== undefined) {
          categoryIds.set(name, existing.id);
        } else {
          const id = crypto.randomUUID();
          await createCollection("categories", { id, nameEnc: await envelopeFor(name, `cat:${id}`) });
          categoryIds.set(name, id);
        }
      }
      for (const name of [...new Set(payload.items.map((entry) => entry.folderName).filter((name): name is string => name !== null))]) {
        const existing = folders.find((folder) => folder.name.toLowerCase() === name.toLowerCase());
        if (existing !== undefined) {
          folderIds.set(name, existing.id);
        } else {
          const id = crypto.randomUUID();
          await createCollection("folders", { id, nameEnc: await envelopeFor(name, `folder:${id}`) });
          folderIds.set(name, id);
        }
      }
      for (const tag of payload.tags) {
        const existing = tags.find((entry) => entry.name.toLowerCase() === tag.name.toLowerCase());
        if (existing !== undefined) {
          tagIds.set(tag.name, existing.id);
        } else {
          const id = crypto.randomUUID();
          await createCollection("tags", { id, nameEnc: await envelopeFor(tag.name, `tag:${id}`), ...(tag.color !== null ? { color: tag.color } : {}) });
          tagIds.set(tag.name, id);
        }
      }
      for (const project of payload.projects) {
        const existing = projects.find((entry) => entry.name.toLowerCase() === project.name.toLowerCase());
        let projectId: string;
        if (existing !== undefined) {
          projectId = existing.id;
        } else {
          projectId = crypto.randomUUID();
          await createCollection("projects", { id: projectId, nameEnc: await envelopeFor(project.name, `proj:${projectId}`) });
          await updateProject(projectId, {
            descriptionEnc: project.description === null ? null : await envelopeFor(project.description, `proj:${projectId}`),
            repoUrlEnc: project.repoUrl === null ? null : await envelopeFor(project.repoUrl, `proj:${projectId}`),
            techStackEnc: project.techStack === null ? null : await envelopeFor(project.techStack, `proj:${projectId}`),
            pathEnc: project.path === null ? null : await envelopeFor(project.path, `proj:${projectId}`),
            notesEnc: project.notes === null ? null : await envelopeFor(project.notes, `proj:${projectId}`),
          });
        }
        projectIds.set(project.name, projectId);
        for (const environment of project.environments) {
          const envKey = `${project.name}\u0000${environment.envType}\u0000${environment.customName ?? ""}`;
          const existingEnv = environments.find(
            (entry) =>
              entry.projectId === projectId &&
              entry.envType === environment.envType &&
              (entry.customName ?? "").toLowerCase() === (environment.customName ?? "").toLowerCase(),
          );
          let envId: string;
          if (existingEnv !== undefined) {
            envId = existingEnv.id;
          } else {
            envId = crypto.randomUUID();
            await createEnvironment(projectId, {
              id: envId,
              envType: environment.envType as "LOCAL" | "DEVELOPMENT" | "TESTING" | "STAGING" | "PRODUCTION" | "CUSTOM",
              ...(environment.customName !== null ? { customNameEnc: await envelopeFor(environment.customName, `env:${envId}`) } : {}),
            });
          }
          envIds.set(envKey, envId);
        }
      }
      for (const item of payload.items) {
        const id = crypto.randomUUID();
        const itemTagIds = item.tags.map((name) => tagIds.get(name)).filter((tagId): tagId is string => tagId !== undefined);
        await createItem({
          id,
          itemType: item.itemType,
          titleEnc: await envelopeFor(item.title, id),
          payloadEnc: await envelopeFor(item.payload, id),
          favorite: item.favorite,
          categoryId: item.categoryName === null ? null : (categoryIds.get(item.categoryName) ?? null),
          folderId: item.folderName === null ? null : (folderIds.get(item.folderName) ?? null),
          projectId: item.projectName === null ? null : (projectIds.get(item.projectName) ?? null),
          tagIds: itemTagIds,
        });
      }
      for (const project of payload.projects) {
        for (const environment of project.environments) {
          const envKey = `${project.name}\u0000${environment.envType}\u0000${environment.customName ?? ""}`;
          const envId = envIds.get(envKey);
          if (envId === undefined) continue;
          for (const variable of environment.variables) {
            const varId = crypto.randomUUID();
            await createEnvVar(envId, {
              id: varId,
              nameEnc: await envelopeFor(variable.name, `var:${varId}`),
              valueEnc: await envelopeFor(variable.value, `var:${varId}`),
              ...(variable.description !== null ? { descriptionEnc: await envelopeFor(variable.description, `var:${varId}`) } : {}),
              varType: variable.varType as "STRING" | "NUMBER" | "BOOLEAN" | "JSON" | "MULTI_LINE" | "URL",
              classification: variable.classification as "SECRET" | "PUBLIC_CONFIG" | "INTERNAL_CONFIG" | "OPTIONAL",
              required: variable.required,
            });
          }
        }
      }
      reportVaultEvent("VAULT_EXPORT", { direction: "import", itemCount: String(payload.items.length) });
      reportVaultEvent("ENV_IMPORT", { direction: "backup-import", count: String(payload.projects.reduce((sum, project) => sum + project.environments.reduce((sumEnv, environment) => sumEnv + environment.variables.length, 0), 0)) });
      await refresh();
      setPlan(null);
      setImportFile(null);
      setMsg(t("settings.importDone"));
    } catch {
      setErr(t("errors.generic"));
      await refresh().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function handleExportCsv(): Promise<void> {
    setErr(null);
    setBusy(true);
    try {
      const csv = exportCsv(payloadToCsvRows(currentPayload()));
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `vaultkeeper-export-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      reportVaultEvent("VAULT_EXPORT", { format: "csv-plain" });
      setCsvAck(false);
      setMsg(t("settings.csvExported"));
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCsv(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (file === undefined) return;
    setErr(null);
    setCsvReport(null);
    setBusy(true);
    try {
      const { rows, invalid } = parseCsv(await file.text());
      for (const row of rows) {
        const item = csvRowToItem(row);
        const id = crypto.randomUUID();
        await createItem({
          id,
          itemType: item.itemType,
          titleEnc: await envelopeFor(item.title, id),
          payloadEnc: await envelopeFor(item.payload, id),
          favorite: item.favorite,
          categoryId: null,
          folderId: null,
          projectId: null,
          tagIds: [],
        });
      }
      setCsvReport({ rows: rows.length, invalid });
      reportVaultEvent("VAULT_EXPORT", { direction: "csv-import", itemCount: String(rows.length) });
      await refresh();
    } catch {
      setErr(t("errors.generic"));
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  const duplicateHint = useMemo(() => (plan !== null ? t("settings.importPlan", { news: String(plan.news), duplicates: String(plan.duplicates) }) : null), [plan, t]);

  return (
    <div className="flex flex-col gap-6">
      {/* Export JSON cifrado */}
      <section className="rounded-xl bg-[var(--vk-surface)] p-4">
        <h3 className="text-sm font-semibold">{t("settings.exportJson")}</h3>
        <p className="vk-muted mt-1 text-xs">{t("settings.exportJsonNote")}</p>
        <div className="mt-2 flex flex-col gap-2">
          <input className="vk-input max-w-sm text-sm" type="password" placeholder={t("settings.backupPassword")} value={backupPassword} onChange={(e) => setBackupPassword(e.target.value)} />
          <button type="button" className="vk-btn-primary text-sm self-start" disabled={busy || dataKey === null} onClick={() => void handleExportJson()}>
            {t("settings.exportJsonGo")}
          </button>
        </div>
      </section>

      {/* Import JSON cifrado */}
      <section className="rounded-xl bg-[var(--vk-surface)] p-4">
        <h3 className="text-sm font-semibold">{t("settings.importJson")}</h3>
        <p className="vk-muted mt-1 text-xs">{t("settings.importJsonNote")}</p>
        <div className="mt-2 flex flex-col gap-2">
          <input className="vk-input max-w-sm text-sm" type="file" accept=".vkbak,.json,application/json" onChange={(e) => setImportFile(e.target.files?.[0] ?? null)} />
          <input className="vk-input max-w-sm text-sm" type="password" placeholder={t("settings.backupPassword")} value={importPassword} onChange={(e) => setImportPassword(e.target.value)} />
          <div className="flex gap-2">
            <button type="button" className="vk-btn-ghost text-sm" disabled={busy || importFile === null || importPassword === ""} onClick={() => void handlePlanImport()}>
              {t("settings.importValidate")}
            </button>
            {plan !== null && (
              <button type="button" className="vk-btn-primary text-sm" disabled={busy} onClick={() => void handleApplyImport()}>
                {t("settings.importApply")}
              </button>
            )}
          </div>
          {duplicateHint !== null && <p className="text-sm text-[var(--vk-warning)]">{duplicateHint}</p>}
        </div>
      </section>

      {/* CSV en claro */}
      <section className="rounded-xl bg-[var(--vk-surface)] p-4">
        <h3 className="text-sm font-semibold">{t("settings.csvTitle")}</h3>
        <p className="vk-muted mt-1 text-xs">{t("settings.csvNote")}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!csvAck ? (
            <button type="button" className="vk-btn-ghost text-sm text-[var(--vk-warning)]" onClick={() => setCsvAck(true)}>
              {t("settings.csvExport")}
            </button>
          ) : (
            <>
              <span className="text-sm text-[var(--vk-warning)]">{t("settings.csvAck")}</span>
              <button type="button" className="vk-btn-primary text-sm" disabled={busy} onClick={() => void handleExportCsv()}>
                {t("settings.csvConfirm")}
              </button>
              <button type="button" className="vk-btn-ghost text-sm" onClick={() => setCsvAck(false)}>
                {t("common.cancel")}
              </button>
            </>
          )}
          <label className="vk-btn-ghost cursor-pointer text-sm">
            {t("settings.csvImport")}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void handleImportCsv(event)} />
          </label>
        </div>
        {csvReport !== null && (
          <p className="mt-2 text-sm">
            {t("settings.csvReport", { rows: String(csvReport.rows), invalid: String(csvReport.invalid.length) })}
            {csvReport.invalid.length > 0 && <span className="vk-muted"> ({csvReport.invalid.slice(0, 10).join(", ")})</span>}
          </p>
        )}
      </section>

      {/* Registros de backup */}
      <section className="rounded-xl bg-[var(--vk-surface)] p-4">
        <h3 className="text-sm font-semibold">{t("settings.backupsTitle")}</h3>
        {records.length === 0 ? (
          <p className="vk-muted mt-1 text-sm">{t("settings.noBackups")}</p>
        ) : (
          <ul className="mt-2 flex flex-col divide-y divide-[var(--vk-border)] text-sm">
            {records.map((record) => (
              <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {record.createdAt.slice(0, 10)} · {record.itemCount} items · {(record.byteSize / 1024).toFixed(1)} kB
                  <span className="vk-muted"> · {record.checksum.slice(0, 12)}…</span>
                  {record.restoredAt !== null && <span className="ml-2 text-[var(--vk-success)]">{t("settings.backupRestored")}</span>}
                </span>
                <button
                  type="button"
                  className="vk-muted text-xs underline"
                  onClick={() => {
                    void deleteBackupRecord(record.id).then(() => setRecords((prev) => prev.filter((entry) => entry.id !== record.id)));
                  }}
                >
                  {t("common.delete")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {msg !== null && <p className="text-sm text-[var(--vk-success)]">{msg}</p>}
      {err !== null && <p className="vk-danger text-sm">{err}</p>}
    </div>
  );
}
