export function overlayForFloorplanPreview(preview, expectedSignature, savedOverlay) {
  if (!preview?.dataUrl) return null;

  // A different crop may still be rendering. Keep the layers from the
  // displayed crop until its replacement is ready.
  if (preview.signature !== expectedSignature) return preview.overlay;

  if (!savedOverlay) return preview.automaticOverlay;
  if (savedOverlay.stale || (savedOverlay.cropSignature && savedOverlay.cropSignature !== preview.signature)) return null;
  return savedOverlay;
}

export async function decodeFloorplanPreview(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
}
