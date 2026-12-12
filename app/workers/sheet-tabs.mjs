const googleDocs = "https://docs.google.com";
const spreadsheetId = /^[A-Za-z0-9_-]{1,150}$/;
const metadataStart = /var\s+items\s*=\s*\[\s*\]\s*;/;
const stringLiteral = '"(?:[^"\\\\]|\\\\.)*"';
const itemPattern = new RegExp(
  `^\\s*items\\.push\\(\\{\\s*name:\\s*(${stringLiteral}),\\s*pageUrl:\\s*(${stringLiteral}),\\s*gid:\\s*"(\\d+)"[^}]*\\}\\);`, "u",
);

function decodeLiteral(literal) {
  return JSON.parse(literal.replace(/\\x([0-9a-f]{2})|\\'/gi, (_, hex) => hex ? "\\u00" + hex : "'"));
}

export function parseSheetTabs(html, id) {
  const start = metadataStart.exec(html);
  if (!start) return [];
  let remaining = html.slice(start.index + start[0].length);
  const tabs = new Map();
  while (tabs.size < 250) {
    const item = itemPattern.exec(remaining);
    if (!item) break;
    remaining = remaining.slice(item[0].length);
    try {
      const name = decodeLiteral(item[1]).trim();
      const href = new URL(decodeLiteral(item[2]));
      const gid = item[3];
      if (name && name.length <= 160 && href.origin === googleDocs
          && href.pathname === `/spreadsheets/d/${id}/htmlview/sheet`
          && href.searchParams.get("gid") === gid) tabs.set(gid, { gid, name });
    } catch { /* A malformed tab cannot be selected. */ }
  }
  return [...tabs.values()];
}

export async function sheetTabsResponse(request, identity, fetcher = fetch) {
  const respond = (body, status = 200, extra = {}) => Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...extra },
  });
  if (request.method !== "GET") return respond({ error: "method_not_allowed" }, 405, { Allow: "GET" });
  if (!identity) return respond({ error: "unauthorized" }, 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !spreadsheetId.test(id)) return respond({ error: "invalid_spreadsheet" }, 400);

  let reader;
  try {
    // Read only the tab descriptors from Google's viewer shell. The individual
    // sheet-content URLs listed there are never requested here.
    const url = new URL(`/spreadsheets/d/${id}/htmlview`, googleDocs);
    const upstream = await fetcher(url, { redirect: "manual", signal: AbortSignal.timeout(7000) });
    if (!upstream.ok || !upstream.headers.get("Content-Type")?.includes("text/html") || !upstream.body) {
      return respond({ error: "tabs_unavailable" }, 502);
    }
    reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let bytes = 0;
    while (bytes < 512 * 1024) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 512 * 1024) return respond({ error: "tabs_unavailable" }, 502);
      text += decoder.decode(value, { stream: true });
      const start = metadataStart.exec(text);
      if (start && text.indexOf("</script>", start.index) >= 0) break;
    }
    const tabs = parseSheetTabs(text, id);
    return tabs.length ? respond({ tabs }) : respond({ error: "tabs_unavailable" }, 502);
  } catch {
    return respond({ error: "tabs_unavailable" }, 502);
  } finally {
    if (reader) void reader.cancel().catch(() => {});
  }
}
