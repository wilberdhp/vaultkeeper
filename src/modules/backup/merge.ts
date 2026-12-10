// F6-04/F6-05 — Planificación de importación: función pura que compara el
// payload del backup con el estado actual de la bóveda y produce un informe
// de conflictos ANTES de aplicar (criterio F6-04). El matching es por nombre
// normalizado: los ids del backup nunca se reutilizan.
import type { BackupPayload } from "./format";

export interface CurrentVaultNames {
  itemKeys: { itemType: string; title: string }[];
  categoryNames: string[];
  folderNames: string[];
  tagNames: string[];
  projectNames: string[];
  /** «projectName \u0000 envType \u0000 customName» de entornos existentes. */
  envKeys: string[];
  /** «projectName \u0000 envKey \u0000 varName» de variables existentes. */
  varKeys: string[];
}

export interface ImportPlan {
  items: {
    itemType: string;
    title: string;
    /** true = ya existe un item con el mismo tipo+título (conflicto). */
    duplicate: boolean;
  }[];
  newCategories: string[];
  newFolders: string[];
  newTags: string[];
  newProjects: string[];
  newEnvironments: { projectName: string; envType: string; customName: string | null }[];
  newVariables: { projectName: string; envType: string; customName: string | null; name: string }[];
  duplicateCount: number;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function envKeyOf(projectName: string, envType: string, customName: string | null): string {
  return `${normalize(projectName)}\u0000${envType}\u0000${customName === null ? "" : normalize(customName)}`;
}

export function planImport(payload: BackupPayload, current: CurrentVaultNames): ImportPlan {
  const existingItems = new Set(current.itemKeys.map((entry) => `${entry.itemType}\u0000${normalize(entry.title)}`));
  const categories = new Set(current.categoryNames.map(normalize));
  const folders = new Set(current.folderNames.map(normalize));
  const tags = new Set(current.tagNames.map(normalize));
  const projects = new Set(current.projectNames.map(normalize));

  const items = payload.items.map((entry) => ({
    itemType: entry.itemType,
    title: entry.title,
    duplicate: existingItems.has(`${entry.itemType}\u0000${normalize(entry.title)}`),
  }));

  const newCategories = [...new Set(payload.items.map((entry) => entry.categoryName).filter((name): name is string => name !== null))]
    .filter((name) => !categories.has(normalize(name)));
  const newFolders = [...new Set(payload.items.map((entry) => entry.folderName).filter((name): name is string => name !== null))]
    .filter((name) => !folders.has(normalize(name)));
  const newTags = [...new Set(payload.tags.map((tag) => tag.name))].filter((name) => !tags.has(normalize(name)));
  const newProjects = [...new Set(payload.projects.map((project) => project.name))].filter((name) => !projects.has(normalize(name)));

  const newEnvironments: ImportPlan["newEnvironments"] = [];
  const newVariables: ImportPlan["newVariables"] = [];
  const currentEnvKeys = new Set(current.envKeys);
  const currentVarKeys = new Set(current.varKeys);
  for (const project of payload.projects) {
    for (const environment of project.environments) {
      const key = envKeyOf(project.name, environment.envType, environment.customName);
      if (!currentEnvKeys.has(key)) {
        newEnvironments.push({ projectName: project.name, envType: environment.envType, customName: environment.customName });
        for (const variable of environment.variables) {
          if (!currentVarKeys.has(`${key}\u0000${normalize(variable.name)}`)) {
            newVariables.push({
              projectName: project.name,
              envType: environment.envType,
              customName: environment.customName,
              name: variable.name,
            });
          }
        }
      }
    }
  }

  return {
    items,
    newCategories,
    newFolders,
    newTags,
    newProjects,
    newEnvironments,
    newVariables,
    duplicateCount: items.filter((entry) => entry.duplicate).length,
  };
}
