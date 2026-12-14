import { t } from "../i18n/language.js";
import "./ProjectCard.css";
import Button from "./Button.jsx";

export default function ProjectCard({ project, index, onOpenLibrary, actionLabel = "Open in library" }) {
  return (
    <article className={`pf-project-card pf-project-card--${project.status}`}>
      <div className={`pf-project-card__visual pf-project-card__visual--${project.tone}`} aria-hidden="true">
        <div className="pf-project-card__grid" aria-hidden="true" />
      </div>

      <div className="pf-project-card__content">
        {project.signal && <div className="pf-project-card__meta">
          <span className="pf-project-card__index">{String(index + 1).padStart(2, "0")}</span>
          <span className={`pf-project-card__status pf-project-card__status--${project.status}`}>{t(project.signal)}</span>
        </div>}

        <div className="pf-project-card__copy">
          <strong>{project.name}</strong>
        </div>

        <div className="pf-project-card__utility">
          <small>{project.developer} · {project.location}</small>
          <Button variant="secondary" className="pf-project-card__action" onClick={onOpenLibrary}>
            <span>{t(actionLabel)}</span>
            <b aria-hidden="true">→</b>
          </Button>
        </div>
      </div>
    </article>
  );
}
