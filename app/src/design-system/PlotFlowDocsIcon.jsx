const paths = {
  select: "M5 3v16l4.6-4.3 3 6 2.7-1.4-3-5.9H19L5 3Z",
  move: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
  zoomIn: "M20 20l-4.5-4.5M11 8v6m-3-3h6",
  zoomOut: "M20 20l-4.5-4.5M8 11h6",
  fit: "M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4M9 9h6v6H9z",
  inspector: "M3 5h18v14H3zM14 5v14m3-10h2m-2 3h2",
  export: "M12 3v12m-4-4 4 4 4-4m-11 4v5h14v-5",
  check: "m5 12 4 4L19 6",
  undo: "M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-2",
  redo: "m16 5 4 4-4 4m4-4H10a5 5 0 0 0 0 10h2",
  close: "m6 6 12 12M18 6 6 18",
};

export function DocsIcon({ name }) {
  return <svg className="pf-docs-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    {(name === "zoomIn" || name === "zoomOut") && <circle cx="11" cy="11" r="6.5" />}
    <path d={paths[name]} />
  </svg>;
}
