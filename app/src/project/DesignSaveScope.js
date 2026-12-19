// Overview keys and per-unit poster maps are separate publication boundaries.
// Layout calibration and policy images retain their existing shared Detail semantics.
export const isOverviewDesignKey = key => /^(?:(?:plotflow|phongflow)-overview-|plotflow:[^:]+:overview-)/.test(key);

export function isWorkspaceViewSwitch(from, to) {
  return from !== to && [from, to].every(mode => mode === "detail" || mode === "overview");
}

export function designScopeKey(context) {
  if (context.mode === "overview") return JSON.stringify([context.projectId, "overview", context.inventoryId, context.group]);
  if (context.mode === "detail" && context.poster) return JSON.stringify([context.projectId, "detail", context.poster]);
  return "";
}

export function captureDesignScope(draft, context) {
  const overview = context.mode === "overview";
  const detail = context.mode === "detail" && Boolean(context.poster);
  return {
    shared: draft.capture(key => overview ? isOverviewDesignKey(key) : detail && !isOverviewDesignKey(key)),
    batch: detail ? draft.posters.capture(context.poster) : new Map(),
  };
}

export function discardDesignScope(draft, context) {
  if (context.mode === "overview") {
    draft.clear(isOverviewDesignKey);
  } else if (context.mode === "detail" && context.poster) {
    draft.clear(key => !isOverviewDesignKey(key));
    draft.posters.clear(context.poster);
  }
}

export function designSaveNotice(context, translate = value => value) {
  if (context.mode === "overview") return {
    title: translate("Overview saved"),
    subtitle: [context.group, context.inventoryLabel || context.inventoryId].filter(Boolean).map(translate).join(" · "),
  };
  return {
    title: translate("Detail saved"),
    subtitle: String(context.poster || "").replace(/^(PFCO|PFEX)-/, ""),
  };
}
