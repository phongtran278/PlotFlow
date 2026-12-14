import { useSyncExternalStore } from "react";
import { getDefaultLanguage, getLanguage, setLanguage, subscribeLanguage, t } from "./language.js";
import "./LanguageSwitch.css";

export function useLanguage() {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getDefaultLanguage);
}

export default function LanguageSwitch() {
  const language = useLanguage();
  return (
    <div className="pf-language-switch" role="group" aria-label={t("Language")}>
      <button type="button" lang="en" aria-label="English" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
      <button type="button" lang="vi" aria-label="Tiếng Việt" aria-pressed={language === "vi"} onClick={() => setLanguage("vi")}>VI</button>
    </div>
  );
}
