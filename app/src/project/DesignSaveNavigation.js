import { discardCurrentDesignDraft, getDesignDraftStatus, usesManualDesignSave } from "./CloudProjectState.js";
import { t } from "../i18n/language.js";

export function confirmLeaveDesignDraft({ all = false } = {}) {
  if (!usesManualDesignSave()) return true;
  const state = getDesignDraftStatus();
  if (state.saving || state.requesting) {
    window.alert(t("Please wait for the current design save to finish."));
    return false;
  }
  if (!(all ? state.allDirty : state.dirty)) return true;
  if (!window.confirm(t("Discard unsaved changes and switch? Cancel to stay and save first."))) return false;
  return discardCurrentDesignDraft({ all });
}

