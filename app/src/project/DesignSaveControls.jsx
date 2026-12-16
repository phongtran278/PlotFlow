import { PFButton } from "../design-system/PlotFlowControls.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getLanguage, t } from "../i18n/language.js";
import { discardDesignDraft, getDesignDraftStatus, requestDesignSave, usesManualDesignSave } from "./CloudProjectState.js";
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
  const root = useRef(null);
  const popover = useRef(null);
  const trigger = useRef(null);
  const SaveButton = workspaceDesignEnabled ? PFButton : "button";
  const save = useCallback(async () => {
    const current = getDesignDraftStatus();
    if (!current.dirty || current.requesting || current.saving || !current.writable) return;
    setResult("");
    const outcome = await requestDesignSave();
    setResult(outcome);
    if (errors[outcome] && popover.current) popover.current.open = true;
  }, []);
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
  useEffect(() => { setResult(""); }, [state.scope]);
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

  const previous = state.lastSaved;
  const timestamp = previous && new Date(previous.at);
  const lastSaved = previous?.by && Number.isFinite(timestamp?.getTime()) && t(
    "Last saved by {{1}} · {{2}}",
    previous.by, timestamp.toLocaleString(getLanguage() === "vi" ? "vi-VN" : "en-GB"),
  );
  const pending = state.requesting || state.saving;
  const status = state.saving ? "Saving…" : state.waiting || state.requesting ? "Waiting for sync…"
    : state.dirty ? "Unsaved" : previous ? "Saved" : "No design changes to save";
  const error = state.dirty && errors[result];
  const disabled = !state.dirty || pending || !state.writable;
  const label = t(state.saving ? "Saving…" : pending ? "Waiting for sync…" : !state.dirty && previous ? "Saved" : "Save");
  return (
    <div className="pf-design-save" ref={root} data-dirty={state.dirty ? "true" : "false"}>
      <SaveButton {...(workspaceDesignEnabled ? { variant: state.dirty ? "primary" : "secondary" } : {})}
        type="button" className="pf-design-save-primary" aria-keyshortcuts="Control+S Meta+S"
        title={t("Save design (Ctrl/Cmd+S)")} onClick={save} disabled={disabled}>
        {label}
      </SaveButton>
      <details className="pf-design-save-details" ref={popover}>
        <summary ref={trigger} className="pf-design-save-trigger" aria-label={t("Save details")} title={t("Save details")}>
          <span aria-hidden="true">⌄</span>
          {state.dirty && <span className="pf-design-save-dot" aria-hidden="true" />}
        </summary>
        <div className="pf-design-save-panel">
          <strong>{t("Design save")}</strong>
          {lastSaved && <p className="pf-design-save-meta">{lastSaved}</p>}
          <p role="status">{t(error || status)}</p>
          {!state.writable && state.dirty && <p>{t("Design saving is currently unavailable.")}</p>}
          {state.allDirty && !state.dirty && <p>{t("Other units have unsaved changes. Open the unit to save its draft.")}</p>}
          {state.allDirty && <div className="pf-design-save-actions">
            <button type="button" disabled={pending} onClick={() => {
              if (window.confirm(t("Discard all unsaved design changes in this tab?"))) discardDesignDraft();
            }}>{t("Discard changes")}</button>
          </div>}
        </div>
      </details>
      <span className="pf-design-save-live" data-visible={state.dirty && !pending ? "true" : "false"} role="status" aria-live="polite">{t(error || status)}</span>
    </div>
  );
}
