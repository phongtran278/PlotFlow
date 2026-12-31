import { createContext, useContext, useMemo } from "react";
import { usesManualDesignSave } from "./CloudProjectState.js";
import { createProjectStorage, setActiveProjectStorage } from "./ProjectStorage.js";
import { canUseLegacyProjectStorage } from "./ProjectCloudScope.js";

const ProjectContext = createContext(null);

export function ProjectProvider({ project, inventoryId = "", onInventory, zones = [], zoneId = "", onZone, children }) {
  const projectId = project?.id || "default";
  const allowLegacyFallback = Boolean(project?.profile?.legacyStorage) && canUseLegacyProjectStorage(projectId);
  const migrateLegacyOnRead = !usesManualDesignSave();
  const storage = useMemo(() => {
    const next = createProjectStorage(projectId, { allowLegacyFallback, migrateLegacyOnRead });
    setActiveProjectStorage(next);
    return next;
  }, [projectId, allowLegacyFallback, migrateLegacyOnRead]);
  const value = useMemo(
    () => ({ project, projectId, profile: project?.profile || null, storage, inventoryId, onInventory, zones, zoneId, onZone }),
    [project, projectId, storage, inventoryId, onInventory, zones, zoneId, onZone],
  );

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProjectContext() {
  const value = useContext(ProjectContext);
  if (!value) throw new Error("useProjectContext must be used inside ProjectProvider.");
  return value;
}
