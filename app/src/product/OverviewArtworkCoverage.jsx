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
  const [feedback, setFeedback] = useState(null);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !units.length) return undefined;
    const codes = units.map(unit => unit.code);
    let frame = 0;
    const update = () => {
      frame = 0;
      const coverage = readArtworkCoverage(stage, codes);
      const connectorConflicts = stage.dataset.pfManualConnectorConflicts || "";
      const encoded = JSON.stringify([coverage, connectorConflicts]);
      setResult(previous => previous?.encoded === encoded ? previous : { encoded, coverage, connectorConflicts });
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
      attributeFilter: ["class", "style", "points", "data-unit-code", "data-routed-connector", "data-numbered-lots", "data-pf-manual-connector-conflicts"],
    });
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [stageRef, units]);

  function resolveIssue(kind, code, manual = false) {
    const actions = {
      cards: "pf-overview-show-card",
      highlights: manual ? "pf-overview-draw-highlight-request" : "pf-overview-auto-shape-request",
      connectors: "pf-overview-edit-endpoint-request",
    };
    setFeedback(null);
    const status = message => {
      const key = {
        "Detecting shape…": "Finding lot boundary…",
        "Existing highlight selected": "Selected existing highlight",
        "Auto Shape ready · drag corners to refine": "Highlight created",
        "Auto Shape already running": "Highlight detection is already running",
        "Save or cancel the connector edit first": "Save or cancel the connector edit first",
        "Finish current highlight edit first": "Finish current highlight edit first",
        "Drag the lot point, then save its position": "Drag the lot point, then save its position",
        "Draw the lot boundary on the map": "Draw the lot boundary on the map",
      }[message] || "Try drawing this highlight manually";
      setFeedback({ code, key });
    };
    window.dispatchEvent(new CustomEvent(actions[kind], { detail: { code, status } }));
  }

  if (!units.length || !result) return null;
  const { coverage, connectorConflicts } = result;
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
                <dt>{t(kind === "connectors" && coverage.numbered ? "Lot numbers" : label)}</dt>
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
      {connectorConflicts && (
        <p className="pf-overview-coverage-warning" role="status">
          {t("Layout kept. No clear connector path for {{1}}.", connectorConflicts)}
        </p>
      )}
      {!complete && (
        <details className="pf-overview-coverage-details">
          <summary>{t("Show missing units")}</summary>
          <div className="pf-overview-coverage-issues">
            {missing.map(([kind, label]) => (
              <div key={kind} className="pf-overview-coverage-issue">
                <strong>{t(kind === "connectors" && coverage.numbered ? "Lot numbers" : label)} <span>({coverage[kind].length})</span></strong>
                {kind === "connectors" && (
                  <button type="button" className="pf-overview-coverage-arrange"
                    onClick={() => window.dispatchEvent(new Event("pf-overview-arrange-preview-request"))}>
                    {t("Rearrange connectors")}
                  </button>
                )}
                <ul aria-label={t(kind === "connectors" && coverage.numbered ? "Lot numbers" : label)}>
                  {coverage[kind].map(code => {
                    const primary = kind === "cards" ? "Show card" : kind === "highlights" ? "Auto highlight" : "Edit connector endpoint";
                    return (
                      <li key={code}>
                        <span>{code}</span>
                        <div className="pf-overview-coverage-actions">
                          <button type="button" aria-label={`${t(primary)} · ${code}`}
                            onClick={() => resolveIssue(kind, code)}>
                            {t(primary)}
                          </button>
                          {kind === "highlights" && (
                            <button type="button" aria-label={`${t("Draw manually")} · ${code}`}
                              onClick={() => resolveIssue(kind, code, true)}>{t("Draw manually")}</button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {feedback && <small className="pf-overview-coverage-feedback" role="status">{feedback.code} · {t(feedback.key)}</small>}
          </div>
        </details>
      )}
    </section>
  );
}
