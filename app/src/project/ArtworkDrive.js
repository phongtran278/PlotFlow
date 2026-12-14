const clientId = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID;
const scope = "https://www.googleapis.com/auth/drive.file";
const api = "https://www.googleapis.com/drive/v3/files";
const folderMime = "application/vnd.google-apps.folder";
export const driveConfigured = Boolean(clientId);
let loader;

export function loadDrive() {
  if (!clientId) return Promise.reject(new Error("Drive is not configured"));
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => { loader = null; script.remove(); reject(new Error("Google authorization is unavailable")); };
      document.head.append(script);
    });
  }
  return loader;
}

function authorize() {
  return new Promise((resolve, reject) => {
    const oauth = window.google.accounts.oauth2;
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope,
      include_granted_scopes: false,
      callback: response => {
        if (!response.access_token || !oauth.hasGrantedAllScopes(response, scope)) reject(new Error("Drive access not granted"));
        else resolve(response.access_token);
      },
      error_callback: reject,
    });
    client.requestAccessToken();
  });
}

export async function uploadArtworkToDrive(file, folder) {
  const token = await authorize();
  async function request(url, options = {}) {
    const response = await fetch(url, {
      ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers },
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error("Drive request failed");
    return response.json();
  }
  const name = folder.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const query = new URLSearchParams({ q: `name = '${name}' and mimeType = '${folderMime}' and trashed = false and 'root' in parents`,
    fields: "files(id),nextPageToken", orderBy: "createdTime desc", pageSize: "2" });
  const found = await request(`${api}?${query}`);
  if (found.files.length > 1 || found.nextPageToken) throw new Error("Multiple Drive folders share this name");
  const parent = found.files[0] || await request(`${api}?fields=id`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: folder, mimeType: folderMime }),
  });
  const boundary = "plotflow-" + crypto.randomUUID();
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=utf-8\r\n\r\n`,
    JSON.stringify({ name: file.name, mimeType: file.type, parents: [parent.id] }),
    `\r\n--${boundary}\r\nContent-Type: image/png\r\n\r\n`,
    file, `\r\n--${boundary}--\r\n`,
  ]);
  const uploaded = await request("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body,
  });
  if (!/^[A-Za-z0-9_-]+$/.test(uploaded.id)) throw new Error("Drive did not return a file ID");
  return `https://drive.google.com/file/d/${uploaded.id}/view`;
}
