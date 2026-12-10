"use client";

// F5-01 — Proyectos: listado con fichas (nombre, descripción, stack, nº de
// entornos/variables) y alta §10.1. Todo descifrado en cliente (ADR-05).
import { useState } from "react";
import Link from "next/link";
import { MobileNav } from "@/components/layout/sidebar";
import { ProjectForm } from "@/components/projects/project-form";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export default function ProjectsPage() {
  const { t } = useI18n();
  const projects = useVaultStore((s) => s.projects);
  const environments = useVaultStore((s) => s.environments);
  const envVars = useVaultStore((s) => s.envVars);
  const [creating, setCreating] = useState(false);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <MobileNav />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("nav.projects")}</h1>
          <p className="vk-muted mt-1 text-sm">{t("project.listNote")}</p>
        </div>
        <button type="button" className="vk-btn-primary text-sm" onClick={() => setCreating((prev) => !prev)}>
          {creating ? t("common.cancel") : t("project.create")}
        </button>
      </header>

      {creating && (
        <section className="vk-panel rounded-2xl p-6">
          <h2 className="mb-3 text-sm font-semibold">{t("project.create")}</h2>
          <ProjectForm onDone={() => setCreating(false)} />
        </section>
      )}

      {projects.length === 0 && !creating ? (
        <p className="vk-muted text-sm">{t("project.empty")}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {projects.map((project) => {
            const envCount = environments.filter((e) => e.projectId === project.id).length;
            const varCount = envVars.filter((v) => environments.some((e) => e.id === v.environmentId && e.projectId === project.id)).length;
            return (
              <li key={project.id} className="vk-panel rounded-xl p-4">
                <Link href={`/projects/${project.id}`} className="block">
                  <p className="font-medium">{project.name}</p>
                  {project.description !== null && <p className="vk-muted mt-1 text-sm">{project.description}</p>}
                  <p className="vk-muted mt-2 text-xs">
                    {t("project.envCount", { count: String(envCount) })} · {t("project.varCount", { count: String(varCount) })}
                    {project.techStack !== null && ` · ${project.techStack}`}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
