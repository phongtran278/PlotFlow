import { PFButton } from "../design-system/PlotFlowControls.jsx";
import { PlotFlowIcon } from "../design-system/PlotFlowIcon.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import { useEffect, useRef, useState } from "react";
import { getLanguage, t } from "../i18n/language.js";
import { discardDesignDraft, getDesignDraftStatus, saveDesignDraft, usesManualDesignSave } from "./CloudProjectState.js";
import "./DesignSaveControls.css";

const errors = {
  conflict: "A teammate saved a newer version. Your draft is still open.",
  busy: "Sync is in progress. Try saving again.",
  failed: "Design save failed. Your draft is still open.",
  unconfirmed: "The server did not confirm the save. Your draft is still open.",
  unavailable: "Design saving is currently unavailable.",
};

export default function DesignSaveControls() {
  const enabled = usesManualDesignSave();
  const [state, setState] = useState(getDesignDraftStatus);
  const [result, setResult] = useState("");
  const popover = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!enabled) return;
    const update = () => setState(getDesignDraftStatus());
    window.addEventListener("plotflow-design-draft", update);
    window.addEventListener("plotflow-cloud-state-status", update);
    update();
    const SaveButton = workspaceDesignEnabled ? PFButton : "button";

  return () => {
      window.removeEventListener("plotflow-design-draft", update);
      window.removeEventListener("plotflow-cloud-state-status", update);
    };
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    function closeOnOutside(event) {
      if (popover.current?.open && !popover.current.contains(event.target)) popover.current.open = false;
    }
    function closeOnEscape(event) {
      if (event.key !== "Escape" || !popover.current?.open) return;
      popover.current.open = false;
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [enabled]);
  if (!enabled) return null;

  const previous = state.lastSaved;
  const timestamp = previous && new Date(previous.at);
  const lastSaved = previous?.by && Number.isFinite(timestamp?.getTime()) && t(
    "Last saved by {{1}} · {{2}}",
    previous.by, timestamp.toLocaleString(getLanguage() === "vi" ? "vi-VN" : "en-GB"),
  );

  async function save() {
    setResult("");
    setResult(await saveDesignDraft());
  }

  const dirtyLabel = t(errors[result] || "Unsaved design changes");
  const triggerLabel = t(state.dirty ? "Unsaved design changes" : "Design save");
  return (
    <details className="pf-design-save" ref={popover}>
      <summary ref={trigger} className="pf-design-save-trigger" aria-label={triggerLabel} title={triggerLabel}>
        {workspaceDesignEnabled ? <PlotFlowIcon name="save" /> : <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 3h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v6h9V3M7 21v-8h10v8"/>
        </svg>}
        {state.dirty && <span className="pf-design-save-dot" aria-hidden="true" />}
      </summary>
      <div className="pf-design-save-panel">
        <strong>{t("Design save")}</strong>
        {lastSaved && <p className="pf-design-save-meta">{lastSaved}</p>}
        {state.dirty && <p role="status">{dirtyLabel}</p>}
        {!state.dirty && !lastSaved && <p>{t("No design changes to save")}</p>}
        {state.dirty && <div className="pf-design-save-actions">
          <button type="button" disabled={state.saving} onClick={discardDesignDraft}>
            {t("Discard changes")}
          </button>
          {state.writable && <SaveButton {...(workspaceDesignEnabled ? { variant: "primary" } : {})} type="button" className="pf-design-save-primary" onClick={save} disabled={state.saving}>
            {t(state.saving ? "Saving…" : "Save")}
          </SaveButton>}
        </div>}
      </div>
    </details>
  );
}
