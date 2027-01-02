import { discardCurrentDesignDraft, getDesignDraftStatus, usesManualDesignSave } from "./CloudProjectState.js";
import { t } from "../i18n/language.js";

export function confirmLeaveDesignDraft({ all = false, overview = false } = {}) {
  if (!usesManualDesignSave()) return true;
  const state = getDesignDraftStatus();
  // Switching between units inside Detail keeps each unit's draft in memory so the user
  // can edit multiple units back-to-back and click "Save all" once without waiting per unit.
  if (!all && !overview) return true;
  if (state.saving || state.requesting) {
    window.alert(t("Please wait for the current design save to finish."));
    return false;
  }
  if (!(all ? state.allDirty : state.dirty)) return true;
  if (!window.confirm(t(overview ? "Discard unsaved Overview changes and switch group? Cancel to stay and save first."
    : "Discard all unsaved design changes and leave this workspace? Cancel to stay and save first."))) return false;
  return discardCurrentDesignDraft({ all });
}


