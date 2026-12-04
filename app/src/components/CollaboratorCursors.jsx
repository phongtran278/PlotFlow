import { t as uiText } from "../i18n/language.js";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getPresenceLabel, PresenceAvatar } from "./UnitPresence.jsx";
import "./CollaboratorCursors.css";

const collaborationOrigins = new Set([
  "https://plotflow-ui-staging.phongtran7076.workers.dev",
  "https://plotflow.phongtran.tech",
]);
const cursorLifetime = 8000;
const heartbeatInterval = 1500;
const sendInterval = 80;

const activitiesBySurface = { workspace: "view", detail: "view", amenity1: "amenity", amenity2: "amenity" };
const validCoordinates = coordinates => coordinates.every(n => Number.isFinite(n) && n >= 0 && n <= 1);

function publishPointer(socket, cursor) {
  if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount <= 4096) {
    socket.send(JSON.stringify(cursor));
  }
}

function parkPointer(cursorRef, socket) {
  const cursor = cursorRef.current;
  if (!cursor || cursor.paused) return;
  cursorRef.current = { ...cursor, paused: true };
  publishPointer(socket, cursorRef.current);
}

export function useCollaboratorCursors(projectId, unitCode, cursorRef) {
  const [peers, setPeers] = useState({});
  const socketRef = useRef(null);
  const path = collaborationOrigins.has(globalThis.location?.origin)
    && projectId === "vinhomes-saigon-park" && /^[A-Z0-9][A-Z0-9-]{0,31}$/.test(unitCode || "")
    ? `/v1/projects/${projectId}/units/${unitCode}/cursor` : "";

  useEffect(() => {
    setPeers({});
    if (!path) return;
    let socket;
    let retry;
    let stopped = false;

    function heartbeat() {
      if (document.visibilityState === "visible" && cursorRef.current) publishPointer(socket, cursorRef.current);
    }

    function visibilityChanged() {
      if (document.visibilityState === "hidden") parkPointer(cursorRef, socket);
    }

    function leaveArtwork() {
      cursorRef.current = null;
      publishPointer(socket, null);
    }

    function connect() {
      if (stopped) return;
      socket = new WebSocket(new URL(path, globalThis.location.origin.replace("https:", "wss:")));
      socketRef.current = socket;
      socket.addEventListener("open", heartbeat);
      socket.addEventListener("message", ({ data }) => {
        if (stopped) return;
        try {
          const { id, name, cursor } = JSON.parse(data);
          if (typeof id !== "string" || typeof name !== "string") return;
          setPeers(previous => {
            const next = { ...previous };
            if (cursor && validCoordinates([cursor.x, cursor.y])) {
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
        socketRef.current = null;
        retry = window.setTimeout(connect, 5000);
      });
    }

    const expire = window.setInterval(() => {
      setPeers(previous => {
        const entries = Object.entries(previous);
        const now = Date.now();
        const active = entries.filter(([, peer]) => peer.expires > now);
        return active.length === entries.length ? previous : Object.fromEntries(active);
      });
    }, 1000);

    const heartbeatTimer = window.setInterval(heartbeat, heartbeatInterval);
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("pagehide", leaveArtwork);
    connect();
    return () => {
      stopped = true;
      leaveArtwork();
      socketRef.current = null;
      window.clearTimeout(retry);
      window.clearInterval(expire);
      window.clearInterval(heartbeatTimer);
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", leaveArtwork);
      socket?.close();
    };
  }, [path, cursorRef]);

  return { path, peers, socketRef, cursorRef };
}

export default function CollaboratorCursors({ connection, surface, surfaceRef, participants, localSurfaces, hidden = false }) {
  const viewport = surface === "workspace";
  const { path, peers, socketRef, cursorRef } = connection;
  useEffect(() => {
    const area = surfaceRef.current;
    if (!path || !surface || !area) return;
    let lastSent = -Infinity;

    function sendPointer(event, pressed = false) {
      const now = performance.now();
      if (event.pointerType === "touch" || (!pressed && now - lastSent < sendInterval)) return;
      if (viewport && event.target.closest?.("[data-collaboration-surface]")) return;
      const bounds = viewport ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
        : area.getBoundingClientRect();
      const { left, top, width, height } = bounds;
      if (!width || !height) return;
      const x = (event.clientX - left) / width;
      const y = (event.clientY - top) / height;
      const viewportX = event.clientX / window.innerWidth;
      const viewportY = event.clientY / window.innerHeight;
      if (!validCoordinates([x, y, viewportX, viewportY])) return;
      lastSent = now;
      const cursor = { surface, x, y, viewportX, viewportY };
      cursorRef.current = cursor;
      publishPointer(socketRef.current, pressed ? { ...cursor, pressed: true } : cursor);
    }

    const move = event => sendPointer(event);
    const press = event => {
      if (event.button === 0) sendPointer(event, true);
    };
    function leave() {
      if (cursorRef.current?.surface === surface) parkPointer(cursorRef, socketRef.current);
    }

    area.addEventListener("pointermove", move, { passive: true });
    area.addEventListener("pointerdown", press, { capture: true, passive: true });
    area.addEventListener("pointerleave", leave);
    return () => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerdown", press, true);
      area.removeEventListener("pointerleave", leave);
      leave();
    };
  }, [path, surface, surfaceRef, socketRef, cursorRef, viewport]);

  if (!path || !surface || hidden) return null;
  const people = new Map(participants?.map(person => [person.id, person]));
  const visible = new Map((participants || []).filter(person => person.cursor).map(person => [
    person.id, { name: person.displayName, cursor: person.cursor },
  ]));
  for (const [id, peer] of Object.entries(peers)) visible.set(id, peer);
  const displayed = [...visible].filter(([, { cursor }]) => viewport
    ? !localSurfaces.includes(cursor.surface) && validCoordinates([cursor.viewportX, cursor.viewportY])
    : cursor.surface === surface);
  const layer = <div className={`pf-cursor-layer${viewport ? " pf-cursor-layer-viewport" : ""}`} aria-hidden="true">
    {displayed.map(([id, { name, cursor, pressAt }]) => {
      const person = people.get(id);
      const peerSurface = cursor.surface;
      const x = viewport ? cursor.viewportX : cursor.x;
      const y = viewport ? cursor.viewportY : cursor.y;
      const activity = activitiesBySurface[peerSurface] || peerSurface;
      const color = (Number.parseInt(id[0], 16) || 0) % 4;
      const label = getPresenceLabel(person?.activity ?? activity, person ? person.detail : peerSurface);
      const parked = cursor.paused ? " pf-live-cursor-paused" : "";
      const labelPosition = x > 0.65 ? " pf-cursor-label-left" : "";
      const verticalLabelPosition = y > 0.83 ? " pf-cursor-label-above" : "";
      return <div key={id} className={`pf-live-cursor pf-live-cursor--${color}${parked}`}
        style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
        <i />
        {pressAt != null && <em key={pressAt} className="pf-cursor-press" />}
        <div className={`pf-cursor-label${labelPosition}${verticalLabelPosition}`}>
          <PresenceAvatar participant={{ id, displayName: person?.displayName || name }} />
          <div className="pf-cursor-text">
            <strong>{person?.displayName || name}</strong>
            <small>{label}</small>
            {cursor.paused && <small className="pf-cursor-last-position">{uiText("Vị trí cuối")}</small>}
          </div>
        </div>
      </div>;
    })}
  </div>;
  return viewport ? createPortal(layer, document.body) : layer;
}
