import { t as uiText } from "../i18n/language.js";
import { useEffect, useId, useRef, useState } from "react";
import "./UnitPresence.css";

const collaborationOrigins = new Set([
  "https://plotflow-ui-staging.phongtran7076.workers.dev",
  "https://plotflow.phongtran.tech",
]);
const CHECK_INTERVAL = 4000;
const labels = {
  get view() { return uiText("Đang xem"); },
  get layout() { return uiText("Đang sửa bố cục"); },
  get lot() { return uiText("Đang chỉnh bản đồ lô"); },
  get house() { return uiText("Đang chọn mẫu nhà"); },
  get amenity() { return uiText("Đang chọn tiện ích"); },
  get logo() { return uiText("Đang chọn logo"); },
};
const activityDetails = {
  get amenity1() { return uiText("Đang chọn ảnh Tiện ích 01"); },
  get amenity2() { return uiText("Đang chọn ảnh Tiện ích 02"); },
  get "lot-pin"() { return uiText("Đang chỉnh ghim trên bản đồ"); },
  get "lot-draw"() { return uiText("Đang vẽ vùng tô lô"); },
  get "lot-shape"() { return uiText("Đang chỉnh vùng tô lô"); },
  get "lot-pan"() { return uiText("Đang di chuyển bản đồ"); },
};

export function getPresenceLabel(activity, detail) {
  if (Object.hasOwn(activityDetails, detail)) return activityDetails[detail];
  return Object.hasOwn(labels, activity) ? labels[activity] : labels.view;
}

const assetActivities = { house: "house", amenity1: "amenity", amenity2: "amenity", logo: "logo" };

export function getPresenceActivity({ floorplan, layout, asset }) {
  if (floorplan) return "lot";
  return assetActivities[asset] || (layout ? "layout" : "view");
}

export function useUnitPresence(projectId, unitCode, activity, cursorRef, detail) {
  const path = collaborationOrigins.has(globalThis.location?.origin)
    && projectId === "vinhomes-saigon-park" && /^[A-Z0-9][A-Z0-9-]{0,31}$/.test(unitCode || "")
    ? `/v1/projects/${projectId}/units/${unitCode}/presence` : "";
  const [result, setResult] = useState(null);
  const activityRef = useRef({ activity, detail });
  const refresh = useRef(null);

  useEffect(() => {
    activityRef.current = { activity, detail };
    refresh.current?.();
  }, [activity, detail]);

  useEffect(() => {
    if (!path) return;
    let visit = null;
    let request = null;
    let timer;
    let inCompany = false;
    let lastSuccess = 0;

    function stop() {
      clearTimeout(timer);
      request?.abort();
      request = null;
      if (!visit) return;
      fetch(path, {
        method: "DELETE",
        headers: { "X-PlotFlow-Visit": visit },
        keepalive: true,
      }).catch(() => {});
      visit = null;
    }

    async function poll() {
      if (request) return;
      clearTimeout(timer);
      visit ||= crypto.randomUUID();
      const controller = new AbortController();
      request = controller;
      const sentActivity = activityRef.current;
      const timeout = setTimeout(() => controller.abort(), 6500);
      try {
        const pointer = cursorRef?.current;
        const cursor = pointer && document.hidden ? { ...pointer, paused: true } : pointer ?? null;
        const response = await fetch(path, {
          method: "POST",
          headers: {
            "X-PlotFlow-Visit": visit, "X-PlotFlow-Activity": sentActivity.activity,
            ...(sentActivity.detail && { "X-PlotFlow-Activity-Detail": sentActivity.detail }),
            ...(cursorRef && { "X-PlotFlow-Cursor": JSON.stringify(cursor) }),
          },
          redirect: "error",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Presence unavailable");
        const { participants } = await response.json();
        if (!Array.isArray(participants)) throw new Error("Invalid presence");
        if (request === controller) {
          lastSuccess = Date.now();
          inCompany = participants.length > 0;
          setResult({ path, participants });
        }
      } catch {
        if (request === controller && Date.now() - lastSuccess >= 8000) setResult(null);
      } finally {
        clearTimeout(timeout);
        if (request === controller) {
          request = null;
          const delay = cursorRef && !document.hidden && (inCompany || cursorRef.current) ? 1000 : CHECK_INTERVAL;
          timer = setTimeout(poll, sentActivity === activityRef.current ? delay : 0);
        }
      }
    }

    function onVisibility() {
      if (!document.hidden) poll();
    }

    refresh.current = poll;
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", poll);
    poll();
    return () => {
      stop();
      setResult(null);
      refresh.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", poll);
    };
  }, [path, cursorRef]);

  return path && result?.path === path ? result.participants : null;
}

const avatarColors = ["plum", "teal", "blue", "ochre"];

export function PresenceAvatar({ participant }) {
  const initials = participant.displayName.trim().split(/\s+/u).slice(0, 2)
    .map(word => Array.from(word)[0]).join("").toLocaleUpperCase("vi");
  const hue = (Number.parseInt(participant.id[0], 16) || 0) % avatarColors.length;
  return <b className={`unit-presence-avatar unit-presence-avatar--${avatarColors[hue]}`} aria-hidden="true">{initials}</b>;
}

export default function UnitPresence({ participants, activity, detail }) {
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const popoverId = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const button = buttonRef.current;
    const list = listRef.current;
    if (!open || !button || !list) return;
    function position() {
      const rect = button.getBoundingClientRect();
      const gutter = 8;
      const left = Math.max(gutter, Math.min(rect.right - list.offsetWidth, window.innerWidth - list.offsetWidth - gutter));
      const below = rect.bottom + gutter;
      const above = rect.top - list.offsetHeight - gutter;
      const top = below + list.offsetHeight <= window.innerHeight - gutter ? below : Math.max(gutter, above);
      list.style.left = `${left}px`;
      list.style.top = `${top}px`;
    }
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open, participants?.length]);
  if (!participants) return null;
  if (!participants.length) return <small className="unit-presence-alone">{uiText("Chỉ mình bạn")}</small>;

  const othersEditingHere = activity !== "view" && participants.some(person =>
    person.activity === activity && (activity !== "amenity" || !detail || !person.detail || person.detail === detail),
  );
  const active = participants.find(person => person.activity !== "view");
  return (
    <div className="unit-presence">
      <button ref={buttonRef} type="button" className="unit-presence-trigger"
        popoverTarget={popoverId} aria-expanded={open} aria-label={uiText("{{1}} người khác đang ở căn này{{2}}", participants.length, othersEditingHere ? ", có người đang chỉnh cùng mục" : "")}>
        {participants.slice(0, 3).map(person => <PresenceAvatar key={person.id} participant={person} />)}
        {participants.length > 3 && <b aria-hidden="true">+{participants.length - 3}</b>}
        {othersEditingHere ? <small className="unit-presence-conflict">{uiText("Đang chỉnh cùng mục")}</small>
          : active && <small className="unit-presence-activity">{active.displayName} · {getPresenceLabel(active.activity, active.detail)}</small>}
      </button>
      <ul ref={listRef} id={popoverId} popover="auto" aria-label={uiText("Người đang ở căn này")} className="unit-presence-list"
        onToggle={event => setOpen(event.currentTarget.matches(":popover-open"))}>
        {participants.map(person => (
          <li key={person.id}>
            <PresenceAvatar participant={person} />
            <div>
              <strong>{person.displayName}</strong>
              <small>{getPresenceLabel(person.activity, person.detail)}</small>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
