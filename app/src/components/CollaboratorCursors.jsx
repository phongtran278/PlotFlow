import { useEffect, useState } from "react";
import "./CollaboratorCursors.css";

const cursorOrigin = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const cursorLifetime = 4000;
const sendInterval = 80;

export default function CollaboratorCursors({ projectId, unitCode, surface, surfaceRef }) {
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
            if (cursor?.surface === surface && [cursor.x, cursor.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
              next[id] = { name, cursor, expires: Date.now() + cursorLifetime };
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

    function move(event) {
      const now = performance.now();
      if (event.pointerType === "touch" || socket?.readyState !== WebSocket.OPEN || now - lastSent < sendInterval) return;
      const { left, top, width, height } = area.getBoundingClientRect();
      if (!width || !height) return;
      const x = (event.clientX - left) / width;
      const y = (event.clientY - top) / height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      lastSent = now;
      if (socket.bufferedAmount > 4096) return;
      socket.send(JSON.stringify({ surface, x, y }));
      sent = true;
    }

    function leave() {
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
    area.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => {
      stopped = true;
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      window.clearTimeout(retry);
      window.clearInterval(expire);
      leave();
      socket?.close();
    };
  }, [path, surface, surfaceRef]);

  return <div className="pf-cursor-layer" aria-hidden="true">
    {Object.entries(peers).map(([id, peer]) => (
      <div key={id} className={`pf-live-cursor pf-live-cursor--${Number.parseInt(id[0], 16) % 4}`}
        style={{ left: `${peer.cursor.x * 100}%`, top: `${peer.cursor.y * 100}%` }}>
        <i />
        <span className={peer.cursor.x > 0.7 ? "pf-cursor-label-left" : undefined}>{peer.name} đang thao tác</span>
      </div>
    ))}
  </div>;
}
