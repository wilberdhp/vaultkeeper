"use client";

// F5-02…F5-08 — Detalle de proyecto: entornos (5 tipos + CUSTOM, duplicar con
// confirmación y copia independiente), editor/tabla de variables, import/export
// .env local, comparación de entornos, historial con restauración e
// indicadores de seguridad. Nada sale del navegador salvo sobres íntegros.
import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MobileNav } from "@/components/layout/sidebar";
import { ProjectForm } from "@/components/projects/project-form";
import { VariableEditor } from "@/components/projects/variable-editor";
import { VariableTable } from "@/components/projects/variable-table";
import { ImportPanel } from "@/components/projects/import-panel";
import { ExportPanel } from "@/components/projects/export-panel";
import { ComparePanel } from "@/components/projects/compare-panel";
import { VarHistory } from "@/components/projects/var-history";
import { EnvIndicatorsPanel } from "@/components/projects/env-indicators";
import { aadForItem } from "@/modules/crypto/aad";
import { encryptToEnvelope } from "@/modules/crypto/keys";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import { createEnvironment, createEnvVar, deleteEnvironment, renameEnvironment } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { DecryptedEnvVar } from "@/stores/vault-types";

const STANDARD_TYPES = ["LOCAL", "DEVELOPMENT", "TESTING", "STAGING", "PRODUCTION"] as const;

export default function ProjectDetailPage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();
  const projectId = typeof params.id === "string" ? params.id : "";

  const projects = useVaultStore((s) => s.projects);
  const environments = useVaultStore((s) => s.environments);
  const envVars = useVaultStore((s) => s.envVars);
  const dataKey = useVaultStore((s) => s.dataKey);
  const keyId = useVaultStore((s) => s.keyId);
  const meta = useVaultStore((s) => s.meta);
  const refresh = useVaultStore((s) => s.refresh);

  const project = projects.find((p) => p.id === projectId);
  const projectEnvs = useMemo(() => environments.filter((e) => e.projectId === projectId), [environments, projectId]);

  const [editing, setEditing] = useState(false);
  const [selectedEnvId, setSelectedEnvId] = useState<string>("");
  const [creatingVar, setCreatingVar] = useState(false);
  const [editingVar, setEditingVar] = useState<DecryptedEnvVar | undefined>(undefined);
  const [historyVar, setHistoryVar] = useState<DecryptedEnvVar | undefined>(undefined);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<"none" | "import" | "export" | "compare" | "indicators">("none");
  const [showAddEnv, setShowAddEnv] = useState(false);
  const [newEnvType, setNewEnvType] = useState<(typeof STANDARD_TYPES)[number] | "CUSTOM">("LOCAL");
  const [newEnvName, setNewEnvName] = useState("");
  const [duplicateEnvId, setDuplicateEnvId] = useState<string | null>(null);
  const [deleteEnvId, setDeleteEnvId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedEnv = projectEnvs.find((e) => e.id === selectedEnvId) ?? projectEnvs[0];
  const envVarsOf = (envId: string) => envVars.filter((v) => v.environmentId === envId);
  const selectedVars = selectedEnv !== undefined ? envVarsOf(selectedEnv.id) : [];

  async function envelopeFor(value: string, recordId: string): Promise<string> {
    if (dataKey === null || keyId === null || meta === null) throw new Error("locked");
    const aad = aadForItem({ vaultId: meta.vaultId, recordId });
    return serializeEnvelope(await encryptToEnvelope(dataKey, value, aad, keyId));
  }

  async function handleAddEnv(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const id = crypto.randomUUID();
      await createEnvironment(projectId, {
        id,
        envType: newEnvType,
        ...(newEnvType === "CUSTOM" ? { customNameEnc: await envelopeFor(newEnvName.trim(), `env:${id}`) } : {}),
      });
      setNewEnvName("");
      setShowAddEnv(false);
      await refresh();
      setSelectedEnvId(id);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleDuplicate(envId: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      // Copia INDEPENDIENTE (F5-02): registros nuevos, sin compartición.
      const id = crypto.randomUUID();
      const source = projectEnvs.find((e) => e.id === envId);
      const copyName = `${t("envmgr.env.CUSTOM")}: ${envLabel(source)} — ${t("envmgr.copy")}`;
      await createEnvironment(projectId, {
        id,
        envType: "CUSTOM",
        customNameEnc: await envelopeFor(copyName, `env:${id}`),
      });
      for (const variable of envVarsOf(envId)) {
        if (variable.status !== "ACTIVE") continue;
        const varId = crypto.randomUUID();
        await createEnvVar(id, {
          id: varId,
          nameEnc: await envelopeFor(variable.name, `var:${varId}`),
          valueEnc: await envelopeFor(variable.value, `var:${varId}`),
          ...(variable.description !== null ? { descriptionEnc: await envelopeFor(variable.description, `var:${varId}`) } : {}),
          varType: variable.varType,
          classification: variable.classification,
          required: variable.required,
        });
      }
      setDuplicateEnvId(null);
      await refresh();
      setSelectedEnvId(id);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteEnv(envId: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await deleteEnvironment(envId);
      setDeleteEnvId(null);
      if (selectedEnvId === envId) setSelectedEnvId("");
      await refresh();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameEnv(env: { id: string; customName: string | null }): Promise<void> {
    if (env.customName === null) return;
    const name = window.prompt(t("envmgr.renamePrompt"), env.customName);
    if (name === null || name.trim() === "" || name.trim() === env.customName) return;
    setBusy(true);
    try {
      await renameEnvironment(env.id, await envelopeFor(name.trim(), `env:${env.id}`));
      await refresh();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  if (project === undefined) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <MobileNav />
        <p className="vk-muted text-sm">{t("project.notFound")}</p>
        <Link href="/projects" className="vk-btn-ghost text-sm self-start">
          {t("common.back")}
        </Link>
      </div>
    );
  }

  function envLabel(env: { envType: string; customName: string | null } | undefined): string {
    if (env === undefined) return "";
    return env.customName ?? t(`envmgr.env.${env.envType}`);
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <MobileNav />
      <header>
        <p className="vk-muted text-xs">
          <Link href="/projects" className="hover:underline">
            {t("nav.projects")}
          </Link>{" "}
          / {project.name}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">{project.name}</h1>
          <button type="button" className="vk-btn-ghost text-sm" onClick={() => setEditing((prev) => !prev)}>
            {editing ? t("common.cancel") : t("common.edit")}
          </button>
        </div>
        {project.description !== null && <p className="vk-muted mt-1 text-sm">{project.description}</p>}
        <p className="vk-muted mt-1 text-xs">
          {project.repoUrl !== null && `${project.repoUrl} · `}
          {project.techStack !== null && `${project.techStack} · `}
          {project.path !== null && `${project.path}`}
        </p>
      </header>

      {editing && (
        <section className="vk-panel rounded-2xl p-6">
          <ProjectForm
            project={project}
            onDone={() => {
              setEditing(false);
            }}
          />
        </section>
      )}

      {/* F5-02 — Barra de entornos */}
      <section className="flex flex-wrap items-center gap-2">
        {projectEnvs.map((env) => {
          const count = envVarsOf(env.id).filter((v) => v.status === "ACTIVE").length;
          const active = selectedEnv?.id === env.id;
          return (
            <span key={env.id} className={`rounded-full px-3 py-1 text-xs ${active ? "bg-[var(--vk-primary)] text-white" : "vk-muted bg-[var(--vk-surface)]"}`}>
              <button
                type="button"
                onClick={() => {
                  setSelectedEnvId(env.id);
                  setCreatingVar(false);
                  setEditingVar(undefined);
                  setHistoryVar(undefined);
                }}
              >
                {t(`envmgr.env.${env.envType}`)}
                {env.customName !== null && ` · ${env.customName}`} ({count})
              </button>
              {env.envType === "CUSTOM" && (
                <button type="button" className="ml-1 underline" onClick={() => void handleRenameEnv({ id: env.id, customName: env.customName })}>
                  ✎
                </button>
              )}
              <button type="button" className="ml-1 underline" onClick={() => setDuplicateEnvId(env.id)}>
                ⧉
              </button>
              <button type="button" className="ml-1 text-[var(--vk-danger)] underline" onClick={() => setDeleteEnvId(env.id)}>
                ×
              </button>
            </span>
          );
        })}
        <button type="button" className="vk-btn-ghost text-xs" onClick={() => setShowAddEnv((prev) => !prev)}>
          {t("envmgr.addEnv")}
        </button>
      </section>

      {duplicateEnvId !== null && (
        <p className="text-sm">
          {t("envmgr.duplicateConfirm")}{" "}
          <button type="button" className="underline text-[var(--vk-warning)]" disabled={busy} onClick={() => void handleDuplicate(duplicateEnvId)}>
            {t("envmgr.duplicateYes")}
          </button>
          <button type="button" className="vk-muted ml-3 underline" onClick={() => setDuplicateEnvId(null)}>
            {t("common.cancel")}
          </button>
        </p>
      )}
      {deleteEnvId !== null && (
        <p className="text-sm">
          {t("envmgr.deleteConfirm")}{" "}
          <button type="button" className="underline text-[var(--vk-danger)]" disabled={busy} onClick={() => void handleDeleteEnv(deleteEnvId)}>
            {t("common.delete")}
          </button>
          <button type="button" className="vk-muted ml-3 underline" onClick={() => setDeleteEnvId(null)}>
            {t("common.cancel")}
          </button>
        </p>
      )}
      {showAddEnv && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl bg-[var(--vk-surface)] p-4">
          <label className="flex flex-col gap-1 text-sm">
            {t("envmgr.envType")}
            <select className="vk-input text-sm" value={newEnvType} onChange={(e) => setNewEnvType(e.target.value as (typeof STANDARD_TYPES)[number] | "CUSTOM")}>
              {STANDARD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`envmgr.env.${type}`)}
                </option>
              ))}
              <option value="CUSTOM">{t("envmgr.env.CUSTOM")}</option>
            </select>
          </label>
          {newEnvType === "CUSTOM" && (
            <label className="flex flex-col gap-1 text-sm">
              {t("envmgr.customName")}
              <input className="vk-input text-sm" value={newEnvName} onChange={(e) => setNewEnvName(e.target.value)} />
            </label>
          )}
          <button
            type="button"
            className="vk-btn-primary text-sm"
            disabled={busy || (newEnvType === "CUSTOM" && newEnvName.trim() === "")}
            onClick={() => void handleAddEnv()}
          >
            {t("common.create")}
          </button>
          <button type="button" className="vk-btn-ghost text-sm" onClick={() => setShowAddEnv(false)} disabled={busy}>
            {t("common.cancel")}
          </button>
        </div>
      )}

      {selectedEnv === undefined ? (
        <p className="vk-muted text-sm">{t("envmgr.noEnvs")}</p>
      ) : (
        <section className="vk-panel flex flex-col gap-4 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {t(`envmgr.env.${selectedEnv.envType}`)}
              {selectedEnv.customName !== null && ` · ${selectedEnv.customName}`}
              <span className="vk-muted"> ({selectedVars.filter((v) => v.status === "ACTIVE").length})</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="vk-btn-primary text-sm" onClick={() => { setCreatingVar(true); setEditingVar(undefined); }}>
                {t("envmgr.newVar")}
              </button>
              <button type="button" className="vk-btn-ghost text-sm" onClick={() => setPanel(panel === "import" ? "none" : "import")}>
                {t("envmgr.import")}
              </button>
              <button type="button" className="vk-btn-ghost text-sm" onClick={() => setPanel(panel === "export" ? "none" : "export")}>
                {t("envmgr.export")}
              </button>
              <button type="button" className="vk-btn-ghost text-sm" onClick={() => setPanel(panel === "compare" ? "none" : "compare")}>
                {t("envmgr.compare")}
              </button>
              <button type="button" className="vk-btn-ghost text-sm" onClick={() => setPanel(panel === "indicators" ? "none" : "indicators")}>
                {t("envmgr.indicators")}
              </button>
            </div>
          </div>

          {(creatingVar || editingVar !== undefined) && (
            <VariableEditor
              environmentId={selectedEnv.id}
              editing={editingVar}
              onDone={() => {
                setCreatingVar(false);
                setEditingVar(undefined);
              }}
              onCancel={() => {
                setCreatingVar(false);
                setEditingVar(undefined);
              }}
            />
          )}

          <VariableTable
            variables={selectedVars}
            onEdit={(variable) => {
              setEditingVar(variable);
              setCreatingVar(false);
            }}
            onHistory={(variable) => setHistoryVar(variable)}
            onDeleted={() => setHistoryVar(undefined)}
            selectedIds={selectedIds}
            onToggleSelect={(id) =>
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
          />

          {historyVar !== undefined && (
            <section className="rounded-xl bg-[var(--vk-surface)] p-4">
              <VarHistory variableId={historyVar.id} variableName={historyVar.name} onClose={() => setHistoryVar(undefined)} />
            </section>
          )}

          {panel === "import" && (
            <section className="rounded-xl bg-[var(--vk-surface)] p-4">
              <ImportPanel environmentId={selectedEnv.id} onClose={() => setPanel("none")} />
            </section>
          )}
          {panel === "export" && (
            <section className="rounded-xl bg-[var(--vk-surface)] p-4">
              <ExportPanel environment={selectedEnv} envVars={envVars} selectedIds={selectedIds} onDone={() => setPanel("none")} />
            </section>
          )}
          {panel === "compare" && projectEnvs.length >= 2 && (
            <section className="rounded-xl bg-[var(--vk-surface)] p-4">
              <ComparePanel environments={projectEnvs} defaultEnvId={selectedEnv.id} />
            </section>
          )}
          {panel === "indicators" && (
            <section className="rounded-xl bg-[var(--vk-surface)] p-4">
              <EnvIndicatorsPanel environments={projectEnvs} />
            </section>
          )}
        </section>
      )}

      {error !== null && <p className="vk-danger text-sm">{error}</p>}
    </div>
  );
}
