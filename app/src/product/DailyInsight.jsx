import { useEffect, useState } from "react";
import { useLanguage } from "../i18n/LanguageSwitch.jsx";
import { embeddedFeatureDefaults, readFeatureFlags } from "./featureFlags.js";
import { insightForDate } from "./dailyInsight.js";
import "./DailyInsight.css";

const DISMISSED_KEY = "plotflow-daily-insight-dismissed-v1";
function readDismissed() {
  try { return window.sessionStorage.getItem(DISMISSED_KEY); }
  catch { return null; }
}

export default function DailyInsight() {
  const language = useLanguage();
  const [enabled, setEnabled] = useState(() => embeddedFeatureDefaults().dailyInsight);
  const [insight, setInsight] = useState(() => insightForDate());
  const [dismissed, setDismissed] = useState(readDismissed);

  useEffect(() => {
    let mounted = true;
    readFeatureFlags().then(flags => { if (mounted) setEnabled(flags.dailyInsight); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      const next = insightForDate();
      setInsight(current => current.day === next.day ? current : next);
      setDismissed(current => readDismissed() || current);
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled]);

  if (!enabled || dismissed === insight.day) return null;
  const quote = insight[language];
  const label = language === "vi" ? "Gợi ý hôm nay" : "Daily Insight";
  const dismissLabel = language === "vi" ? "Ẩn gợi ý hôm nay" : "Dismiss today's insight";
  function dismiss() {
    setDismissed(insight.day);
    try { window.sessionStorage.setItem(DISMISSED_KEY, insight.day); }
    catch { /* Keep dismissal in memory if browser storage is unavailable. */ }
  }

  return (
    <aside className="pf-daily-insight" aria-label={label} data-insight-day={insight.day}>
      <svg className="pf-daily-insight-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 1.5 9.6 6.4 14.5 8 9.6 9.6 8 14.5 6.4 9.6 1.5 8 6.4 6.4 8 1.5Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.2"/>
      </svg>
      <span className="pf-daily-insight-quote" title={quote}>{quote}</span>
      <button className="pf-daily-insight-dismiss" type="button" aria-label={dismissLabel} title={dismissLabel} onClick={dismiss}>
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m5 5 6 6m0-6-6 6" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4"/></svg>
      </button>
    </aside>
  );
}
