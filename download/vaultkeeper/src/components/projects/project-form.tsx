"use client";

// F5-01 — Formulario §10.1 de proyectos: nombre, descripción, repo, stack,
// ruta y notas. CADA campo viaja cifrado en un sobre v1 independiente con el
// AAD del proyecto («proj:<id>»); el servidor solo ve sobres íntegros.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { encryptToEnvelope } from "@/modules/crypto/keys";
import { aadForItem } from "@/modules/crypto/aad";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import { createCollection, deleteCollection, updateProject } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { DecryptedProject } from "@/stores/vault-types";

interface ProjectFormProps {
  /** En modo edición, el proyecto ya descifrado. */
  project?: DecryptedProject;
  onDone: () => void;
}

interface FormState {
  name: string;
  description: string;
  repoUrl: string;
  techStack: string;
  path: string;
  notes: string;
}

export function ProjectForm({ project, onDone }: ProjectFormProps) {
  const { t } = useI18n();
  const router = useRouter();
  const dataKey = useVaultStore((s) => s.dataKey);
  const keyId = useVaultStore((s) => s.keyId);
  const meta = useVaultStore((s) => s.meta);
  const refresh = useVaultStore((s) => s.refresh);

  const [state, setState] = useState<FormState>({
    name: project?.name ?? "",
    description: project?.description ?? "",
    repoUrl: project?.repoUrl ?? "",
    techStack: project?.techStack ?? "",
    path: project?.path ?? "",
    notes: project?.notes ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function set<K extends keyof FormState>(key: K, value: string): void {
    setState((prev) => ({ ...prev, [key]: value }));
  }

  /** Campo obligatorio: siempre devuelve sobre (falla si está vacío). */
  async function envelopeRequired(value: string, projectId: string): Promise<string> {
    if (dataKey === null || keyId === null || meta === null) throw new Error("locked");
    if (value.trim() === "") throw new Error("empty");
    const aad = aadForItem({ vaultId: meta.vaultId, recordId: `proj:${projectId}` });
    return serializeEnvelope(await encryptToEnvelope(dataKey, value, aad, keyId));
  }

  /** Campo opcional: vacío → null (borra el contenido). */
  async function envelopeOptional(value: string, projectId: string): Promise<string | null> {
    if (value.trim() === "") return null;
    return envelopeRequired(value, projectId);
  }

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    if (dataKey === null || keyId === null || meta === null) return;
    if (state.name.trim() === "") {
      setError(t("form.titleRequired"));
      return;
    }
    setBusy(true);
    try {
      const id = project?.id ?? crypto.randomUUID();
      const body = {
        nameEnc: await envelopeRequired(state.name.trim(), id),
        descriptionEnc: await envelopeOptional(state.description, id),
        repoUrlEnc: await envelopeOptional(state.repoUrl.trim(), id),
        techStackEnc: await envelopeOptional(state.techStack, id),
        pathEnc: await envelopeOptional(state.path.trim(), id),
        notesEnc: await envelopeOptional(state.notes, id),
      };
      if (project === undefined) {
        await createCollection("projects", { id, nameEnc: body.nameEnc });
        // El PATCH aplica el resto de §10.1 (la creación genérica solo porta el nombre).
        await updateProject(id, {
          descriptionEnc: body.descriptionEnc,
          repoUrlEnc: body.repoUrlEnc,
          techStackEnc: body.techStackEnc,
          pathEnc: body.pathEnc,
          notesEnc: body.notesEnc,
        });
        router.push(`/projects/${id}`);
      } else {
        await updateProject(id, body);
        onDone();
      }
      await refresh();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(): Promise<void> {
    if (project === undefined) return;
    setBusy(true);
    try {
      await deleteCollection("projects", project.id);
      await refresh();
      onDone();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  const fields: { key: keyof FormState; type: "text" | "textarea" }[] = [
    { key: "name", type: "text" },
    { key: "description", type: "text" },
    { key: "repoUrl", type: "text" },
    { key: "techStack", type: "text" },
    { key: "path", type: "text" },
    { key: "notes", type: "textarea" },
  ];

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3">
      {fields.map(({ key, type }) => (
        <label key={key} className="flex flex-col gap-1 text-sm">
          {t(`project.field.${key}`)}
          {key !== "name" && <span className="vk-muted text-xs">({t("common.optional")})</span>}
          {type === "textarea" ? (
            <textarea className="vk-input min-h-20" value={state[key]} onChange={(e) => set(key, e.target.value)} />
          ) : (
            <input
              className="vk-input"
              value={state[key]}
              required={key === "name"}
              type={key === "repoUrl" ? "url" : "text"}
              onChange={(e) => set(key, e.target.value)}
            />
          )}
        </label>
      ))}
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="vk-btn-primary text-sm" disabled={busy}>
          {t("common.save")}
        </button>
        <button type="button" className="vk-btn-ghost text-sm" onClick={onDone} disabled={busy}>
          {t("common.cancel")}
        </button>
        {project !== undefined && (
          confirmDelete ? (
            <button type="button" className="vk-btn-ghost text-sm text-[var(--vk-danger)]" onClick={() => void handleDelete()} disabled={busy}>
              {t("project.confirmDelete")}
            </button>
          ) : (
            <button type="button" className="vk-btn-ghost text-sm text-[var(--vk-danger)]" onClick={() => setConfirmDelete(true)} disabled={busy}>
              {t("common.delete")}
            </button>
          )
        )}
      </div>
    </form>
  );
}
