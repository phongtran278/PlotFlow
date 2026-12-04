export function getConnectorStart(rect, anchor) {
  const halfWidth = Math.max(rect.width / 2, 0.0001);
  const halfHeight = Math.max(rect.height / 2, 0.0001);
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const dx = anchor.x - centerX;
  const dy = anchor.y - centerY;
  const projection = Math.max(Math.abs(dx) / halfWidth, Math.abs(dy) / halfHeight, 1);
  const edgeX = dx / projection;
  const edgeY = dy / projection;
  const distance = Math.hypot(edgeX, edgeY);
  const visibleEdge = distance > 0 ? 1 - Math.min(8 / distance, 0.75) : 0;
  return { x: centerX + edgeX * visibleEdge, y: centerY + edgeY * visibleEdge };
}
