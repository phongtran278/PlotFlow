import { t as uiText } from "../i18n/language.js";
import "./WorkflowFlow.css";

export default function WorkflowFlow({ items }) {
  return (
    <div className="pf-workflow-flow" aria-label={uiText("PlotFlow system diagram")}>
      {items.map((item, index) => (
        <div className={`pf-workflow-step pf-workflow-step--${item.key}`} key={item.key}>
          <span>{uiText(item.eyebrow)}</span>
          <strong>{uiText(item.title)}</strong>
          <b>{uiText(item.body)}</b>
          <small>{uiText(item.meta)}</small>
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
