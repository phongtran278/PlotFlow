const automaticallyManaged = new Set(["BADGE_HOT_DEAL", "BADGE_VE_O_SOM"]);

function enabled(value) {
  return ["1", "TRUE", "YES", "Y", "X", "ON"].includes(String(value ?? "").trim().toUpperCase());
}

export function hasVosTag(unit) {
  const flag = String(unit?.vos ?? "").trim();
  return unit?.overview?.isVos === true || enabled(flag) || /^(vos|có)$/i.test(flag)
    || /\bVOS\b/i.test(String(unit?.sourceFeature ?? ""));
}

export function resolvePosterSalesDefaults(unit, saved, sheetLogoId, saigonPark) {
  const legacyBadges = Array.isArray(saved.badges) ? saved.badges : [];
  const defaults = [
    saigonPark || enabled(unit?.showHotDeal) ? "BADGE_HOT_DEAL" : null,
    hasVosTag(unit) || enabled(unit?.showEarlyMoveIn) ? "BADGE_VE_O_SOM" : null,
  ].filter(Boolean);

  if (!saigonPark) {
    return {
      logoId: Object.hasOwn(saved, "logoId") ? saved.logoId : sheetLogoId,
      badges: Object.hasOwn(saved, "badges") ? legacyBadges : defaults,
    };
  }

  return {
    // Older versions wrote null while saving unrelated options. A hide action
    // now records its intent explicitly so those legacy values get the default.
    logoId: saved.logoOverride && saved.logoId === null
      ? null : saved.logoId || sheetLogoId || "LOGO_WHITE",
    badges: saved.badgeOverride ? legacyBadges
      : [...defaults, ...legacyBadges.filter(id => !automaticallyManaged.has(id))],
  };
}

export function campaignBadgeVisibility(saved, automatic, managed) {
  if (managed) return typeof saved.visibilityOverride === "boolean" ? saved.visibilityOverride : automatic;
  return typeof saved.enabled === "boolean" ? saved.enabled : automatic;
}
