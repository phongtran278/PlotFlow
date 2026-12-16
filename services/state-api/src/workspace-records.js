import { releaseReviewLimit, validateReleaseReview } from "./release-review.js";
import { configuredProjectRoles } from "./auth.js";

const roles = new Set(['viewer', 'editor', 'admin', 'sales', 'revoked']);
const avatars = new Set(['initials', 'sphere', 'rings', 'tiles']);
const languages = new Set(['en', 'vi']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const artworkRevision = /^[0-9a-f]{64}$/;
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

export const WORKSPACE_RECORD_ROUTE = /^\/v1\/projects\/(vinhomes-saigon-park)\/(profile|members|release-review|units\/([A-Z0-9][A-Z0-9-]{0,39})\/versions(?:\/([0-9a-f-]{36}))?|sales(?:\/([A-Z0-9][A-Z0-9-]{0,39})\/([a-f0-9-]{36}))?)$/;

function configuredMembers(env, projectId) {
  return Object.fromEntries(Object.entries(configuredProjectRoles(env, projectId))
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

export async function handleWorkspaceRecord(request, env, projectId, record, identity, access, readApprovals) {
  if (!access.stub) return fail(503, 'records_unavailable');
  const isWrite = request.method !== 'GET';
  const origin = new URL(request.url).origin;
  if (isWrite && (request.headers.get('Origin') !== origin || request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
    return fail(403, 'origin_not_allowed');
  }
  const profile = { email: identity.email, name: access.name, avatar: access.avatar, language: access.language, role: access.role };
  if (record[2] === 'release-review') {
    if (access.role !== 'admin') return fail(403, 'forbidden');
    if (!isWrite) return access.stub.fetch('https://records.internal/release-review');
    if (request.method !== 'POST') return fail(405, 'method_not_allowed');
    const bytes = await readBounded(request, releaseReviewLimit);
    if (!bytes) return fail(413, 'review_capacity');
    let review;
    try { review = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { return fail(400, 'invalid_release_review'); }
    if (!validateReleaseReview(review)) return fail(400, 'invalid_release_review');
    return access.stub.fetch('https://records.internal/release-review', {
      method: 'POST',
      body: JSON.stringify({ revision: review.revision, items: review.items, updatedBy: access.name || identity.email }),
    });
  }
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

  if (record[2] === 'sales' || record[5]) {
    return handleSales(request, env, projectId, record, access, readApprovals);
  }
  if (access.role === 'sales') return fail(403, 'forbidden');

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
  const revision = request.headers.get('X-PlotFlow-Artwork-Revision');
  if (revision && !artworkRevision.test(revision)) return fail(400, 'invalid_version');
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
    headers: { 'X-Id': id, 'X-Name': encodeURIComponent(name), 'X-Author': encodeURIComponent(access.name), 'X-Owner': identity.email, ...(revision && { 'X-Revision': revision }) },
  });
}

const normalizePrice = value => value.replace(/\s*tỷ$/i, '').trim();

function eligible(entry, approvals) {
  const record = approvals[entry.code];
  return record?.approved?.revision === entry.revision && !record.pending && !record.returned;
}

async function handleSales(request, env, projectId, record, access, readApprovals) {
  const code = record[5];
  const id = record[6];
  if (request.method === 'GET') {
    if (id && !uuid.test(id)) return fail(404, 'not_found');
    const url = new URL('https://records.internal/sales');
    if (code) url.searchParams.set('code', code);
    const stored = await access.stub.fetch(url.toString());
    if (!stored.ok) return stored;
    const approvals = await readApprovals();
    const { items } = await stored.json();
    const published = items.filter(entry => eligible(entry, approvals));
    if (!code) {
      return json({ items: published.map(({ revision, ...entry }) => entry) });
    }
    if (!published.some(entry => entry.id === id)) return fail(404, 'not_found');
    return recordsStub(env, 'versions:' + projectId + '/' + code).fetch('https://records.internal/image/' + id);
  }
  if (request.method !== 'POST' || code) return fail(405, 'method_not_allowed');
  if (!['admin', 'editor'].includes(access.role)) return fail(403, 'forbidden');
  const bytes = await readBounded(request, 128 * 1024);
  if (!bytes) return fail(413, 'too_large');
  let input;
  try { input = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { return fail(400, 'invalid_release'); }
  if (input?.action === 'check-prices') {
    if (!Array.isArray(input.entries) || input.entries.length > 600 ||
        input.entries.some(entry => !unitCode.test(entry?.code) || !uuid.test(entry?.id) ||
          (entry.prices !== null && (!Array.isArray(entry.prices) || entry.prices.length !== 5 ||
            entry.prices.some(price => typeof price !== 'string' || !/^(?:—|\d{1,15}\.\d{3})$/.test(price)))))) {
      return fail(400, 'invalid_prices');
    }
    return access.stub.fetch('https://records.internal/sales/prices', { method: 'POST', body: JSON.stringify(input.entries) });
  }
  if (!unitCode.test(input?.code) || !uuid.test(input?.id)) return fail(400, 'invalid_release');
  if (input.action === 'unpublish') {
    return access.stub.fetch('https://records.internal/sales/remove', { method: 'POST', body: JSON.stringify(input) });
  }
  if (input.action !== 'publish') return fail(400, 'invalid_release');
  const version = await recordsStub(env, 'versions:' + projectId + '/' + input.code)
    .fetch('https://records.internal/meta/' + input.id);
  if (!version.ok) return fail(404, 'not_found');
  const saved = await version.json();
  const entry = { ...saved, code: input.code };
  const approvals = await readApprovals();
  if (!artworkRevision.test(entry.revision) || entry.revision !== input.currentRevision || !eligible(entry, approvals)) return fail(409, 'approval_required');
  entry.prices = approvals[entry.code].approved.prices.map(normalizePrice);
  return access.stub.fetch('https://records.internal/sales', { method: 'POST', body: JSON.stringify(entry) });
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
    if (path === '/release-review') {
      const key = 'release-review';
      if (request.method === 'GET') return json(await this.storage.get(key) || { revision: 0, items: null });
      if (request.method !== 'POST') return fail(405, 'method_not_allowed');
      const input = await request.json();
      return this.storage.transaction(async txn => {
        const current = await txn.get(key);
        if ((current?.revision || 0) !== input.revision) return fail(409, 'stale_release_review');
        const saved = { revision: input.revision + 1, items: input.items,
          updatedBy: input.updatedBy, updatedAt: new Date().toISOString() };
        await txn.put(key, saved);
        return json(saved);
      });
    }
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
    if (path === '/sales' && request.method === 'GET') {
      const code = url.searchParams.get('code');
      const items = code
        ? [await this.storage.get('published:' + code)].filter(Boolean)
        : [...(await this.storage.list({ prefix: 'published:' })).values()];
      return json({ items });
    }
    if (path === '/sales' && request.method === 'POST') {
      const entry = await request.json();
      await this.storage.put('published:' + entry.code, entry);
      return json({ published: true });
    }
    if (path === '/sales/remove' || path === '/sales/prices') {
      const payload = await request.json();
      const changes = path.endsWith('/remove') ? [{ code: payload.code, id: payload.id, prices: null }] : payload;
      const keys = changes.map(entry => 'published:' + entry.code);
      await this.storage.transaction(async transaction => {
        for (const [index, entry] of changes.entries()) {
          const saved = await transaction.get(keys[index]);
          if (saved?.id === entry.id && JSON.stringify(saved.prices) !== JSON.stringify(entry.prices)) {
            await transaction.delete(keys[index]);
          }
        }
      });
      return json({ saved: true });
    }
    if (path.startsWith('/meta/')) {
      const saved = await this.storage.get('meta:' + path.slice('/meta/'.length));
      return saved ? json({ ...saved.version, revision: saved.revision }) : fail(404, 'not_found');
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
      const entries = { ['meta:' + id]: { version, owner, revision: request.headers.get('X-Revision'), chunks: Math.ceil(bytes.length / chunkBytes) },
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
