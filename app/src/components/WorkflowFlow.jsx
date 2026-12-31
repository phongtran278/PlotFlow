import { useEffect, useRef } from "react";
import { t } from "../i18n/language.js";
import "./WorkflowFlow.css";

export default function WorkflowFlow({ items, playOnView = false }) {
  const flow = useRef(null);

  useEffect(() => {
    const diagram = flow.current;
    if (!playOnView || !diagram || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      diagram.dataset.flowEntered = "true";
      observer.disconnect();
    }, { rootMargin: "0px 0px -15% 0px" });
    observer.observe(diagram);
    return () => observer.disconnect();
  }, [playOnView]);

  return (
    <div ref={flow} className="pf-workflow-flow" aria-label={t("PlotFlow system diagram")}>
      {items.map((item, index) => (
        <div className={`pf-workflow-step pf-workflow-step--${item.key}`} key={item.key}>
          <span>{t(item.eyebrow)}</span>
          <strong>{t(item.title)}</strong>
          <b>{t(item.body)}</b>
          <small>{t(item.meta)}</small>
          {index < items.length - 1 && (
            <div className="pf-workflow-connector" aria-hidden="true">
              <i>→</i>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
