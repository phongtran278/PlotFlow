// The old freehand line tool is retired. Preserve stored data but never
// mount its lines into artwork, even after undo/redo or reloading storage.
export function renderOverviewRectMarkup(items) {
  return items.filter(item => item?.type === "rect").map(item =>
    `<rect x="${Math.min(item.x1,item.x2)}" y="${Math.min(item.y1,item.y2)}" width="${Math.abs(item.x2-item.x1)}" height="${Math.abs(item.y2-item.y1)}" fill="rgba(255,59,48,.10)" stroke="#ff3b30" stroke-width="${item.stroke}" vector-effect="non-scaling-stroke"/>`
  ).join("");
}

// Only retired freehand lines, not the real lot connectors or numbered-lot marks.
export function isRetiredOverviewLine(node) {
  return Boolean(node?.closest?.(".pf-overview-markup-layer line"));
}
