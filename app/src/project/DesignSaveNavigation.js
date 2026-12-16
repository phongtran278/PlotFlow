import { getDesignDraftStatus, usesManualDesignSave } from "./CloudProjectState.js";
import { t } from "../i18n/language.js";

export function confirmLeaveDesignDraft({ all = false } = {}) {
  if (!usesManualDesignSave()) return true;
  const state = getDesignDraftStatus();
  if (state.saving || state.requesting) {
    window.alert(t("Please wait for the current design save to finish."));
    return false;
  }
  if (!(all ? state.allDirty : state.dirty)) return true;
  return window.confirm(t("This design has unsaved changes. Switch anyway? Your draft stays in this tab, but will be lost if you reload without saving."));
}
