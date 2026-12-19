import { discardCurrentDesignDraft, getDesignDraftStatus, usesManualDesignSave } from "./CloudProjectState.js";
import { t } from "../i18n/language.js";

export function confirmLeaveDesignDraft({ all = false, overview = false } = {}) {
  if (!usesManualDesignSave()) return true;
  const state = getDesignDraftStatus();
  if (state.saving || state.requesting) {
    window.alert(t("Please wait for the current design save to finish."));
    return false;
  }
  if (!(all ? state.allDirty : state.dirty)) return true;
  if (!window.confirm(t(overview ? "Discard unsaved Overview changes and switch group? Cancel to stay and save first."
    : all ? "Discard all unsaved design changes and leave this workspace? Cancel to stay and save first."
    : "Discard unsaved changes and switch? Cancel to stay and save first."))) return false;
  return discardCurrentDesignDraft({ all });
}


