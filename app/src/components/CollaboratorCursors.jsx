import { useEffect, useState } from "react";
import { getPresenceLabel, PresenceAvatar } from "./UnitPresence.jsx";
import "./CollaboratorCursors.css";

const cursorOrigin = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const cursorLifetime = 4000;
const sendInterval = 80;

const activitiesBySurface = { detail: "view", amenity1: "amenity", amenity2: "amenity" };

export default function CollaboratorCursors({ projectId, unitCode, surface, surfaceRef, cursorRef, participants }) {
  const [peers, setPeers] = useState({});
  const path = globalThis.location?.origin === cursorOrigin
    && projectId === "vinhomes-saigon-park" && /^[A-Z0-9][A-Z0-9-]{0,31}$/.test(unitCode || "")
    ? `/v1/projects/${projectId}/units/${unitCode}/cursor` : "";

  useEffect(() => {
    setPeers({});
    const area = surfaceRef.current;
    if (!path || !surface || !area) return;
    let socket;
    let retry;
    let stopped = false;
    let sent = false;
    let lastSent = 0;

    function connect() {
      if (stopped) return;
      socket = new WebSocket(new URL(path, cursorOrigin.replace("https:", "wss:")));
      socket.addEventListener("message", ({ data }) => {
        if (stopped) return;
        try {
          const { id, name, cursor } = JSON.parse(data);
          if (typeof id !== "string" || typeof name !== "string") return;
          setPeers(previous => {
            const next = { ...previous };
            if (cursor && [cursor.x, cursor.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
              const at = Date.now();
              next[id] = {
                name, cursor, expires: at + cursorLifetime,
                pressAt: cursor.pressed ? at : previous[id]?.pressAt,
              };
            } else if (Object.hasOwn(next, id)) {
              delete next[id];
            } else {
              return previous;
            }
            return next;
          });
        } catch { /* Ignore invalid frames. */ }
      });
      socket.addEventListener("close", () => {
        if (stopped) return;
        sent = false;
        setPeers({});
        retry = window.setTimeout(connect, 5000);
      });
    }

    function sendPointer(event, pressed = false) {
      const now = performance.now();
      if (event.pointerType === "touch" || (!pressed && now - lastSent < sendInterval)) return;
      const { left, top, width, height } = area.getBoundingClientRect();
      if (!width || !height) return;
      const x = (event.clientX - left) / width;
      const y = (event.clientY - top) / height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      lastSent = now;
      const cursor = { surface, x, y, ...(pressed && { pressed: true }) };
      if (cursorRef) cursorRef.current = { at: Date.now(), value: cursor };
      if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount <= 4096) {
        socket.send(JSON.stringify(cursor));
        sent = true;
      }
    }

    const move = event => sendPointer(event);
    const press = event => {
      if (event.button === 0) sendPointer(event, true);
    };

    function leave() {
      if (cursorRef?.current?.value?.surface === surface) {
        cursorRef.current = { at: Date.now(), value: null };
      }
      if (sent && socket?.readyState === WebSocket.OPEN) socket.send("null");
      sent = false;
    }

    const expire = window.setInterval(() => {
      setPeers(previous => {
        const entries = Object.entries(previous);
        const now = Date.now();
        const active = entries.filter(([, peer]) => peer.expires > now);
        return active.length === entries.length ? previous : Object.fromEntries(active);
      });
    }, 1000);

    connect();
    area.addEventListener("pointermove", move, { passive: true });
    area.addEventListener("pointerdown", press, { capture: true, passive: true });
    area.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => {
      stopped = true;
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerdown", press, true);
      area.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      window.clearTimeout(retry);
      window.clearInterval(expire);
      leave();
      socket?.close();
    };
  }, [path, surface, surfaceRef, cursorRef]);

  if (!path || !surface) return null;
  const people = new Map(participants?.map(person => [person.id, person]));
  const visible = new Map((participants || []).filter(person => person.cursor).map(person => [
    person.id, { name: person.displayName, cursor: person.cursor },
  ]));
  for (const [id, peer] of Object.entries(peers)) visible.set(id, peer);
  const sameSurface = [...visible].filter(([, peer]) => peer.cursor.surface === surface);
  return <div className="pf-cursor-layer" aria-hidden="true">
    {sameSurface.map(([id, { name, cursor, pressAt }]) => {
      const person = people.get(id);
      const activity = activitiesBySurface[surface] || surface;
      const detail = person?.activity === activity ? person.detail : null;
      const color = (Number.parseInt(id[0], 16) || 0) % 4;
      const label = person?.activity === "view" && !detail
        ? getPresenceLabel("view")
        : getPresenceLabel(activity, detail || surface);
      const labelPosition = cursor.x > 0.65 ? " pf-cursor-label-left" : "";
      const verticalLabelPosition = cursor.y > 0.83 ? " pf-cursor-label-above" : "";
      return <div key={id} className={`pf-live-cursor pf-live-cursor--${color}`}
        style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}>
        <i />
        {pressAt != null && <em key={pressAt} className="pf-cursor-press" />}
        <div className={`pf-cursor-label${labelPosition}${verticalLabelPosition}`}>
          <PresenceAvatar participant={{ id, displayName: person?.displayName || name }} />
          <div className="pf-cursor-text">
            <strong>{person?.displayName || name}</strong>
            <small>{label}</small>
          </div>
        </div>
      </div>;
    })}
  </div>;
}
