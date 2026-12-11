export const STAGING_UI_ORIGIN = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
export const PRESENCE_ROUTE = /^\/v1\/projects\/(vinhomes-saigon-park)\/units\/([A-Z0-9][A-Z0-9-]{0,31})\/(presence|cursor)$/;

const activities = new Set(['view', 'layout', 'lot', 'house', 'amenity', 'logo']);
const activityDetails = new Map([
  ['amenity', new Set(['amenity1', 'amenity2'])],
  ['lot', new Set(['lot-pin', 'lot-draw', 'lot-shape', 'lot-pan'])],
]);
const visitPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// A background tab can run its heartbeat on a one-minute timer.
const presenceTtl = 75_000;
const closedVisitTtl = 16_000;
const maxVisits = 128;
const headers = { 'cache-control': 'no-store' };

export async function updateUnitPresence(request, env, identity, role, projectId, unitCode, mode = 'presence') {
  const visit = request.headers.get('X-PlotFlow-Visit');
  const leaving = request.method === 'DELETE';
  const activity = request.headers.get('X-PlotFlow-Activity');
  if (mode !== 'cursor' && (!visitPattern.test(visit) || (!leaving && !activities.has(activity)))) {
    return Response.json({ error: 'invalid_presence' }, { status: 400, headers });
  }
  if (!env.UNIT_PRESENCE) {
    return Response.json({ error: 'presence_unavailable' }, { status: 503, headers });
  }

  const bytes = new TextEncoder().encode(JSON.stringify([projectId, identity.id]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const localName = identity.email.split('@')[0].replace(/[._+-]+/g, ' ').trim();
  const displayName = identity.displayName?.slice(0, 60) || (/\p{L}/u.test(localName) ? localName.slice(0, 36) : `Thành viên ${id.slice(0, 4).toUpperCase()}`);
  const scope = new URL(request.url).origin === STAGING_UI_ORIGIN ? '' : 'production/';
  const room = env.UNIT_PRESENCE.get(env.UNIT_PRESENCE.idFromName(`${scope}${projectId}/${unitCode}`));
  if (mode === 'cursor') {
    return room.fetch('https://presence.internal/cursor', {
      headers: {
        Upgrade: 'websocket', 'X-Cursor-Id': id, 'X-Cursor-Name': encodeURIComponent(displayName),
        'X-Cursor-Expires': String(Math.min(identity.expiresAt || Infinity, Date.now() + 15 * 60_000)),
      },
    });
  }
  const requestedDetail = request.headers.get('X-PlotFlow-Activity-Detail');
  const detail = role !== 'viewer' && activityDetails.get(activity)?.has(requestedDetail) ? requestedDetail : undefined;
  const cursorHeader = request.headers.get('X-PlotFlow-Cursor');
  const cursor = cursorHeader === null ? undefined : parseCursor(cursorHeader);
  return room.fetch('https://presence.internal/', {
    method: 'POST',
    body: JSON.stringify({ visit, id, displayName, activity: role === 'viewer' ? 'view' : activity, detail, leaving, cursor }),
  });
}

export function parseCursor(message) {
  if (typeof message !== 'string' || message.length > 180) return undefined;
  try {
    const value = JSON.parse(message);
    if (value === null) return null;
    if (!['detail', 'lot', 'layout', 'house', 'amenity1', 'amenity2', 'logo', 'workspace'].includes(value?.surface)
      || ![value.x, value.y].every(number => Number.isFinite(number) && number >= 0 && number <= 1)) return undefined;
    const { surface, x, y, viewportX, viewportY } = value;
    const hasViewport = [viewportX, viewportY].every(number => Number.isFinite(number) && number >= 0 && number <= 1);
    return {
      surface, x, y,
      ...(hasViewport && { viewportX, viewportY }),
      ...(value.paused === true && { paused: true }),
      ...(value.pressed === true && value.paused !== true && { pressed: true }),
    };
  } catch {
    return undefined;
  }
}

export class UnitPresenceRoom {
  constructor(state) {
    this.state = state;
  }

  openCursor(request) {
    if (this.state.getWebSockets().length >= maxVisits) {
      return new Response(null, { status: 429, headers });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server);
    server.serializeAttachment({
      id: request.headers.get('X-Cursor-Id'),
      name: decodeURIComponent(request.headers.get('X-Cursor-Name')),
      expiresAt: Number(request.headers.get('X-Cursor-Expires')),
      lastSent: 0,
    });
    return new Response(null, { status: 101, webSocket: client });
  }

  relayCursor(source, cursor) {
    const sender = source.deserializeAttachment();
    if (!sender) return;
    const message = JSON.stringify({ id: sender.id, name: sender.name, cursor });
    for (const socket of this.state.getWebSockets()) {
      const recipient = socket.deserializeAttachment();
      if (socket === source || !recipient || recipient.id === sender.id) continue;
      if (recipient.expiresAt <= Date.now()) {
        socket.close(4001, 'Reconnect identity');
        continue;
      }
      if (socket.readyState === 1) {
        try { socket.send(message); } catch { /* The peer may be closing. */ }
      }
    }
  }

  webSocketMessage(socket, message) {
    const peer = socket.deserializeAttachment();
    const now = Date.now();
    if (!peer || peer.expiresAt <= now) {
      socket.close(4001, 'Reconnect identity');
      return;
    }
    const cursor = parseCursor(message);
    if (cursor === undefined) return;
    if (cursor?.pressed) {
      if (now - (peer.lastPress ?? 0) < 120) return;
      peer.lastPress = now;
    } else if (cursor && now - peer.lastSent < 65) return;
    peer.lastSent = now;
    socket.serializeAttachment(peer);
    this.relayCursor(socket, cursor);
  }

  webSocketClose(socket) {
    this.relayCursor(socket, null);
  }

  sessions = new Map();
  closedSessions = new Map();

  async fetch(request) {
    if (new URL(request.url).pathname === '/cursor' && request.headers.get('Upgrade') === 'websocket') {
      return this.openCursor(request);
    }
    const { visit, id, displayName, activity, detail, leaving, cursor } = await request.json();
    const now = Date.now();
    for (const [key, session] of this.sessions) {
      if (session.expiresAt <= now) this.sessions.delete(key);
    }
    for (const [key, expiresAt] of this.closedSessions) {
      if (expiresAt <= now) this.closedSessions.delete(key);
    }

    const key = `${id}/${visit}`;
    if (leaving) {
      this.sessions.delete(key);
      if (!this.closedSessions.has(key) && this.closedSessions.size >= maxVisits) {
        this.closedSessions.delete(this.closedSessions.keys().next().value);
      }
      this.closedSessions.set(key, now + closedVisitTtl);
      return new Response(null, { status: 204, headers });
    }
    if (this.closedSessions.has(key)) return new Response(null, { status: 204, headers });
    if (!this.sessions.has(key) && this.sessions.size >= maxVisits) {
      return Response.json({ error: 'presence_room_full' }, { status: 429, headers });
    }
    const previous = this.sessions.get(key);
    const pointer = cursor === undefined ? previous?.pointer
      : cursor ? { cursor, at: now } : undefined;
    this.sessions.set(key, { id, displayName, activity, detail, pointer, expiresAt: now + presenceTtl });
    const participants = new Map();
    const pointers = new Map();
    for (const session of this.sessions.values()) {
      if (session.id === id) continue;
      if (session.pointer && (pointers.get(session.id)?.at ?? -1) < session.pointer.at) {
        pointers.set(session.id, session.pointer);
      }
      const existing = participants.get(session.id);
      if (!existing || (existing.activity === 'view' && session.activity !== 'view')
        || ((existing.activity === 'view') === (session.activity === 'view') && existing.expiresAt <= session.expiresAt)) {
        participants.set(session.id, session);
      }
    }
    return Response.json({
      participants: [...participants.values()].map(({ id, displayName, activity, detail }) => ({
        id, displayName, activity, detail, cursor: pointers.get(id)?.cursor,
      })),
    }, { headers });
  }
}
