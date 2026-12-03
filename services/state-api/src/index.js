import { PRESENCE_ROUTE, STAGING_UI_ORIGIN, updateUnitPresence } from './presence.js';
export { UnitPresenceRoom } from './presence.js';
import { verifyAccessJwt, projectRole, AccessConfigError } from './auth.js';
import { readState as readBlobState, writeState as writeBlobState } from './azure.js';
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
const UNIT_CODE = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const UNIT_REVISION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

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
      'access-control-expose-headers': 'etag, x-plotflow-state-etag',
      'vary': 'Origin',
    } : {};
    const reply = (data, status = 200, headers = {}) => json(data, status, { ...cors, ...headers });
    if (request.method === 'OPTIONS') {
      if (!permitted) return deny(403, 'origin_not_allowed');
      return new Response(null, {
        status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, PUT, PATCH, OPTIONS',
          'access-control-allow-headers': 'content-type, if-match', 'access-control-max-age': '600' },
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
    const presence = PRESENCE_ROUTE.exec(path);
    if (presence && (url.origin !== STAGING_UI_ORIGIN
      || (origin && origin !== STAGING_UI_ORIGIN)
      || request.headers.get('Sec-Fetch-Site') === 'cross-site')) {
      return reply({ error: 'not_found' }, 404);
    }
    const match = presence || /^\/v1\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(state|diagnostics\/postgres(?:\/units)?)$/.exec(path);
    if (!match) return reply({ error: 'not_found' }, 404);
    const isUnitCheck = !presence && match[2] === 'diagnostics/postgres/units';
    if (isUnitCheck && match[1] !== VSP_PROJECT) return reply({ error: 'not_found' }, 404);
    const isPostgresCheck = isUnitCheck || (!presence && match[2] === 'diagnostics/postgres');
    const methods = presence ? ['POST', 'DELETE'] : isUnitCheck ? ['GET']
      : isPostgresCheck ? ['GET', 'POST'] : ['GET', 'PUT', ...(match[1] === VSP_PROJECT && usesPostgres(env, VSP_PROJECT) ? ['PATCH'] : [])];
    if (!methods.includes(request.method)) {
      return reply({ error: 'method_not_allowed' }, 405, { allow: methods.join(', ') });
    }
    let identity;
    const authEnv = url.origin === STAGING_UI_ORIGIN && env.STAGING_UI_ACCESS_AUD
      ? { ...env, ACCESS_AUD: env.STAGING_UI_ACCESS_AUD }
      : env;
    try { identity = await authenticate(request, authEnv); }
    catch (error) { return reply({ error: error instanceof AccessConfigError ? 'access_config_invalid' : 'authentication_unavailable' }, 503); }
    if (!identity) return reply({ error: 'unauthorized' }, 401);
    let role;
    try { role = projectRole(env, match[1], identity); }
    catch { return reply({ error: 'authorization_unavailable' }, 503); }
    if (!role || (role === 'viewer' && (request.method === 'PUT' || request.method === 'PATCH' || isPostgresCheck))) {
      return reply({ error: 'forbidden' }, 403);
    }
    if (presence) {
      try { return await updateUnitPresence(request, env, identity, role, match[1], match[2]); }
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
    if (postgres && !env.HYPERDRIVE) return reply({ error: 'postgres_not_configured' }, 503);
    try {
      if (request.method === 'GET') {
        const result = postgres
          ? await readPostgres(env.HYPERDRIVE, match[1])
          : await read(env, match[1]);
        if (result.status !== 200) return reply({ error: 'storage_unavailable' }, 502);
        if (!validateState(result.state, match[1]) || !result.etag) return reply({ error: 'invalid_storage_state' }, 502);
        return reply(result.state, 200, { etag: result.etag, 'x-plotflow-state-etag': result.etag });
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
      if (!validateState(payload, match[1])) return reply({ error: 'invalid_state' }, 400);
      const result = postgres
        ? await writePostgres(env.HYPERDRIVE, match[1],
          Object.fromEntries(Object.entries(payload).filter(([key]) => key !== 'unitRevisions')), etag)
        : await write(env, match[1], payload, etag);
      if (result.status === 412) return reply({ error: 'version_conflict', message: 'Reload state before retrying.' }, 412);
      if (![200, 201].includes(result.status)) return reply({ error: 'storage_unavailable' }, 502);
      return reply({ saved: true, ...(result.unitRevisions && { unitRevisions: result.unitRevisions }) }, 200, result.etag ? { etag: result.etag, 'x-plotflow-state-etag': result.etag } : {});
    } catch {
      return reply({ error: 'storage_unavailable' }, 502);
    }
  };
}

export default { fetch: createApp() };

