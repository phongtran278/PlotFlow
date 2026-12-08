const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const image = /^[a-z0-9]+(?:[-_][a-z0-9]+)*\.(png|webp|jpe?g)$/;

export function projectOverviewPreviewUrl(project, zoneId) {
  const zone = project?.profile?.inventoryPreview?.zones?.find(({ id }) => id === zoneId);
  if (zoneId && (!zone || !segment.test(zoneId))) return null;
  const { previewRevision, overviewPreview } = (zoneId ? zone.assets : project?.profile?.assets) || {};
  if (!segment.test(project?.id || "") || !segment.test(previewRevision || "") || !image.test(overviewPreview || "")) return null;
  return `/project-media/${project.id}/${zoneId ? zoneId + "/" : ""}${previewRevision}/${overviewPreview}`;
}
