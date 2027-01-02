import {SaveDesignButton} from "../components/SaveDesignButton.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { designSaveNotice } from "./DesignSaveScope.js";
import { getLanguage, t } from "../i18n/language.js";
import { discardDesignDraft, getDesignDraftStatus, requestDesignSave, readCloudRecoveryDrafts, usesManualDesignSave } from "./CloudProjectState.js";
import "./DesignSaveControls.css";

const errors = {
  conflict: "A teammate saved a newer version. Your draft is still open.",
  busy: "Sync is in progress. Try saving again.",
  failed: "Design save failed. Your draft is still open.",
  unconfirmed: "The server did not confirm the save. Your draft is still open.",
  unavailable: "Design saving is currently unavailable.",
  scope_changed: "The active unit changed. Save that unit again.",
};

export default function DesignSaveControls() {
  const enabled = usesManualDesignSave();
  const [state, setState] = useState(getDesignDraftStatus);
  const [result, setResult] = useState("");
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);
  const [choices, setChoices] = useState({});
  const root = useRef(null);
  const popover = useRef(null);
  const trigger = useRef(null);

  const save = useCallback(async ({ all = false } = {}) => {
    const current = getDesignDraftStatus();
    const hasChanges = all ? current.allDirty : current.dirty;
    if (!hasChanges || current.requesting || current.saving || !current.writable || current.conflicts.some(item => !choices[item.id])) return;
    setResult("");
    const outcome = await requestDesignSave(choices, { all });
    if (outcome === "saved") {
      // The asynchronous response belongs to the scope captured at click time,
      // not the view that happens to be visible when the request finishes.
      window.clearTimeout(noticeTimer.current);
      setNotice(all ? { ...current.context, all: true } : current.context);
      noticeTimer.current = window.setTimeout(() => setNotice(null), 3000);
    }
    if (getDesignDraftStatus().scope !== current.scope) return;
    if (outcome === "saved") setChoices({});
    setResult(outcome);
    if (errors[outcome] && popover.current) popover.current.open = true;
  }, [choices]);
  useEffect(() => {
    if (!enabled) return;
    const update = () => setState(getDesignDraftStatus());
    window.addEventListener("plotflow-design-draft", update);
    window.addEventListener("plotflow-cloud-state-status", update);
    update();
    return () => {
      window.removeEventListener("plotflow-design-draft", update);
      window.removeEventListener("plotflow-cloud-state-status", update);
    };
  }, [enabled]);
  useEffect(() => { setResult(""); setChoices({}); }, [state.scope]);
  const conflictSignature = JSON.stringify(state.conflicts.map(item => item.id));
  useEffect(() => {
    if (state.conflicts.length && popover.current) popover.current.open = true;
    setChoices(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => state.conflicts.some(item => item.id === id))));
  }, [conflictSignature]);
  useEffect(() => {
    if (!enabled) return;
    function closeOnOutside(event) {
      if (popover.current?.open && !root.current?.contains(event.target)) popover.current.open = false;
    }
    function onKeyDown(event) {
      if (event.key === "Escape" && popover.current?.open) {
        popover.current.open = false;
        trigger.current?.focus();
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && !event.isComposing && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!event.repeat) void save();
      }
    }
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled, save]);
  if (!enabled) return null;

  const noticeText = notice && (notice.all
    ? { title: t("Đã lưu tất cả thay đổi"), subtitle: t("Toàn bộ bản nháp chưa lưu đã được đồng bộ lên cloud") }
    : designSaveNotice(notice, t));
  const scopeText = designSaveNotice(state.context, t).subtitle;
  const scopeKind = state.context?.mode === "overview" ? t("Tổng thể") : t("Chi tiết");
  const scopeLabel = [scopeKind, scopeText].filter(Boolean).join(" · ");
  const previous = state.lastSaved;
  const latestMeta = previous || state.projectLastSaved;
  const timestamp = latestMeta && new Date(latestMeta.at);
  const lastSaved = latestMeta?.by && Number.isFinite(timestamp?.getTime()) && t(
    "Last saved by {{1}} · {{2}}",
    latestMeta.by, timestamp.toLocaleString(getLanguage() === "vi" ? "vi-VN" : "en-GB"),
  );
  const pending = state.requesting || state.saving;
  const status = state.saving ? "Saving…" : state.waiting || state.requesting ? "Waiting for sync…"
    : state.dirty ? "Unsaved" : previous ? "Saved" : "No design changes to save";
  const error = state.allDirty && (state.conflicts.length ? errors.conflict : result !== "conflict" && errors[result]);
  const disabled = !state.dirty || pending || !state.writable || state.conflicts.some(item => !choices[item.id]);
  const saveAllDisabled = !state.allDirty || pending || !state.writable || state.conflicts.some(item => !choices[item.id]);
  const onlyOtherDirty = Boolean(!state.dirty && state.otherDirty && state.allDirty);
  const showSplitSaveAll = Boolean(state.dirty && state.otherDirty && state.allDirty);
  const saveAllLabel = state.dirtyUnitCount > 1
    ? `Lưu tất cả (${state.dirtyUnitCount} căn)`
    : "Lưu tất cả";
  const label = onlyOtherDirty
    ? (state.saving ? t("Saving…") : pending ? t("Waiting for sync…") : saveAllLabel)
    : t(state.saving ? "Saving…" : pending ? "Waiting for sync…" : !state.allDirty && previous ? "Saved" : state.conflicts.length ? "Review changes" : showSplitSaveAll ? "Lưu căn này" : "Save");
  const buttonTitle = onlyOtherDirty
    ? "Lưu toàn bộ các căn & thay đổi chưa lưu trong một lần"
    : [t("Save design (Ctrl/Cmd+S)"), scopeLabel, lastSaved].filter(Boolean).join("\n");
  return (
    <div className="pf-design-save" ref={root} data-dirty={state.allDirty ? "true" : "false"}>
      <SaveDesignButton
        dirty={onlyOtherDirty ? state.allDirty : state.dirty}
        title={buttonTitle}
        onClick={() => {
          if (state.conflicts.length && state.conflicts.some(item => !choices[item.id])) {
            if (popover.current) popover.current.open = true;
          } else void save({ all: onlyOtherDirty });
        }}
        disabled={onlyOtherDirty ? saveAllDisabled : (state.conflicts.length ? pending || !state.dirty || !state.writable : disabled)}
      >
        {label}
      </SaveDesignButton>
      {showSplitSaveAll && (
        <SaveDesignButton dirty title="Lưu toàn bộ các căn & thay đổi chưa lưu trong một lần" onClick={() => void save({ all: true })} disabled={saveAllDisabled}>
          {saveAllLabel}
        </SaveDesignButton>
      )}
      <details className="pf-design-save-details" ref={popover}>
        <summary ref={trigger} className="pf-design-save-trigger" aria-label={t("Save details")} title={lastSaved || t("Save details")}>
          <span aria-hidden="true">⌄</span>
          {state.allDirty && <span className="pf-design-save-dot" aria-hidden="true" />}
        </summary>
        <div className="pf-design-save-panel">
          <strong>{t("Design save")}</strong>
          {scopeLabel && <p className="pf-design-save-meta">{scopeLabel}</p>}
          {lastSaved && <p className="pf-design-save-meta">{lastSaved}</p>}
          <p role="status">{t(error || status)}</p>
          {state.conflicts.length > 0 && <section className="pf-design-conflict">
            <strong>{t("Choose the version for each conflicting field")}</strong>
            {state.conflicts.map(item => <fieldset key={item.id}>
              <legend>{item.unit ? item.unit + " · " : ""}{t(item.field || item.key)}</legend>
              {["cloud", "mine"].map(choice => <label key={choice}>
                <input type="radio" name={item.id} checked={choices[item.id] === choice}
                  disabled={pending} onChange={() => setChoices(previous => ({...previous, [item.id]: choice}))}/>
                <span>{t(choice === "cloud" ? "Cloud version" : "My version")}: {String(typeof item[choice] === "string" ? item[choice] : JSON.stringify(item[choice]) ?? "—").slice(0, 200)}</span>
              </label>)}
            </fieldset>)}
            <button type="button" disabled={disabled} onClick={() => void save()}>{t("Save selected versions")}</button>
          </section>}
          {state.failedDraftArchive && <div className="pf-design-save-actions">
            <button type="button" onClick={() => {
              const blob = new Blob([JSON.stringify(readCloudRecoveryDrafts(), null, 2)], {type:"application/json"});
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a"); a.href = url; a.download = "plotflow-design-recovery.json";
              try { a.click(); } finally { window.setTimeout(() => URL.revokeObjectURL(url), 30000); }
            }}>{t("Download recovery draft")}</button>
          </div>}
          {!state.writable && state.dirty && <p>{t("Design saving is currently unavailable.")}</p>}
          {state.otherDirty && <p>{state.dirtyUnitCount > 1 ? `Đang có ${state.dirtyUnitCount} căn chưa lưu. Bạn có thể chuyển căn tự do rồi bấm "${saveAllLabel}" một lần.` : t("Another workspace or unit has unsaved changes. Return to it to save its draft.")}</p>}
          {state.allDirty && <div className="pf-design-save-actions">
            <button type="button" disabled={saveAllDisabled} onClick={() => void save({ all: true })}>{saveAllLabel}</button>
            <button type="button" disabled={pending} onClick={() => {
              if (window.confirm(t("Discard all unsaved design changes in this tab?"))) discardDesignDraft();
            }}>{t("Discard changes")}</button>
          </div>}
        </div>
      </details>
      {noticeText && createPortal(
        <div className="pf-design-save-toast" role="status" aria-live="polite" aria-atomic="true">
          <span className="pf-design-save-toast-check" aria-hidden="true">✓</span>
          <div><strong>{noticeText.title}</strong><p>{noticeText.subtitle}</p></div>
          <button type="button" aria-label={t("Dismiss save notification")} onClick={() => {
            window.clearTimeout(noticeTimer.current);
            setNotice(null);
          }}>×</button>
        </div>, document.body)}
      <span className="pf-design-save-live" data-visible={state.dirty && !pending ? "true" : "false"} role="status" aria-live="polite">{t(error || status)}</span>
    </div>
  );
}


