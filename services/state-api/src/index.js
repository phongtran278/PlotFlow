import { INVENTORY_ROUTE, readProjectInventory, validateInventory, writeProjectInventory } from './project-inventory.js';
import { isDesignStorageKey } from './design-storage.js';
import { WORKSPACE_RECORD_ROUTE, workspaceAccess, handleWorkspaceRecord } from './workspace-records.js';
export { WorkspaceRecords } from './workspace-records.js';
import { PRESENCE_ROUTE, STAGING_UI_ORIGIN, updateUnitPresence } from './presence.js';
export { UnitPresenceRoom } from './presence.js';

const PRODUCTION_UI_ORIGIN = 'https://plotflow.phongtran.tech';
import { verifyAccessJwt, projectRole, AccessConfigError } from './auth.js';
import { readState as readBlobState, writeState as writeBlobState } from './azure.js';
import { WORKFLOW_KEY, artworkActor, artworkBaseRevision, profileView, readWorkflow, updateArtwork } from './artwork-workflow.js';
import { testPage } from './test-page.js';
import {
  checkPostgresConnection,
  checkPostgresState,
  checkVspUnitState,
  checkVspUnitWrites,
  VSP_PROJECT,
  VSP_UNIT_KEYS,
  MAX_STATE_BYTES,
  writeVspUnits,
  readPostgresState,
  writePostgresState,
} from './postgres.js';

const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});
const deny = (status, code) => json({ error: code }, status);
const DESIGN_SAVE_META = 'plotflow-design-save-meta-v1';
const UNIT_CODE = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const UNIT_REVISION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validDesignValue(value) {
  if (value === null) return true;
  if (typeof value !== 'string') return false;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) || isRecord(parsed);
  } catch {
    return false;
  }
}

function validUnitChanges(body) {
  const changes = body?.changes;
  if (!Array.isArray(changes) || !changes.length || changes.length > 100) return false;
  const codes = new Set();
  for (const change of changes) {
    if (!isRecord(change)) return false;
    const { code, revision, data } = change;
    if (typeof code !== 'string' || code.length > 128 || !UNIT_CODE.test(code) || codes.has(code)
      || (revision !== null && (typeof revision !== 'string' || !UNIT_REVISION.test(revision)))
      || !isRecord(data) || !Object.entries(data).every(([key, value]) => VSP_UNIT_KEYS.includes(key) && isRecord(value))) return false;
    codes.add(code);
  }
  return true;
}

function usesPostgres(env, projectId) {
  return (env.POSTGRES_STATE_PROJECTS || '').split(',').some(id => id.trim() === projectId);
}

function allowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
  // The staging UI is served by this Worker: its own Origin must be accepted.
  const sameOrigin = origin === new URL(request.url).origin;
  return sameOrigin || allowed.includes(origin) ? origin : null;
}
function validateState(input, projectId) {
  return input && typeof input === 'object' && !Array.isArray(input)
    && input.version === 1 && input.projectId === projectId && input.storage
    && typeof input.storage === 'object' && !Array.isArray(input.storage)
    && Object.values(input.storage).every(v => typeof v === 'string');
}

export function createApp({
  authenticate = verifyAccessJwt,
  read = readBlobState,
  write = writeBlobState,
  readPostgres = readPostgresState,
  writePostgres = writePostgresState,
  checkPostgres = checkPostgresConnection,
  checkState = checkPostgresState,
  checkUnitState = checkVspUnitState,
  checkUnitWrites = checkVspUnitWrites,
  writeUnits = writeVspUnits,
  readInventory = readProjectInventory,
  writeInventory = writeProjectInventory,
} = {}) {
  return async function handle(request, env) {
    const origin = request.headers.get('Origin');
    const permitted = allowedOrigin(request, env);
    if (origin && !permitted) return deny(403, 'origin_not_allowed');
    // Cross-origin staging UI requests use Cloudflare Access cookies. Expose the
    // strong storage ETag so the browser can send it back in If-Match on PUT.
    const cors = permitted ? {
      'access-control-allow-origin': permitted,
      'access-control-allow-credentials': 'true',
      'access-control-expose-headers': 'etag, x-plotflow-state-etag, x-plotflow-state-role',
      'vary': 'Origin',
    } : {};
    const reply = (data, status = 200, headers = {}) => json(data, status, { ...cors, ...headers });
    if (request.method === 'OPTIONS') {
      if (!permitted) return deny(403, 'origin_not_allowed');
      return new Response(null, {
        status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, PUT, PATCH, POST, OPTIONS',
          'access-control-allow-headers': 'content-type, if-match, if-none-match', 'access-control-max-age': '600' },
      });
    }
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/test' && request.method === 'GET') return new Response(testPage, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'" } });
    if (path === '/diagnostics' && request.method === 'GET') {
      const team = String(env.ACCESS_TEAM_DOMAIN || '').trim().replace(/\/$/, '');
      const aud = String(env.ACCESS_AUD || '').trim();
      return reply({
        accessTeamConfigured: team.startsWith('https://') && team.endsWith('.cloudflareaccess.com') && !team.includes(' '),
        accessAudienceConfigured: aud.length > 0,
        projectPermissionsConfigured: Boolean(env.PROJECT_ACL_JSON),
        stagingStorageConfigured: Boolean(env.AZURE_BLOB_URLS_JSON),
      });
    }
    if (path === '/health' && request.method === 'GET') return reply({ ok: true, service: 'plotflow-state-api' });
    // Preview builds must never read or write project state, even if somebody
    // accidentally configures Azure credentials or ACL secrets on Previews Base.
    if (env.PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS === '1' && path.startsWith('/v1/projects/')) {
      return reply({ error: 'preview_state_disabled' }, 503);
    }
    const workspaceOrigin = url.origin === STAGING_UI_ORIGIN || url.origin === PRODUCTION_UI_ORIGIN;
    const presence = PRESENCE_ROUTE.exec(path);
    if (presence && (!workspaceOrigin
      || (origin && origin !== url.origin)
      || request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
      return reply({ error: 'not_found' }, 404);
    }
    const cursor = presence?.[3] === 'cursor';
    if (cursor && (origin !== url.origin || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')) {
      return reply({ error: 'websocket_required' }, 400);
    }
    const record = url.origin === PRODUCTION_UI_ORIGIN && WORKSPACE_RECORD_ROUTE.exec(path);
    const inventory = INVENTORY_ROUTE.exec(path);
    const match = record || presence || inventory || /^\/v1\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(state|diagnostics\/postgres(?:\/units)?)$/.exec(path);
    if (!match) return reply({ error: 'not_found' }, 404);
    const isUnitCheck = !presence && !inventory && match[2] === 'diagnostics/postgres/units';
    if (isUnitCheck && match[1] !== VSP_PROJECT) return reply({ error: 'not_found' }, 404);
    const isPostgresCheck = isUnitCheck || (!presence && !inventory && match[2] === 'diagnostics/postgres');
    const vsp = !presence && !inventory && !isPostgresCheck && match[1] === VSP_PROJECT;
    const manualDesign = !record && vsp && url.origin === PRODUCTION_UI_ORIGIN;
    const designSave = url.searchParams.get('design-save') === '1';
    if (designSave && !manualDesign) return reply({ error: 'not_found' }, 404);
    if (designSave && (request.method !== 'PUT' || origin !== url.origin
      || request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
      return reply({ error: 'invalid_design_request' }, 403);
    }
    const workflow = !designSave && vsp && workspaceOrigin && url.searchParams.get('workflow') === '1';
    const methods = inventory ? ['GET', 'PUT'] : cursor ? ['GET'] : presence ? ['POST', 'DELETE'] : isUnitCheck ? ['GET']
      : isPostgresCheck || workflow ? ['GET', 'POST'] : ['GET', 'PUT', ...(match[1] === VSP_PROJECT && usesPostgres(env, VSP_PROJECT) ? ['PATCH'] : [])];
    if (!record && !methods.includes(request.method)) {
      return reply({ error: 'method_not_allowed' }, 405, { allow: methods.join(', ') });
    }
    if (workflow && request.method === 'POST'
        && (origin !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
      return reply({ error: 'origin_not_allowed' }, 403);
    }
    let identity;
    let authEnv = env;
    if (url.origin === PRODUCTION_UI_ORIGIN) {
      authEnv = { ...env, ACCESS_AUD: env.PRODUCTION_UI_ACCESS_AUD };
    } else if (url.origin === STAGING_UI_ORIGIN && env.STAGING_UI_ACCESS_AUD) {
      authEnv = { ...env, ACCESS_AUD: env.STAGING_UI_ACCESS_AUD };
    }
    try { identity = await authenticate(request, authEnv); }
    catch (error) { return reply({ error: error instanceof AccessConfigError ? 'access_config_invalid' : 'authentication_unavailable' }, 503); }
    if (!identity) return reply({ error: 'unauthorized' }, 401);
    const productionVsp = url.origin === PRODUCTION_UI_ORIGIN && match[1] === VSP_PROJECT;
    const roleEnv = (productionVsp || (inventory && url.origin === PRODUCTION_UI_ORIGIN))
      ? { PROJECT_ACL_JSON: env.PRODUCTION_PROJECT_ACL_JSON }
      : env;
    const recordsEnv = productionVsp ? { ...env, ...roleEnv } : env;
    let access;
    try {
      const baseRole = projectRole(roleEnv, match[1], identity);
      access = productionVsp
        ? await workspaceAccess(recordsEnv, match[1], identity, baseRole)
        : { role: baseRole };
    }
    catch { return reply({ error: 'authorization_unavailable' }, 503); }
    const { role } = access;
    if (!role) return reply({ error: 'forbidden' }, 403);
    if (record) {
      try {
        return await handleWorkspaceRecord(request, recordsEnv, match[1], record, identity, access, async () => {
          const current = await readPostgres(env.HYPERDRIVE, match[1]);
          if (current.status !== 200 || !validateState(current.state, match[1])) throw new Error('Approvals unavailable');
          return readWorkflow(current.state.storage).units;
        });
      } catch { return reply({ error: 'records_unavailable' }, 503); }
    }
    if (role === 'sales' || (role === 'viewer' && (request.method === 'PUT' || request.method === 'PATCH' || (workflow && request.method === 'POST') || isPostgresCheck))) {
      return reply({ error: 'forbidden' }, 403);
    }
    if (inventory) {
      const [ , ...scope] = inventory;
      if (!env.HYPERDRIVE) return reply({ error: 'postgres_not_configured' }, 503);
      const respond = result => result.status === 200
        ? reply({ ...result.inventory, canWrite: role !== 'viewer' }, 200, { etag: result.etag })
        : reply({ error: result.error, ...(result.unitCode && { unitCode: result.unitCode }) }, result.status);
      try {
        if (request.method === 'GET') return respond(await readInventory(env.HYPERDRIVE, scope));
        if (origin !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
          return reply({ error: 'origin_not_allowed' }, 403);
        }
        const expected = request.headers.get('If-Match');
        if (!/^"inventory-(?:empty|[0-9a-f-]{36})"$/.test(expected ?? '')) return reply({ error: 'etag_required' }, 428);
        const limit = 2 * 1024 * 1024;
        if (Number(request.headers.get('Content-Length')) > limit) return reply({ error: 'too_large' }, 413);
        const bytes = await request.arrayBuffer();
        if (bytes.byteLength > limit) return reply({ error: 'too_large' }, 413);
        let payload;
        try { payload = JSON.parse(new TextDecoder().decode(bytes)); }
        catch { return reply({ error: 'invalid_json' }, 400); }
        const valid = validateInventory(payload);
        if (valid.error) return reply(valid, 400);
        return respond(await writeInventory(env.HYPERDRIVE, scope, valid.inventory, expected));
      } catch { return reply({ error: 'inventory_unavailable' }, 503); }
    }
    if (presence) {
      try { return await updateUnitPresence(request, env, access.name ? { ...identity, displayName: access.name } : identity, role, match[1], match[2], match[3]); }
      catch { return reply({ error: 'presence_unavailable' }, 503); }
    }
    if (isPostgresCheck) {
      if (!env.HYPERDRIVE) return reply({ error: 'postgres_not_configured' }, 503);
      try {
        if (isUnitCheck) {
          if (!usesPostgres(env, VSP_PROJECT)) return reply({ error: 'postgres_not_configured' }, 503);
          const result = await checkUnitState(env.HYPERDRIVE);
          return reply(result, result.ok ? 200 : 409);
        }
        if (request.method === 'GET') {
          const ok = await checkPostgres(env.HYPERDRIVE);
          return ok ? reply({ ok: true }) : reply({ error: 'postgres_unavailable' }, 502);
        }
        const result = await checkState(env.HYPERDRIVE);
        if (match[1] === VSP_PROJECT && usesPostgres(env, VSP_PROJECT)) {
          result.unitWrites = await checkUnitWrites(env.HYPERDRIVE);
        }
        return reply(result);
      } catch {
        return reply({ error: 'postgres_unavailable' }, 502);
      }
    }
    const postgres = usesPostgres(env, match[1]);
    if ((workflow && !postgres) || (postgres && !env.HYPERDRIVE)) return reply({ error: 'postgres_not_configured' }, 503);
    const loadState = () => postgres ? readPostgres(env.HYPERDRIVE, match[1]) : read(env, match[1]);
    const versionHeaders = etag => ({
      etag, 'x-plotflow-state-etag': etag, 'x-plotflow-state-role': role,
      ...(manualDesign && postgres && !workflow && { 'x-plotflow-design-save': '1' }),
    });
    try {
      if (request.method === 'GET') {
        const result = await loadState();
        if (result.status !== 200) return reply({ error: 'storage_unavailable' }, 502);
        if (!validateState(result.state, match[1]) || !result.etag) return reply({ error: 'invalid_storage_state' }, 502);
        if (workflow) {
          const storage = result.state.storage;
          const actor = await artworkActor(identity);
          return reply({
            ...profileView(readWorkflow(storage), actor, role, url.searchParams.get('unit')),
            baseRevision: await artworkBaseRevision(storage),
          }, 200, versionHeaders(result.etag));
        }
        if (request.headers.get('If-None-Match') === result.etag) {
          return new Response(null, { status: 304, headers: { ...cors, ...versionHeaders(result.etag), 'cache-control': 'no-store' } });
        }
        return reply(result.state, 200, versionHeaders(result.etag));
      }
      if (request.method === 'PATCH') {
        if (Number(request.headers.get('content-length') || 0) > MAX_STATE_BYTES) return reply({ error: 'too_large' }, 413);
        const raw = await request.text();
        if (new TextEncoder().encode(raw).byteLength > MAX_STATE_BYTES) return reply({ error: 'too_large' }, 413);
        let body;
        try { body = JSON.parse(raw); }
        catch { return reply({ error: 'invalid_json' }, 400); }
        if (!validUnitChanges(body)) return reply({ error: 'invalid_unit_changes' }, 400);
        const result = await writeUnits(env.HYPERDRIVE, body.changes, new Date().toISOString());
        if (result.status === 412) return reply({ error: 'unit_conflict', unitCodes: result.conflicts }, 412);
        if (result.status === 413) return reply({ error: 'too_large' }, 413);
        if (result.status !== 200) return reply({ error: 'storage_unavailable' }, 502);
        return reply(result.state, 200, { etag: result.etag, 'x-plotflow-state-etag': result.etag });
      }
      const etag = request.headers.get('If-Match');
      if (!etag) return reply({ error: 'etag_required', reason: 'missing_if_match' }, 428);
      if (etag === '*' || !/^"[^"\r\n]+"$/.test(etag)) {
        const shape = {
          length: etag.length,
          startsWithQuote: etag.startsWith('"'),
          endsWithQuote: etag.endsWith('"'),
          weak: etag.startsWith('W/'),
          containsComma: etag.includes(','),
          containsWhitespace: /\s/.test(etag),
        };
        return reply({ error: 'etag_required', reason: 'invalid_if_match_format', etagShape: shape }, 428);
      }
      if (Number(request.headers.get('content-length') || 0) > MAX_STATE_BYTES) return reply({ error: 'too_large' }, 413);
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_STATE_BYTES) return reply({ error: 'too_large' }, 413);
      let payload;
      try { payload = JSON.parse(raw); }
      catch { return reply({ error: 'invalid_json' }, 400); }
      if (designSave) {
        const changes = payload?.changes;
        if (!postgres || !isRecord(changes) || !Object.keys(changes).length ||
            !Object.entries(changes).every(([key, value]) => isDesignStorageKey(match[1], key)
              && validDesignValue(value))) {
          return reply({ error: 'invalid_design_save' }, 400);
        }
        const current = await loadState();
        if (current.status !== 200 || !validateState(current.state, match[1]) || !current.etag) {
          return reply({ error: 'storage_unavailable' }, 502);
        }
        if (current.etag !== etag) return reply({ error: 'version_conflict' }, 412);
        const updatedAt = new Date().toISOString();
        const storage = { ...current.state.storage };
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) delete storage[key];
          else storage[key] = value;
        }
        storage[DESIGN_SAVE_META] = JSON.stringify({
          by: String(access.name || identity.name || identity.email || 'Editor').trim().slice(0, 120) || 'Editor',
          at: updatedAt,
        });
        const next = { version: 1, projectId: match[1], updatedAt, storage };
        if (new TextEncoder().encode(JSON.stringify(next)).byteLength > MAX_STATE_BYTES) {
          return reply({ error: 'too_large' }, 413);
        }
        const result = await writePostgres(env.HYPERDRIVE, match[1], next, etag);
        if (result.status === 412) return reply({ error: 'version_conflict' }, 412);
        if (![200, 201].includes(result.status) || !result.etag) return reply({ error: 'storage_unavailable' }, 502);
        return reply({ ...next, ...(result.unitRevisions && { unitRevisions: result.unitRevisions }) },
          200, versionHeaders(result.etag));
      }
      if (!workflow && !validateState(payload, match[1])) return reply({ error: 'invalid_state' }, 400);
      let response = { saved: true };
      if (vsp && postgres) {
        const current = await loadState();
        if (current.status !== 200 || !validateState(current.state, match[1]) || !current.etag) {
          return reply({ error: 'storage_unavailable' }, 502);
        }
        if (current.etag !== etag) return reply({ error: 'version_conflict' }, 412);
        if (workflow) {
          if (!isRecord(payload)) return reply({ error: 'invalid_artwork_action' }, 400);
          const actor = await artworkActor(identity);
          const state = readWorkflow(current.state.storage);
          const updatedAt = new Date().toISOString();
          const result = updateArtwork(state, payload, actor, updatedAt);
          if (result.error) return reply({ error: result.error }, result.status);
          const serialized = JSON.stringify(state);
          if (new TextEncoder().encode(serialized).byteLength > 96 * 1024) {
            return reply({ error: 'workflow_capacity' }, 413);
          }
          response = profileView(state, actor, role, payload.unit);
          payload = {
            ...current.state, updatedAt, storage: { ...current.state.storage, [WORKFLOW_KEY]: serialized },
          };
        } else if (Object.hasOwn(current.state.storage, WORKFLOW_KEY)) {
          payload.storage[WORKFLOW_KEY] = current.state.storage[WORKFLOW_KEY];
        } else {
          delete payload.storage[WORKFLOW_KEY];
        }
        if (Object.hasOwn(current.state.storage, DESIGN_SAVE_META)) {
          payload.storage[DESIGN_SAVE_META] = current.state.storage[DESIGN_SAVE_META];
        } else {
          delete payload.storage[DESIGN_SAVE_META];
        }
        delete payload.unitRevisions;
        if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > MAX_STATE_BYTES) {
          return reply({ error: 'too_large' }, 413);
        }
      }
      const result = postgres
        ? await writePostgres(env.HYPERDRIVE, match[1],
          Object.fromEntries(Object.entries(payload).filter(([key]) => key !== 'unitRevisions')), etag)
        : await write(env, match[1], payload, etag);
      if (result.status === 412) return reply({ error: 'version_conflict', message: 'Reload state before retrying.' }, 412);
      if (![200, 201].includes(result.status)) return reply({ error: 'storage_unavailable' }, 502);
      return reply({ ...response, ...(result.unitRevisions && { unitRevisions: result.unitRevisions }) },
        200, result.etag ? versionHeaders(result.etag) : {});
    } catch {
      return reply({ error: 'storage_unavailable' }, 502);
    }
  };
}

export default { fetch: createApp() };

