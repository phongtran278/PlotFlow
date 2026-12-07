import { t } from "../i18n/language.js";
import "./WorkflowFlow.css";

export default function WorkflowFlow({ items }) {
  return (
    <div className="pf-workflow-flow" aria-label={t("PlotFlow system diagram")}>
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
