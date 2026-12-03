import { useEffect, useState } from "react";
import "./CollaboratorCursors.css";

const cursorOrigin = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const cursorLifetime = 4000;
const sendInterval = 80;

const toolLabels = {
  amenity1: "đang chọn tiện ích", amenity2: "đang chọn tiện ích",
  house: "đang chọn mẫu nhà", logo: "đang chọn logo",
  lot: "đang chỉnh bản đồ lô", layout: "đang sửa bố cục",
};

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
      if (event.pointerType === "touch" || now - lastSent < sendInterval) return;
      const { left, top, width, height } = area.getBoundingClientRect();
      if (!width || !height) return;
      const x = (event.clientX - left) / width;
      const y = (event.clientY - top) / height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      lastSent = now;
      const cursor = { surface, x, y };
      if (cursorRef) cursorRef.current = { at: Date.now(), value: cursor };
      if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount <= 4096) {
        socket.send(JSON.stringify(cursor));
        sent = true;
      }
    }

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
  }, [path, surface, surfaceRef, cursorRef]);

  const visible = new Map((participants || []).filter(person => person.cursor).map(person => [
    person.id, { name: person.displayName, cursor: person.cursor },
  ]));
  for (const [id, peer] of Object.entries(peers)) visible.set(id, peer);
  const sameSurface = [...visible].filter(([, peer]) => peer.cursor.surface === surface);
  const otherSurfaces = surface === "detail"
    ? [...visible].filter(([, peer]) => peer.cursor.surface !== surface && toolLabels[peer.cursor.surface])
    : [];
  return <div className="pf-cursor-layer" aria-hidden="true">
    {sameSurface.map(([id, peer]) => (
      <div key={id} className={`pf-live-cursor pf-live-cursor--${Number.parseInt(id[0], 16) % 4}`}
        style={{ left: `${peer.cursor.x * 100}%`, top: `${peer.cursor.y * 100}%` }}>
        <i />
        <span className={peer.cursor.x > 0.7 ? "pf-cursor-label-left" : undefined}>{peer.name} đang thao tác</span>
      </div>
    ))}
    {otherSurfaces.length > 0 && <div className="pf-live-cursor-tools">
      {otherSurfaces.map(([id, peer]) => <span key={id}>{peer.name} {toolLabels[peer.cursor.surface]}</span>)}
    </div>}
  </div>;
}
