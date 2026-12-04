import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/index.js';
import { STAGING_UI_ORIGIN, UnitPresenceRoom, parseCursor } from '../src/presence.js';

const project = 'vinhomes-saigon-park';
const production = 'https://plotflow.phongtran.tech';
const sessions = {
  designer: { id: 'one', email: 'phan.an@example.test' },
  viewer: { id: 'two', email: 'kim@example.test' },
  outsider: { id: 'three', email: 'stranger@example.test' },
};
function fixture() {
  const rooms = new Map();
  const env = {
    ACCESS_AUD: 'api-audience',
    STAGING_UI_ACCESS_AUD: 'ui-audience',
    PRODUCTION_UI_ACCESS_AUD: 'production-audience',
    ALLOWED_ORIGINS: STAGING_UI_ORIGIN,
    PRODUCTION_PROJECT_ACL_JSON: JSON.stringify({ [project]: { [sessions.designer.email]: 'editor' } }),
    PROJECT_ACL_JSON: JSON.stringify({ [project]: {
      [sessions.designer.email]: 'editor',
      [sessions.viewer.email]: 'viewer',
    } }),
    UNIT_PRESENCE: {
      idFromName: name => name,
      get(name) {
        if (!rooms.has(name)) rooms.set(name, new UnitPresenceRoom());
        return { fetch: (url, options) => rooms.get(name).fetch(new Request(url, options)) };
      },
    },
  };
  const handle = createApp({
    authenticate: (request, settings) => {
      assert.equal(settings.ACCESS_AUD, new URL(request.url).origin === production ? 'production-audience' : 'ui-audience');
      return sessions[request.headers.get('test-user')];
    },
  });
  function poll(user, visit, {
    activity = 'view', unit = 'TL6-23', method = 'POST', origin = STAGING_UI_ORIGIN,
    host = STAGING_UI_ORIGIN, settings = env, cursor, detail,
  } = {}) {
    return handle(new Request(`${host}/v1/projects/${project}/units/${unit}/presence`, {
      method,
      headers: {
        'test-user': user, ...(origin ? { Origin: origin } : {}),
        'X-PlotFlow-Visit': visit, 'X-PlotFlow-Activity': activity,
        ...(detail !== undefined && { 'X-PlotFlow-Activity-Detail': detail }),
        ...(cursor !== undefined && { 'X-PlotFlow-Cursor': JSON.stringify(cursor) }),
      },
    }), settings);
  }
  return { env, poll, rooms };
}

test('active collaborators are private to the same unit, with viewer roles enforced', async () => {
  const { poll } = fixture();
  const editorVisit = crypto.randomUUID();
  const viewerVisit = crypto.randomUUID();
  await poll('designer', editorVisit, { activity: 'layout' });
  await poll('designer', crypto.randomUUID());
  const response = await poll('viewer', viewerVisit, { activity: 'layout', origin: null });
  const { participants } = await response.json();
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(participants.map(({ displayName, activity }) => ({ displayName, activity })), [
    { displayName: 'phan an', activity: 'layout' },
  ]);
  assert.match(participants[0].id, /^[0-9a-f]{64}$/);
  assert.deepEqual((await (await poll('designer', editorVisit)).json()).participants.map(p => p.activity), ['view']);
  assert.deepEqual((await (await poll('viewer', viewerVisit, { unit: 'TL6-24' })).json()).participants, []);
});

test('closed or expired visits disappear without a workspace write', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 500 });
  const { poll } = fixture();
  const editorVisit = crypto.randomUUID();
  const viewerVisit = crypto.randomUUID();
  await poll('designer', editorVisit);
  assert.equal((await poll('designer', editorVisit, { method: 'DELETE' })).status, 204);
  assert.equal((await poll('designer', editorVisit)).status, 204);
  assert.deepEqual((await (await poll('viewer', viewerVisit)).json()).participants, []);
  await poll('designer', crypto.randomUUID());
  t.mock.timers.tick(60_000);
  assert.equal((await (await poll('viewer', viewerVisit)).json()).participants.length, 1);
  t.mock.timers.tick(15_001);
  assert.deepEqual((await (await poll('viewer', viewerVisit)).json()).participants, []);
});

test('only the staged UI and authorized project members can open a presence room', async () => {
  const { env, poll, rooms } = fixture();
  const visit = crypto.randomUUID();
  assert.equal((await poll('unknown', visit)).status, 401);
  assert.equal((await poll('outsider', visit)).status, 403);
  assert.equal((await poll('designer', visit, { origin: 'https://other.example' })).status, 403);
  assert.equal((await poll('designer', visit, { host: 'https://api.example' })).status, 404);
  assert.equal((await poll('designer', visit, { settings: { ...env, PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS: '1' } })).status, 503);
  assert.equal((await poll('designer', visit, { activity: 'arbitrary' })).status, 400);
  assert.equal((await poll('designer', visit, { unit: 'tl6-23' })).status, 404);
  assert.equal(rooms.size, 0);
});

test('live cursor frames carry only validated coordinates and never override identity', () => {
  const allowed = { surface: "amenity1", x: 0.2, y: 0.8 };
  assert.deepEqual(parseCursor(JSON.stringify({ ...allowed, name: "fake" })), allowed);
  const viewport = { viewportX: 0.76, viewportY: 0.12 };
  assert.deepEqual(parseCursor(JSON.stringify({ ...allowed, ...viewport })), { ...allowed, ...viewport });
  assert.deepEqual(parseCursor(JSON.stringify({ ...allowed, viewportX: 1.1, viewportY: 0.12 })), allowed);
  assert.deepEqual(parseCursor(JSON.stringify({ ...allowed, ...viewport, surface: 'workspace' })),
    { ...allowed, ...viewport, surface: 'workspace' });
  assert.equal(parseCursor("null"), null);
  for (const invalid of [
    "{", "[]", JSON.stringify({ ...allowed, x: "0.2" }),
    JSON.stringify({ ...allowed, y: 1.1 }),
    JSON.stringify({ ...allowed, surface: "other" }),
  ]) assert.equal(parseCursor(invalid), undefined);
});

test('the presence poll retains the last pointer until the editor leaves the unit room', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 500 });
  const { poll } = fixture();
  const editor = crypto.randomUUID();
  const viewer = crypto.randomUUID();
  const cursor = { surface: "amenity2", x: 0.3, y: 0.4 };
  await poll('designer', editor, { activity: 'amenity', cursor });
  const same = await (await poll('viewer', viewer)).json();
  assert.deepEqual(same.participants[0].cursor, cursor);
  assert.deepEqual((await (await poll('viewer', viewer, { unit: 'TL6-24' })).json()).participants, []);
  const parked = { ...cursor, paused: true };
  await poll('designer', editor, { cursor: { ...parked, pressed: true } });
  t.mock.timers.tick(60_000);
  assert.deepEqual((await (await poll('viewer', viewer)).json()).participants[0].cursor, parked);
  await poll('designer', editor, { method: 'DELETE' });
  assert.deepEqual((await (await poll('viewer', viewer)).json()).participants, []);
});

test('activity details distinguish tools without allowing custom text or viewer edits', async () => {
  const { poll } = fixture();
  const editor = crypto.randomUUID();
  const viewer = crypto.randomUUID();
  await poll('designer', editor, { activity: 'amenity', detail: 'amenity2' });
  const view = async () => (await (await poll('viewer', viewer)).json()).participants[0];
  assert.equal((await view()).detail, 'amenity2');
  await poll('designer', editor, { activity: 'lot', detail: 'lot-pin' });
  assert.equal((await view()).detail, 'lot-pin');
  await poll('designer', editor, { activity: 'lot', detail: 'amenity2' });
  assert.equal((await view()).detail, undefined);
  await poll('designer', editor, { activity: 'lot', detail: 'arbitrary text' });
  assert.equal((await view()).detail, undefined);
  await poll('viewer', viewer, { activity: 'lot', detail: 'lot-draw' });
  const participant = (await (await poll('designer', editor)).json()).participants[0];
  assert.equal(participant.activity, 'view');
  assert.equal(participant.detail, undefined);
});

test('a cursor press is delivered immediately after motion and has its own rate limit', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 500 });
  const frames = [];
  const socket = (id, receive) => {
    let attachment = { id, name: id, expiresAt: 1000, lastSent: 0 };
    return {
      readyState: 1,
      deserializeAttachment: () => attachment,
      serializeAttachment: value => { attachment = value; },
      send: receive,
    };
  };
  const sender = socket('editor');
  const other = socket('viewer', value => frames.push(JSON.parse(value)));
  const room = new UnitPresenceRoom({ getWebSockets: () => [sender, other] });
  const cursor = { surface: 'detail', x: 0.2, y: 0.8 };
  room.webSocketMessage(sender, JSON.stringify(cursor));
  room.webSocketMessage(sender, JSON.stringify({ ...cursor, pressed: true, name: 'ignored' }));
  room.webSocketMessage(sender, JSON.stringify({ ...cursor, pressed: true }));
  assert.deepEqual(frames.map(frame => frame.cursor), [cursor, { ...cursor, pressed: true }]);
  assert.equal(frames[1].name, 'editor');
  assert.equal(parseCursor(JSON.stringify({ ...cursor, pressed: 'true' })).pressed, undefined);
});

test('production presence uses its access audience and a separate room', async () => {
  const { poll, rooms } = fixture();
  const visit = crypto.randomUUID();
  const options = { host: production, origin: production };
  assert.equal((await poll('designer', visit)).status, 200);
  assert.equal((await poll('designer', visit, options)).status, 200);
  assert.equal((await poll('viewer', visit, options)).status, 403);
  assert.equal((await poll('designer', visit, { ...options, origin: STAGING_UI_ORIGIN })).status, 404);
  assert.deepEqual([...rooms.keys()], [
    project + '/TL6-23',
    'production/' + project + '/TL6-23',
  ]);
});
