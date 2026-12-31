import { useId } from "react";
import { t } from "../i18n/language.js";
import "./FaqAccordion.css";

export default function FaqAccordion({ items, openIndex, onToggle }) {
  const accordionId = useId();

  return (
    <div className="pf-faq-accordion">
      {items.map(([question, answer], index) => {
        const isOpen = openIndex === index;
        const panelId = `${accordionId}-${index}`;
        return (
          <article className={isOpen ? "is-open" : ""} key={question}>
            <h3 className="pf-faq-accordion__heading">
              <button aria-controls={panelId} type="button" onClick={() => onToggle(isOpen ? -1 : index)} aria-expanded={isOpen}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{t(question)}</strong>
                <i aria-hidden="true">＋</i>
              </button>
            </h3>
            <div id={panelId} className="pf-faq-accordion__answer" aria-hidden={!isOpen}>
              <div>
                <p>{t(answer)}</p>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
