import { createOverviewUnitCodeSearch } from "./overviewUnitCodeSearch.js";
import { subscribeLanguage, t } from "../i18n/language.js";
import { connectorPathSegments, connectorsConflict, countConnectorObstacleHits } from "./overviewConnectorGeometry.js";

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const valid = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
export const normalizeWaypoint = (p, f) => ({ x: (p.x - f.x) / f.width, y: (p.y - f.y) / f.height });
const worldWaypoint = (p, f) => ({ x: f.x + p.x * f.width, y: f.y + p.y * f.height });
export function cardPort(p, b) {
  const x = clamp((p.x - b.x) / Math.max(b.width, 1));
  const y = clamp((p.y - b.y) / Math.max(b.height, 1));
  const d = [x * b.width, (1 - x) * b.width, y * b.height, (1 - y) * b.height];
  switch (d.indexOf(Math.min(...d))) {
    case 0: return { x: 0, y };
    case 1: return { x: 1, y };
    case 2: return { x, y: 0 };
    default: return { x, y: 1 };
  }
}
export function snapWaypoint(p, previous) {
  const dx = p.x - previous.x, dy = p.y - previous.y;
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  const length = dx * Math.cos(a) + dy * Math.sin(a);
  return { x: previous.x + length * Math.cos(a), y: previous.y + length * Math.sin(a) };
}

export function completeConnectorRoutes(segments, autoRoutes, preferences, frame, boxes) {
  const auto = new Map((autoRoutes || []).map(r => [r.code, r]));
  return segments.map(segment => {
    const { code, a, b } = segment;
    const pref = preferences[code];
    const box = boxes.find(item => item.code === code);
    const automatic = auto.get(code);
    const manual = pref?.mode === "manual";
    const port = manual && box && valid(pref.port)
      ? { x: box.x + clamp(pref.port.x) * box.width, y: box.y + clamp(pref.port.y) * box.height } : a;
    let points = manual
      ? [port, ...(Array.isArray(pref.points) ? pref.points.filter(valid).map(p => worldWaypoint(p, frame)) : []), b]
      : automatic?.points || [a, b];
    return { code, points, segments: connectorPathSegments(points), fallback: !manual && !automatic };
  });
}

export function connectorIssues(routes, boxes, avoid = [], padding) {
  const issues = new Map(routes.map(r => [r.code, []]));
  for (const [i, route] of routes.entries()) {
    if (route.fallback) issues.get(route.code).push("Auto chưa tìm được đường");
    for (const other of routes.slice(0, i)) {
      if (route.segments.some(a => other.segments.some(b => connectorsConflict(a, b)))) {
        issues.get(route.code).push("Giao / trùng " + other.code);
        issues.get(other.code).push("Giao / trùng " + route.code);
      }
    }
    for (const box of boxes) {
      if (box.code !== route.code && countConnectorObstacleHits([route], [box], padding)) issues.get(route.code).push("Chạm card " + box.code);
    }
    if (countConnectorObstacleHits([route], avoid, padding)) issues.get(route.code).push("Chạm vùng bảo vệ");
    if (route.segments.some((a, j) => route.segments.slice(0, Math.max(0, j - 1)).some(b => connectorsConflict(a, b)))) {
      issues.get(route.code).push("Dây tự giao");
    }
  }
  return issues;
}

const clone = value => JSON.parse(JSON.stringify(value));
const ns = "http://www.w3.org/2000/svg";
function svg(tag, attrs) {
  const el = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

// Editor-only DOM: all hit targets/handles are outside the export's routed-polyline class.
export function createConnectorEditor({ onUpdate, onFocus }) {
  let state = null, open = false, selected = "", activePoint = -1, history = [], future = [], key = "";
  let overlay = null, pointer = null, preview = null;
  const panel = document.createElement("div");
  panel.className = "pf-connector-editor";
  panel.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:1200;display:none;max-width:280px;color:#1f2937;font:12px system-ui,sans-serif;background:#fff;border:1px solid #d8dce2;border-radius:12px;box-shadow:0 6px 24px #0002;padding:8px;";
  document.body.append(panel);
  const toggle = document.createElement("div");
  const selection = document.createElement("div");
  const actions = document.createElement("div");
  const select = document.createElement("select");
  select.style.cssText = "display:block;width:100%;padding:5px;margin:5px 0;border:1px solid #ddd;border-radius:6px;";
  const search = createOverviewUnitCodeSearch({
    select,
    onSelect: code => choose(code),
    labelForCode: code => code
      + (state?.preferences[code]?.locked ? " 🔒" : "")
      + (state?.issues.get(code)?.length ? " ⚠" : ""),
  });
  selection.append(search.container, select);
  panel.append(toggle, selection, actions);
  search.localize();
  const unsubscribeLanguage = subscribeLanguage(search.localize);
  const button = (label, fn, disabled = false) => {
    const el = document.createElement("button");
    el.type = "button"; el.textContent = label; el.disabled = disabled;
    el.style.cssText = "font:inherit;padding:6px 9px;margin:2px;border:1px solid #d8dce2;border-radius:6px;background:#fff;color:#1f2937;cursor:pointer;";
    if (disabled) el.style.opacity = ".45";
    el.addEventListener("click", fn); return el;
  };
  const route = () => state?.routes.find(r => r.code === selected);
  const box = () => state?.boxes.find(b => b.code === selected);
  const pref = () => state?.preferences[selected];
  function save(next) {
    history.push(clone(state.preferences)); if (history.length > 60) history.shift();
    future = []; onUpdate(next);
  }
  function change(value) {
    const next = clone(state.preferences);
    if (value) next[selected] = value; else delete next[selected];
    save(next);
  }
  function manual(points = route()?.points, locked = false) {
    if (!points || !box()) return null;
    return { mode: "manual", locked, port: { x: clamp((points[0].x - box().x) / Math.max(box().width, 1)), y: clamp((points[0].y - box().y) / Math.max(box().height, 1)) }, points: points.slice(1, -1).map(p => normalizeWaypoint(p, state.frame)) };
  }
  function followSelection(code) {
    if (code === selected || pointer) return false;
    selected = code; activePoint = -1;
    search.select(code);
    return true;
  }
  function choose(code) {
    if (pointer) return;
    followSelection(code);
    onFocus(code);
    render();
  }
  function undo(redo = false) {
    const from = redo ? future : history, to = redo ? history : future;
    if (!from.length) return false;
    to.push(clone(state.preferences)); onUpdate(from.pop()); return true;
  }
  function deletePoint() {
    const r = route();
    if (!r || pref()?.locked || activePoint <= 0 || activePoint >= r.points.length - 1) return false;
    const p = r.points.filter((_, i) => i !== activePoint);
    activePoint = -1; change(manual(p)); return true;
  }
  function coords(e) {
    const rect = state.svg.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width * state.w, y: (e.clientY - rect.top) / rect.height * state.h };
  }
  const pathAttr = points => points.map((p, i) => (i ? "L" : "M") + (p.x / state.w * 100) + " " + (p.y / state.h * 100)).join(" ");
  function begin(e, i) {
    if (pref()?.locked || !route() || e.button !== 0) return;
    e.preventDefault(); e.stopImmediatePropagation();
    activePoint = i;
    pointer = { id: e.pointerId, index: i, points: clone(route().points), startX: e.clientX, startY: e.clientY, moved: false };
    preview = overlay.querySelector(".pf-connector-edit-preview");
  }
  function move(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!pointer.moved && Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) < 2) return;
    pointer.moved = true;
    let p = coords(e), i = pointer.index;
    if (i === 0) {
      const b = box(), port = cardPort(p, b); p = { x: b.x + port.x * b.width, y: b.y + port.y * b.height };
    } else {
      if (e.shiftKey) p = snapWaypoint(p, pointer.points[i - 1]);
      const f = state.frame; p = { x: clamp(p.x, f.x, f.x + f.width), y: clamp(p.y, f.y, f.y + f.height) };
    }
    pointer.points[i] = p;
    preview?.setAttribute("d", pathAttr(pointer.points));
    const h = overlay?.querySelector('[data-index="' + i + '"]');
    h?.setAttribute("cx", p.x / state.w * 100); h?.setAttribute("cy", p.y / state.h * 100);
  }
  function end(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const drag = pointer; pointer = null; preview = null;
    if (drag.moved && e.type !== "pointercancel") change(manual(drag.points));
    else render();
  }
  function insert(e, r) {
    if (pref()?.locked && selected === r.code) return;
    e.preventDefault(); e.stopImmediatePropagation();
    selected = r.code; onFocus(selected);
    let p = coords(e), nearest = 0, distance = Infinity;
    r.points.slice(1).forEach((b, i) => {
      const a = r.points[i], dx = b.x - a.x, dy = b.y - a.y;
      const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1));
      const d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
      if (d < distance) { distance = d; nearest = i; }
    });
    if (pref()?.locked) return;
    const points = [...r.points]; points.splice(nearest + 1, 0, p);
    activePoint = nearest + 1; change(manual(points));
  }
  function render() {
    overlay?.remove(); overlay = null;
    toggle.replaceChildren();
    actions.replaceChildren();
    if (!state?.svg?.isConnected) { panel.style.display = "none"; return; }
    panel.style.display = "";
    const count = [...state.issues.values()].filter(items => items.length).length;
    toggle.append(button(open ? t("Đóng chỉnh dây") : `${t("Chỉnh dây")} · ${state.routes.length}/${state.boxes.length}${count ? ` · ${count} ${t("lỗi")}` : ""}`, () => { open = !open; render(); }));
    selection.hidden = actions.hidden = !open;
    if (!open) return;
    search.sync(state.boxes.map(box => box.code), selected);
    const r = route(), locked = Boolean(pref()?.locked);
    if (r && box()) {
      actions.append(button("Auto", () => change(null), locked),
        button("Thẳng", () => change(manual([r.points[0], r.points.at(-1)])), locked),
        button("Vuông", () => { const a = r.points[0], b = r.points.at(-1); const elbow = r.points.length === 3 && r.points[1].x === b.x ? { x: a.x, y: b.y } : { x: b.x, y: a.y }; change(manual([a, elbow, b])); }, locked),
        button(locked ? "Mở khóa" : "Khóa", () => change(locked ? { ...pref(), locked: false } : manual(r.points, true))),
        button("Xóa điểm", deletePoint, locked || activePoint <= 0 || activePoint >= r.points.length - 1));
    }
    actions.append(button("Undo", () => undo(), !history.length), button("Redo", () => undo(true), !future.length));
    const hint = document.createElement("div"); hint.textContent = "Chọn dây, nhấp đúp để thêm điểm · Kéo điểm · Shift: 45° · Delete: xóa"; hint.style.cssText = "color:#526070;line-height:1.5;margin:6px 2px;"; actions.append(hint);
    const list = document.createElement("div"); list.style.cssText = "max-height:130px;overflow:auto;border-top:1px solid #e4e7eb;padding-top:5px;";
    for (const [code, issues] of state.issues) if (issues.length) {
      const item = button(code + " · " + issues.join("; "), () => choose(code)); item.style.cssText += "display:block;text-align:left;color:#a13c0a;width:96%;"; list.append(item);
    }
    for (const b of state.boxes) if (!state.routes.some(r => r.code === b.code)) {
      const item = button(b.code + " · Chưa có tọa độ lô", () => choose(b.code));
      item.style.cssText += "display:block;text-align:left;color:#a13c0a;width:96%;"; list.append(item);
    }
    if (!count && state.boxes.length === state.routes.length) list.textContent = "Không có xung đột dây";
    actions.append(list);
    overlay = svg("g", { class: "pf-connector-editor-overlay", "aria-hidden": "true" });
    for (const item of state.routes) {
      const d = item.points.map((p, i) => (i ? "L" : "M") + (p.x/state.w*100) + " " + (p.y/state.h*100)).join(" ");
      const hit = svg("path", { d, fill:"none", stroke:"transparent", "stroke-width":12, "vector-effect":"non-scaling-stroke" });
      hit.style.pointerEvents = "stroke"; hit.style.cursor = "crosshair";
      hit.addEventListener("pointerdown", e => { e.stopPropagation(); });
      hit.addEventListener("click", () => { if (selected !== item.code) choose(item.code); });
      hit.addEventListener("dblclick", e => insert(e, item));
      overlay.append(hit);
    }
    if (r) {
      const p = svg("path", { class:"pf-connector-edit-preview", d:pathAttr(r.points), fill:"none", stroke:"#1689e6", "stroke-width":2, "vector-effect":"non-scaling-stroke" });
      p.style.pointerEvents = "none"; overlay.append(p);
      r.points.forEach((point, i) => {
        const end = i === r.points.length - 1;
        const handle = svg("ellipse", { "data-index":i, cx:point.x/state.w*100, cy:point.y/state.h*100,
          fill: i === activePoint ? "#1689e6" : "#fff", stroke:"#1689e6", "stroke-width":1.5, "vector-effect":"non-scaling-stroke" });
        handle.style.pointerEvents = !end && !locked ? "all" : "none";
        handle.style.cursor = "grab";
        if (!end && !locked) handle.addEventListener("pointerdown", e => begin(e, i));
        overlay.append(handle);
      });
    }
    state.svg.append(overlay);
    resizeHandles();
  }
  function resizeHandles() {
    const handles = overlay?.querySelectorAll("ellipse[data-index]");
    if (!handles?.length) return;
    const { width, height } = state.svg.getBoundingClientRect();
    if (!width || !height) return;
    for (const handle of handles) {
      handle.setAttribute("rx", 400 / width);
      handle.setAttribute("ry", 400 / height);
    }
  }
  function keydown(e) {
    if (!open || !state?.svg?.isConnected || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)) return;
    let handled = false;
    if (e.key === "Delete" || e.key === "Backspace") handled = deletePoint();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { undo(e.shiftKey); handled = true; }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { undo(true); handled = true; }
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  window.addEventListener("keydown", keydown, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", end, true);
  window.addEventListener("pointercancel", end, true);
  const observer = new MutationObserver(() => {
    if (state && !state.svg.isConnected) { state = null; pointer = null; overlay?.remove(); panel.style.display = "none"; }
  });
  observer.observe(document.body, { childList:true, subtree:true });
  return {
    followCard(code) {
      if (followSelection(code) && open && state) render();
    },
    sync(next) {
      if (next.key !== key) { key = next.key; selected = ""; activePoint = -1; history = []; future = []; }
      state = next;
      if (!next.boxes.some(box => box.code === selected)) selected = next.activeCode || "";
      if (!pointer) render();
    },
    refresh() { if (open && !pointer && state?.svg?.isConnected) resizeHandles(); },
    hide() { state = null; pointer = null; overlay?.remove(); overlay = null; panel.style.display = "none"; },
    destroy() {
      unsubscribeLanguage(); observer.disconnect(); overlay?.remove(); panel.remove();
      window.removeEventListener("keydown", keydown, true); window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true); window.removeEventListener("pointercancel", end, true);
    }
  };
}
