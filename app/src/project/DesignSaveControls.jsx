import { useEffect, useState } from "react";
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

  return (
    <div className="pf-design-save">
      {lastSaved && <small className="pf-design-save-meta">{lastSaved}</small>}
      {state.dirty && <small role="status">{t(errors[result] || "Unsaved design changes")}</small>}
      {state.writable && <button type="button" onClick={save} disabled={!state.dirty || state.saving}>
        {t(state.saving ? "Saving…" : "Save design changes")}
      </button>}
      {state.dirty && <button type="button" disabled={state.saving} onClick={() => {
        if (window.confirm(t("Discard the design changes in this tab?"))) discardDesignDraft();
      }}>{t("Discard changes")}</button>}
    </div>
  );
}
