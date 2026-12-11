import { isDesignStorageKey } from './design-storage.js';
import { verifyAccessJwt, projectRole, AccessConfigError } from './auth.js';
import { readState, writeState } from './azure.js';
import { testPage } from './test-page.js';
import { WORKFLOW_KEY, artworkActor, artworkBaseRevision, profileView, readWorkflow, updateArtwork } from './artwork-workflow.js';

const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});
const deny = (status, code) => json({ error: code }, status);
const DESIGN_SAVE_META = 'plotflow-design-save-meta-v1';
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

const MAX_STATE_BYTES = 256 * 1024;
const PRODUCTION_ORIGIN = 'https://plotflow.phongtran.tech';
const STAGING_UI_ORIGIN = 'https://plotflow-ui-staging.phongtran7076.workers.dev';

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

export function createApp({ authenticate = verifyAccessJwt, read = readState, write = writeState } = {}) {
  return async function handle(request, workerEnv) {
    const url = new URL(request.url);
    const production = url.origin === PRODUCTION_ORIGIN;
    const stagingUI = url.origin === STAGING_UI_ORIGIN;
    // The production UI forwards requests through a Worker service binding.
    // Keep the production audience, ACL and allowed origin scoped to that host.
    const env = production ? {
      ...workerEnv,
      ACCESS_AUD: workerEnv.PRODUCTION_ACCESS_AUD,
      PROJECT_ACL_JSON: workerEnv.PRODUCTION_PROJECT_ACL_JSON,
      ALLOWED_ORIGINS: '',
    } : stagingUI ? { ...workerEnv, ACCESS_AUD: workerEnv.STAGING_UI_ACCESS_AUD, ALLOWED_ORIGINS: '' } : workerEnv;
    const origin = request.headers.get('Origin');
    const permitted = allowedOrigin(request, env);
    if (origin && !permitted) return deny(403, 'origin_not_allowed');
    // Cross-origin staging UI requests use Cloudflare Access cookies. Expose the
    // strong Azure ETag so the browser can send it back in If-Match on PUT.
    const cors = permitted ? {
      'access-control-allow-origin': permitted,
      'access-control-allow-credentials': 'true',
      'access-control-expose-headers': 'etag, x-plotflow-state-etag, x-plotflow-state-role, x-plotflow-design-save',
      'vary': 'Origin',
    } : {};
    const reply = (data, status = 200, headers = {}) => json(data, status, { ...cors, ...headers });
    if (request.method === 'OPTIONS') {
      if (!permitted) return deny(403, 'origin_not_allowed');
      return new Response(null, {
        status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, PUT, OPTIONS',
          'access-control-allow-headers': 'content-type, if-match', 'access-control-max-age': '600' },
      });
    }
    const path = url.pathname;
    const match = /^\/v1\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)\/state$/.exec(path);
    if ((production || stagingUI) && !match) return reply({ error: 'not_found' }, 404);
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
    if (!match) return reply({ error: 'not_found' }, 404);
    const manualDesign = production && match[1] === 'vinhomes-saigon-park';
    const designSave = url.searchParams.get('design-save') === '1';
    if (designSave && !manualDesign) return reply({ error: 'not_found' }, 404);
    if (designSave && (request.method !== 'PUT' || origin !== url.origin)) {
      return reply({ error: 'invalid_design_request' }, 403);
    }
    const workflowRequest = !designSave && (stagingUI || production) && url.searchParams.get('workflow') === '1';
    const methods = workflowRequest ? ['GET', 'POST'] : ['GET', 'PUT'];
    if (!methods.includes(request.method)) return reply({ error: 'method_not_allowed' }, 405, { allow: methods.join(', ') });
    if (workflowRequest && request.method === 'POST' && origin !== url.origin) return reply({ error: 'origin_not_allowed' }, 403);
    let identity;
    try { identity = await authenticate(request, env); }
    catch (error) { return reply({ error: error instanceof AccessConfigError ? 'access_config_invalid' : 'authentication_unavailable' }, 503); }
    if (!identity) return reply({ error: 'unauthorized' }, 401);
    let role;
    try { role = projectRole(env, match[1], identity); }
    catch { return reply({ error: 'authorization_unavailable' }, 503); }
    if (!role || (request.method !== 'GET' && role === 'viewer')) return reply({ error: 'forbidden' }, 403);
    try {
      if (request.method === 'GET') {
        const result = await read(env, match[1]);
        if (result.status !== 200) return reply({ error: 'storage_unavailable' }, 502);
        if (!validateState(result.state, match[1]) || !result.etag) return reply({ error: 'invalid_storage_state' }, 502);
        const data = workflowRequest
          ? { ...profileView(readWorkflow(result.state.storage), await artworkActor(identity), role, url.searchParams.get('unit')),
              baseRevision: await artworkBaseRevision(result.state.storage) }
          : result.state;
        return reply(data, 200, { etag: result.etag, 'x-plotflow-state-etag': result.etag, 'x-plotflow-state-role': role, ...(manualDesign && !workflowRequest && { 'x-plotflow-design-save': '1' }) });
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
      if (!designSave && !workflowRequest && !validateState(payload, match[1])) return reply({ error: 'invalid_state' }, 400);
      const current = await read(env, match[1]);
      if (current.status !== 200 || !validateState(current.state, match[1]) || !current.etag) {
        return reply({ error: 'storage_unavailable' }, 502);
      }
      if (current.etag !== etag) return reply({ error: 'version_conflict' }, 412);
      let data = { saved: true };
      if (designSave) {
        const changes = payload?.changes;
        if (!isRecord(changes) || !Object.keys(changes).length || !Object.entries(changes).every(
          ([key, value]) => isDesignStorageKey(match[1], key) && validDesignValue(value),
        )) return reply({ error: 'invalid_design_save' }, 400);
        const updatedAt = new Date().toISOString();
        const storage = { ...current.state.storage };
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) delete storage[key];
          else storage[key] = value;
        }
        storage[DESIGN_SAVE_META] = JSON.stringify({
          by: String(identity.name || identity.email || 'Editor').trim().slice(0, 120) || 'Editor',
          at: updatedAt,
        });
        payload = { ...current.state, updatedAt, storage };
        data = payload;
      } else if (workflowRequest) {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return reply({ error: 'invalid_artwork_action' }, 400);
        const actor = await artworkActor(identity);
        const workflow = readWorkflow(current.state.storage);
        const at = new Date().toISOString();
        const outcome = updateArtwork(workflow, payload, actor, at);
        if (outcome.error) return reply({ error: outcome.error }, outcome.status);
        const serialized = JSON.stringify(workflow);
        if (new TextEncoder().encode(serialized).byteLength > 96 * 1024) {
          return reply({ error: 'workflow_capacity' }, 413);
        }
        data = profileView(workflow, actor, role, payload.unit);
        payload = { ...current.state, updatedAt: at, storage: { ...current.state.storage, [WORKFLOW_KEY]: serialized } };
      } else {
        if (Object.hasOwn(current.state.storage, WORKFLOW_KEY)) payload.storage[WORKFLOW_KEY] = current.state.storage[WORKFLOW_KEY];
        else delete payload.storage[WORKFLOW_KEY];
        if (manualDesign) {
          if (Object.hasOwn(current.state.storage, DESIGN_SAVE_META)) payload.storage[DESIGN_SAVE_META] = current.state.storage[DESIGN_SAVE_META];
          else delete payload.storage[DESIGN_SAVE_META];
        }
      }
      if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > MAX_STATE_BYTES) return reply({ error: 'too_large' }, 413);
      const result = await write(env, match[1], payload, etag);
      if (result.status === 412) return reply({ error: 'version_conflict', message: 'Reload state before retrying.' }, 412);
      if (![200, 201].includes(result.status)) return reply({ error: 'storage_unavailable' }, 502);
      return reply(data, 200, result.etag ? { etag: result.etag, 'x-plotflow-state-etag': result.etag } : {});
    } catch {
      return reply({ error: 'storage_unavailable' }, 502);
    }
  };
}

export default { fetch: createApp() };
