import { useEffect, useState } from "react";
import { t } from "../i18n/language.js";
import { readArtworkCoverage } from "./overviewArtworkCoverage.js";

const PARTS = [
  ["cards", "{{1}}/{{2}} cards"],
  ["highlights", "{{1}}/{{2}} highlights"],
  ["connectors", "{{1}}/{{2}} connectors"],
];

export default function OverviewArtworkCoverage({ stageRef, units }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !units.length) return undefined;
    const codes = units.map(unit => unit.code);
    let frame = 0;
    const update = () => {
      frame = 0;
      const coverage = readArtworkCoverage(stage, codes);
      const encoded = JSON.stringify(coverage);
      setResult(previous => previous?.encoded === encoded ? previous : { encoded, coverage });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new MutationObserver(records => {
      const artwork = ".pf-live-overview-callouts,.pf-overview-pen-layer";
      if (records.some(({ target }) => target === stage || target.closest?.(artwork))) schedule();
    });
    observer.observe(stage, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ["class", "style", "points", "data-unit-code", "data-routed-connector"],
    });
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [stageRef, units]);

  if (!units.length || !result) return null;
  const { coverage } = result;
  const missing = PARTS.filter(([kind]) => coverage[kind].length);
  const counts = PARTS.map(([kind, label]) => t(label, coverage.total - coverage[kind].length, coverage.total)).join(" · ");
  if (!missing.length) {
    return <div className="pf-overview-coverage" data-complete="true" role="status">{counts} · {t("Artwork complete")}</div>;
  }
  return (
    <details className="pf-overview-coverage" data-complete="false">
      <summary>
        <span role="status">
          {counts} · {t("Incomplete artwork")}
        </span>
      </summary>
      <ul>
        {missing.map(([kind, label]) => (
          <li key={kind}>{t(label, coverage.total - coverage[kind].length, coverage.total)} · {coverage[kind].join(", ")}</li>
        ))}
      </ul>
      {coverage.connectors.length > 0 && (
        <button type="button" onClick={() => window.dispatchEvent(new Event("pf-overview-arrange-preview-request"))}>
          {t("Auto Arrange")}
        </button>
      )}
    </details>
  );
}
