import { createContext, useContext, useMemo } from "react";
import { usesManualDesignSave } from "./CloudProjectState.js";
import { createProjectStorage } from "./ProjectStorage.js";
import { canUseLegacyProjectStorage } from "./ProjectCloudScope.js";

const ProjectContext = createContext(null);

export function ProjectProvider({ project, inventoryId = "", onInventory, children }) {
  const projectId = project?.id || "default";
  const allowLegacyFallback = Boolean(project?.profile?.legacyStorage) && canUseLegacyProjectStorage(projectId);
  const migrateLegacyOnRead = !usesManualDesignSave();
  const storage = useMemo(
    () => createProjectStorage(projectId, { allowLegacyFallback, migrateLegacyOnRead }),
    [projectId, allowLegacyFallback, migrateLegacyOnRead],
  );
  const value = useMemo(
    () => ({ project, projectId, profile: project?.profile || null, storage, inventoryId, onInventory }),
    [project, projectId, storage, inventoryId, onInventory],
  );

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProjectContext() {
  const value = useContext(ProjectContext);
  if (!value) throw new Error("useProjectContext must be used inside ProjectProvider.");
  return value;
}
