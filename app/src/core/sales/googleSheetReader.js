// Shared transport. Legacy callers retain their URL parsing, errors and storage.
export function requestGoogleSheetCsv(csvUrl, signal, request = fetch) {
  return request(csvUrl, { cache: "no-store", signal });
}

export async function requestGoogleSheetTabs(id, signal, request = fetch) {
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) throw Error("invalid_sheet");
  const response = await request(`/v1/google-sheet-tabs?id=${encodeURIComponent(id)}`, {
    cache: "no-store", signal,
  });
  const payload = response.ok ? await response.json() : null;
  if (!Array.isArray(payload?.tabs) || !payload.tabs.length) {
    throw Error("sheet_tabs_unavailable");
  }
  return payload.tabs;
}

