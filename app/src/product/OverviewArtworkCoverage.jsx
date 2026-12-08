import { useEffect, useState } from "react";
import { t } from "../i18n/language.js";
import { readArtworkCoverage } from "./overviewArtworkCoverage.js";

const PARTS = [
  ["cards", "Overview coverage cards"],
  ["highlights", "Overview coverage highlights"],
  ["connectors", "Overview coverage connectors"],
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
  const complete = missing.length === 0;

  return (
    <section className="pf-overview-coverage" aria-label={t("Artwork check")}>
      <div className="pf-overview-coverage-summary" role="status" aria-atomic="true">
        <div className="pf-overview-coverage-header">
          <strong>{t("Artwork check")}</strong>
          <span className="pf-overview-coverage-status" data-complete={complete}>
            <span aria-hidden="true">{complete ? "✓" : "!"}</span>
            {t(complete ? "Artwork complete" : "Incomplete artwork")}
          </span>
        </div>
        <dl className="pf-overview-coverage-metrics">
          {PARTS.map(([kind, label]) => {
            const count = coverage.total - coverage[kind].length;
            return (
              <div key={kind} className="pf-overview-coverage-metric" data-complete={count === coverage.total}>
                <dt>{t(label)}</dt>
                <dd>
                  <strong>{count}</strong><span>/{coverage.total}</span>
                  <span className="pf-overview-coverage-track" aria-hidden="true">
                    <span style={{ width: `${coverage.total ? count / coverage.total * 100 : 0}%` }} />
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      {!complete && (
        <details className="pf-overview-coverage-details">
          <summary>{t("Show missing units")}</summary>
          <div className="pf-overview-coverage-issues">
            {missing.map(([kind, label]) => (
              <div key={kind} className="pf-overview-coverage-issue">
                <strong>{t(label)} <span>({coverage[kind].length})</span></strong>
                <ul aria-label={t(label)}>
                  {coverage[kind].map(code => <li key={code}>{code}</li>)}
                </ul>
              </div>
            ))}
            {coverage.connectors.length > 0 && (
              <button type="button" className="pf-overview-coverage-arrange"
                onClick={() => window.dispatchEvent(new Event("pf-overview-arrange-preview-request"))}>
                {t("Auto Arrange")}
              </button>
            )}
          </div>
        </details>
      )}
    </section>
  );
}
