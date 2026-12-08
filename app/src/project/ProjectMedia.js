const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const image = /^[a-z0-9]+(?:[-_][a-z0-9]+)*\.(png|webp|jpe?g)$/;

export function projectOverviewPreviewUrl(project) {
  const { previewRevision, overviewPreview } = project?.profile?.assets || {};
  if (!segment.test(project?.id || "") || !segment.test(previewRevision || "") || !image.test(overviewPreview || "")) return null;
  return `/project-media/${project.id}/${previewRevision}/${overviewPreview}`;
}
