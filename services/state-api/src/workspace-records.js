const roles = new Set(['viewer', 'editor', 'admin', 'revoked']);
const avatars = new Set(['initials', 'sphere', 'rings', 'tiles']);
const languages = new Set(['en', 'vi']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const unitCode = /^[A-Z0-9][A-Z0-9-]{0,39}$/;
const cursorPattern = /^listing:\d{13}:[0-9a-f-]{36}$/;
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const maxImage = 8 * 1024 * 1024;
const chunkBytes = 512 * 1024;
const pageSize = 20;
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
const json = (payload, status = 200) => Response.json(payload, { status, headers });
const fail = (status, error) => json({ error }, status);
const plainText = (value, max) => typeof value === 'string' && value.trim() &&
  value.trim().length <= max && !/[\p{Cc}\p{Cf}]/u.test(value.trim()) ? value.trim() : '';

export const WORKSPACE_RECORD_ROUTE = /^\/v1\/projects\/(vinhomes-saigon-park)\/(profile|members|units\/([A-Z0-9][A-Z0-9-]{0,39})\/versions(?:\/([0-9a-f-]{36}))?)$/;

function configuredMembers(env, projectId) {
  return Object.fromEntries(Object.entries(JSON.parse(env.PROJECT_ACL_JSON || '{}')[projectId] || {})
    .filter(([, role]) => roles.has(role) && role !== 'revoked'));
}

function recordsStub(env, key) {
  const namespace = env.WORKSPACE_RECORDS;
  return namespace.get(namespace.idFromName(key));
}

export async function workspaceAccess(env, projectId, identity, baseRole) {
  if (!env.WORKSPACE_RECORDS || !baseRole) return { role: baseRole };
  const stub = recordsStub(env, 'members:' + projectId);
  const response = await stub.fetch('https://records.internal/access', {
    method: 'POST',
    body: JSON.stringify({ email: identity.email }),
  });
  if (!response.ok) throw new Error('Unable to read workspace permissions');
  const settings = await response.json();
  const assignedRole = baseRole === 'admin' ? baseRole : settings.assignedRole;
  return {
    stub,
    role: assignedRole === 'revoked' ? null : assignedRole || baseRole,
    name: settings.profile?.name || identity.name || identity.email.split('@')[0],
    avatar: settings.profile?.avatar || 'initials',
    language: settings.profile?.language || null,
  };
}

export async function handleWorkspaceRecord(request, env, projectId, record, identity, access) {
  if (!access.stub) return fail(503, 'records_unavailable');
  const isWrite = request.method !== 'GET';
  const origin = new URL(request.url).origin;
  if (isWrite && (request.headers.get('Origin') !== origin || request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
    return fail(403, 'origin_not_allowed');
  }
  const profile = { email: identity.email, name: access.name, avatar: access.avatar, language: access.language, role: access.role };
  if (record[2] === 'profile') {
    if (!isWrite) return json(profile);
    if (request.method !== 'POST') return fail(405, 'method_not_allowed');
    const input = await readSmallJson(request);
    const name = plainText(input?.name, 60);
    if (!name || !avatars.has(input.avatar) || !languages.has(input.language)) return fail(400, 'invalid_profile');
    const response = await access.stub.fetch('https://records.internal/profile', {
      method: 'POST', body: JSON.stringify({ email: identity.email, profile: { name, avatar: input.avatar, language: input.language } }),
    });
    return response.ok ? json({ ...profile, name, avatar: input.avatar, language: input.language }) : response;
  }
  if (record[2] === 'members') {
    if (access.role !== 'admin') return fail(403, 'forbidden');
    const members = configuredMembers(env, projectId);
    if (isWrite && request.method !== 'POST') return fail(405, 'method_not_allowed');
    const input = isWrite ? await readSmallJson(request) : null;
    if (isWrite && (!Object.hasOwn(members, input?.email) || members[input.email] === 'admin'
        || input.email === identity.email || !roles.has(input.role))) return fail(400, 'invalid_member_change');
    return access.stub.fetch('https://records.internal/members', {
      method: 'POST',
      body: JSON.stringify({ members, actor: identity.email, ...(input && { change: { email: input.email, role: input.role } }) }),
    });
  }

  const code = record[3];
  const versionId = record[4];
  if (!unitCode.test(code) || (versionId && !uuid.test(versionId))) return fail(404, 'not_found');
  const stub = recordsStub(env, 'versions:' + projectId + '/' + code);
  if (!isWrite) {
    if (versionId) return stub.fetch('https://records.internal/image/' + versionId);
    const cursor = new URL(request.url).searchParams.get('cursor');
    if (cursor && !cursorPattern.test(cursor)) return fail(400, 'invalid_cursor');
    const endpoint = new URL('https://records.internal/versions');
    if (cursor) endpoint.searchParams.set('cursor', cursor);
    return stub.fetch(endpoint.toString());
  }
  if (request.method !== 'POST' || versionId) return fail(405, 'method_not_allowed');
  if (access.role === 'viewer') return fail(403, 'forbidden');
  const id = request.headers.get('X-PlotFlow-Version');
  let name;
  try { name = plainText(decodeURIComponent(request.headers.get('X-PlotFlow-Version-Name') || ''), 80); }
  catch { return fail(400, 'invalid_version'); }
  if (!uuid.test(id) || !name || request.headers.get('Content-Type') !== 'image/png') return fail(400, 'invalid_version');
  if (Number(request.headers.get('Content-Length')) > maxImage) return fail(413, 'version_too_large');
  const bytes = await readBounded(request, maxImage);
  if (!bytes) return fail(413, 'version_too_large');
  if (bytes.length < 33 || !pngSignature.every((value, index) => bytes[index] === value)) {
    return fail(400, 'invalid_image');
  }
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (header.getUint32(8) !== 13 || header.getUint32(12) !== 0x49484452
      || header.getUint32(16) !== 1080 || header.getUint32(20) !== 1920) return fail(400, 'invalid_image');
  return stub.fetch('https://records.internal/versions', {
    method: 'POST', body: bytes,
    headers: { 'X-Id': id, 'X-Name': encodeURIComponent(name), 'X-Author': encodeURIComponent(access.name), 'X-Owner': identity.email },
  });
}

async function readSmallJson(request) {
  const bytes = await readBounded(request, 4096);
  if (!bytes) return null;
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { return null; }
}

async function readBounded(request, limit) {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

export class WorkspaceRecords {
  constructor(state) {
    this.storage = state.storage;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/access') {
      const { email } = await request.json();
      const keys = ['role:' + email, 'profile:' + email];
      const entries = await this.storage.get(keys);
      return json({ assignedRole: entries.get(keys[0]), profile: entries.get(keys[1]) });
    }
    if (path === '/profile') {
      const { email, profile } = await request.json();
      await this.storage.put('profile:' + email, profile);
      return json({ saved: true });
    }
    if (path === '/members') {
      const { members, actor, change } = await request.json();
      return this.storage.transaction(async transaction => {
        const memberKeys = Object.keys(members);
        const values = await transaction.get(memberKeys.flatMap(email => ['role:' + email, 'profile:' + email]));
        if (members[actor] !== 'admin' && values.get('role:' + actor) !== 'admin') return fail(403, 'forbidden');
        if (change) {
          await transaction.put('role:' + change.email, change.role);
          values.set('role:' + change.email, change.role);
        }
        return json({ members: memberKeys.sort().map(email => ({
          email, name: values.get('profile:' + email)?.name || email.split('@')[0],
          role: members[email] === 'admin' ? 'admin' : values.get('role:' + email) || members[email],
          editable: email !== actor && members[email] !== 'admin',
        })) });
      });
    }
    if (path === '/versions' && request.method === 'GET') {
      const cursor = url.searchParams.get('cursor');
      const records = await this.storage.list({ prefix: 'listing:', ...(cursor && { startAfter: cursor }), limit: pageSize + 1 });
      const entries = [...records].slice(0, pageSize);
      return json({ versions: entries.map(([, version]) => version), cursor: records.size > pageSize ? entries.at(-1)[0] : null });
    }
    if (path === '/versions' && request.method === 'POST') {
      const id = request.headers.get('X-Id');
      const owner = request.headers.get('X-Owner');
      const bytes = new Uint8Array(await request.arrayBuffer());
      const version = { id, name: decodeURIComponent(request.headers.get('X-Name')),
        author: decodeURIComponent(request.headers.get('X-Author')), createdAt: new Date().toISOString() };
      const order = String(9_999_999_999_999 - Date.parse(version.createdAt)).padStart(13, '0');
      const entries = { ['meta:' + id]: { version, owner, chunks: Math.ceil(bytes.length / chunkBytes) },
        ['listing:' + order + ':' + id]: version };
      for (let offset = 0, index = 0; offset < bytes.length; offset += chunkBytes, index++) {
        entries['image:' + id + ':' + index] = bytes.slice(offset, offset + chunkBytes);
      }
      return this.storage.transaction(async transaction => {
        const saved = await transaction.get('meta:' + id);
        if (saved) return saved.owner === owner ? json(saved.version) : fail(409, 'version_conflict');
        await transaction.put(entries);
        return json(version, 201);
      });
    }
    if (path.startsWith('/image/')) {
      const id = path.slice('/image/'.length);
      const saved = await this.storage.get('meta:' + id);
      if (!saved) return fail(404, 'not_found');
      const keys = Array.from({ length: saved.chunks }, (_, index) => 'image:' + id + ':' + index);
      const blobs = await this.storage.get(keys);
      if (blobs.size !== keys.length) return fail(503, 'version_unavailable');
      return new Response(new Blob(keys.map(key => blobs.get(key)), { type: 'image/png' }), {
        headers: { ...headers, 'content-type': 'image/png', 'content-disposition': 'inline' },
      });
    }
    return fail(404, 'not_found');
  }
}
