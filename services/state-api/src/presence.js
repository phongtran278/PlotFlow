export const STAGING_UI_ORIGIN = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
export const PRESENCE_ROUTE = /^\/v1\/projects\/(vinhomes-saigon-park)\/units\/([A-Z0-9][A-Z0-9-]{0,31})\/presence$/;

const activities = new Set(['view', 'layout', 'lot', 'house', 'amenity', 'logo']);
const visitPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// A background tab can run its heartbeat on a one-minute timer.
const presenceTtl = 75_000;
const closedVisitTtl = 16_000;
const maxVisits = 128;
const headers = { 'cache-control': 'no-store' };

export async function updateUnitPresence(request, env, identity, role, projectId, unitCode) {
  const visit = request.headers.get('X-PlotFlow-Visit');
  const leaving = request.method === 'DELETE';
  const activity = request.headers.get('X-PlotFlow-Activity');
  if (!visitPattern.test(visit) || (!leaving && !activities.has(activity))) {
    return Response.json({ error: 'invalid_presence' }, { status: 400, headers });
  }
  if (!env.UNIT_PRESENCE) {
    return Response.json({ error: 'presence_unavailable' }, { status: 503, headers });
  }

  const bytes = new TextEncoder().encode(JSON.stringify([projectId, identity.id]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const localName = identity.email.split('@')[0].replace(/[._+-]+/g, ' ').trim();
  const displayName = /\p{L}/u.test(localName) ? localName.slice(0, 36) : `Thành viên ${id.slice(0, 4).toUpperCase()}`;
  const room = env.UNIT_PRESENCE.get(env.UNIT_PRESENCE.idFromName(`${projectId}/${unitCode}`));
  return room.fetch('https://presence.internal/', {
    method: 'POST',
    body: JSON.stringify({ visit, id, displayName, activity: role === 'viewer' ? 'view' : activity, leaving }),
  });
}

export class UnitPresenceRoom {
  sessions = new Map();
  closedSessions = new Map();

  async fetch(request) {
    const { visit, id, displayName, activity, leaving } = await request.json();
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
    this.sessions.set(key, { id, displayName, activity, expiresAt: now + presenceTtl });
    const participants = new Map();
    for (const session of this.sessions.values()) {
      if (session.id === id) continue;
      const existing = participants.get(session.id);
      if (!existing || (existing.activity === 'view' && session.activity !== 'view')
        || ((existing.activity === 'view') === (session.activity === 'view') && existing.expiresAt <= session.expiresAt)) {
        participants.set(session.id, session);
      }
    }
    return Response.json({
      participants: [...participants.values()].map(({ id, displayName, activity }) => ({ id, displayName, activity })),
    }, { headers });
  }
}
