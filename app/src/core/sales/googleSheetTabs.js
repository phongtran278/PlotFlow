export function googleSheetSelection(input) {
  try {
    const url = new URL(input.trim());
    if (url.origin !== "https://docs.google.com") return null;
    const id = url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{1,150})(?:\/|$)/)?.[1];
    if (!id) return null;
    const gid = url.searchParams.get("gid") ?? new URLSearchParams(url.hash.slice(1)).get("gid");
    return { id, gid: /^\d+$/.test(gid ?? "") ? gid : null };
  } catch {
    return null;
  }
}

export function googleSheetTabUrl(id, gid) {
  return `https://docs.google.com/spreadsheets/d/${id}/edit#gid=${gid}`;
}

export function matchingSheetTab(directory, input) {
  const selection = googleSheetSelection(input);
  if (!selection || directory?.id !== selection.id || !Array.isArray(directory.tabs)) return null;
  return directory.tabs.find(tab => tab.gid === (selection.gid ?? "0")) || null;
}
