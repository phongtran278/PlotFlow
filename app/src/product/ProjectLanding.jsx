import { t } from "../i18n/language.js";
import "./ProjectLanding.css";
import ProjectSectionNav from "./ProjectSectionNav.jsx";

const FACTS = [
  ["Developer", (project) => project.developer],
  ["Location", (project) => project.location],
  ["Status", (project) => project.landing.status || project.status],
  ["Project code", (project) => project.code],
];

function SectionLabel({ children }) {
  return <span className="pf-project-landing-label">{children}</span>;
}

export default function ProjectLanding({ project, onOverview, onDetail, onProjects }) {
  // CMS projects use the established introduction layout; unpublished editorial
  // content is intentionally omitted rather than filling it with dummy facts.
  if (project.cmsWorkspace) {
    const kind=project.cmsWorkspace.kind==="high-rise"?t("Cao tầng"):t("Thấp tầng");
    return <main className="pf-project-landing" data-tone={project.tone}>
      <section className="pf-project-landing-hero">
        <div className="pf-project-landing-hero-copy">
          <SectionLabel>{t("PROJECT INTRODUCTION")}</SectionLabel>
          <h1>{project.name}</h1>
          <p className="pf-project-landing-positioning">{kind} · {project.code}</p>
          <div className="pf-project-landing-actions">
            <button type="button" className="primary" onClick={onOverview}>{t("Overview")} <span aria-hidden="true">→</span></button>
            <button type="button" className="quiet" onClick={onDetail}>{t("Detail")}</button>
          </div>
        </div>
        <div className="pf-project-landing-hero-media" aria-label={t("Project hero visual placeholder")}><b>{project.code}</b></div>
      </section>
      <section className="pf-project-landing-facts" aria-label={t("Project facts")}>
        <article><span>{t("Project code")}</span><strong>{project.code}</strong></article>
        <article><span>{t("Loại hình")}</span><strong>{kind}</strong></article>
      </section>
    </main>;
  }
  if (project.previewOnly) {
    return (
      <main className="pf-project-landing" data-tone={project.tone}>
        <section className="pf-project-landing-hero">
          <div className="pf-project-landing-hero-copy">
            <SectionLabel>{t("Project preview")}</SectionLabel>
            <h1>{project.name}</h1>
            <p className="pf-project-landing-positioning">{project.developer} · {project.location}</p>
            <p>{t("This project is listed for preview. Its workspace has yet to be set up.")}</p>
            <div className="pf-project-landing-actions">
              <button type="button" className="primary" onClick={onProjects}>{t("Back to projects")}</button>
            </div>
          </div>
          <div className="pf-project-landing-hero-media" aria-hidden="true" />
        </section>
      </main>
    );
  }
  const landing = project.landing;
  const inventoryActions = landing.inventoryActions;
  const openOverviewLabel = inventoryActions?.overview || "Explore Overview";
  const openDetailLabel = inventoryActions?.detail || "Open Detail workspace";
  const ResourceRow = landing.resourcesAreReadOnly ? "div" : "button";
  const sectionNav = [
    { id: "project-introduction", label: "Introduction" },
    { id: "project-location", label: "Location", visible: Boolean(landing.location) },
    { id: "project-masterplan", label: "Masterplan" },
    { id: "project-products", label: "Products", visible: Boolean(landing.products?.length) },
    { id: "project-lifestyle", label: "Lifestyle", visible: Boolean(landing.lifestyle?.length) },
    { id: "project-resources", label: "Resources", visible: Boolean(landing.resources?.length) },
    { id: "project-contact", label: inventoryActions ? "Giỏ hàng" : "Contact" },
  ];

  return (
    <main className="pf-project-landing" data-tone={project.tone}>
      <ProjectSectionNav items={sectionNav} />

      <section id="project-introduction" data-project-section className="pf-project-landing-hero">
        <div className="pf-project-landing-hero-copy">
          <SectionLabel>{t("PROJECT INTRODUCTION")}</SectionLabel>
          <h1>{project.name}</h1>
          <p className="pf-project-landing-positioning">{t(landing.positioning)}</p>
          <div className="pf-project-landing-actions">
            <button type="button" className="primary" onClick={onOverview}>{t(inventoryActions?.overview || "Explore project")} <span aria-hidden="true">→</span></button>
            <button type="button" className="quiet" onClick={onDetail}>{t(inventoryActions?.detail || "Open design workspace")}</button>
          </div>
        </div>
        <div className="pf-project-landing-hero-media" aria-label={t("Project hero visual placeholder")}>
          <span>{t("HERO VISUAL / PROJECT FILM")}</span>
          <b>{project.code}</b>
        </div>
      </section>

      <section className="pf-project-landing-facts" aria-label={t("Project facts")}>
        {FACTS.map(([label, getValue]) => (
          <article key={label}><span>{t(label)}</span><strong>{t(getValue(project))}</strong></article>
        ))}
      </section>

      <section className="pf-project-landing-story pf-project-landing-section">
        <div className="pf-project-landing-section-head">
          <SectionLabel>{t("WHY THIS PROJECT")}</SectionLabel>
          <h2>{t("A reason to care,")}<br /><em>{t("before the details.")}</em></h2>
        </div>
        <div className="pf-project-landing-value-grid">
          {landing.valuePillars.map((item) => (
            <article key={item.index}><span>{item.index}</span><h3>{t(item.title)}</h3><p>{t(item.copy)}</p></article>
          ))}
        </div>
      </section>

      <section id="project-location" data-project-section className="pf-project-landing-split pf-project-landing-section">
        <div className="pf-project-landing-map-placeholder">
          <span>{t("LOCATION / CONNECTIVITY MAP")}</span>
          <strong>{project.location}</strong>
          <small>{t("Map, nearby destinations and travel times will live here.")}</small>
        </div>
        <div className="pf-project-landing-split-copy">
          <SectionLabel>{t("LOCATION & CONNECTIVITY")}</SectionLabel>
          <h2>{t("Turn geography into a buyer benefit.")}</h2>
          <p>{t(landing.location.description)}</p>
          <div className="pf-project-landing-mini-facts">
            {landing.location.destinations.map((item, index) => <span key={`${t(item)}-${index}`}><b>0{index + 1}</b> {t(item)}</span>)}
          </div>
        </div>
      </section>

      <section id="project-masterplan" data-project-section className="pf-project-landing-masterplan pf-project-landing-section">
        <div className="pf-project-landing-section-head compact">
          <SectionLabel>{t("MASTERPLAN")}</SectionLabel>
          <h2>{t("See the project as a system.")}</h2>
          <p>{t(landing.masterplanDescription || "The landing page introduces the story. PlotFlow Overview takes the buyer or sales team deeper into the actual masterplan and availability context.")}</p>
        </div>
        <button type="button" className="pf-project-landing-masterplan-stage" onClick={onOverview}>
          <span>{t("MASTERPLAN / OVERVIEW PREVIEW")}</span><strong>{t(openOverviewLabel)}</strong><b aria-hidden="true">↗</b>
        </button>
      </section>

      {landing.products?.length > 0 && (
        <section id="project-products" data-project-section className="pf-project-landing-products pf-project-landing-section">
          <div className="pf-project-landing-section-head">
            <SectionLabel>{t("PRODUCT COLLECTION")}</SectionLabel>
            <h2>{t("Make the offer easy to understand.")}</h2>
          </div>
          <div className="pf-project-landing-product-grid">
            {landing.products.map((item, index) => (
              <article key={`${t(item.name)}-${index}`}>
                <div className="pf-project-landing-product-media"><span>{t("PRODUCT VISUAL")}</span></div>
                <span>0{index + 1}</span><h3>{t(item.name)}</h3><p>{t(item.meta)}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {landing.lifestyle?.length > 0 && (
        <section id="project-lifestyle" data-project-section className="pf-project-landing-lifestyle pf-project-landing-section">
          <div className="pf-project-landing-section-head compact">
            <SectionLabel>{t("LIFESTYLE & AMENITIES")}</SectionLabel>
            <h2>{t("Sell the experience, not a checklist.")}</h2>
          </div>
          <div className="pf-project-landing-lifestyle-grid">
            {landing.lifestyle.map((item, index) => (
              <article key={`${t(item.title)}-${index}`}><span>0{index + 1}</span><h3>{t(item.title)}</h3><p>{t(item.copy)}</p></article>
            ))}
          </div>
        </section>
      )}

      <section className="pf-project-landing-trust pf-project-landing-section">
        <div>
          <SectionLabel>{t("DEVELOPER & TRUST")}</SectionLabel>
          <h2>{project.developer}</h2>
          <p>{t(landing.trust.copy)}</p>
        </div>
        <div className="pf-project-landing-trust-proof">
          {landing.trust.proof.map((item, index) => (
            <div className="pf-project-landing-trust-item" key={`${t(item)}-${index}`}>
              <span>{index < 3 ? t(["TRACK RECORD", "PROJECT FACT", "CURRENT STATUS"][index]) : t("PROOF {{1}}", String(index + 1).padStart(2, "0"))}</span>
              <strong>{t(item)}</strong>
            </div>
          ))}
        </div>
      </section>

      {landing.resources?.length > 0 && (
        <section id="project-resources" data-project-section className="pf-project-landing-resources pf-project-landing-section">
          <div className="pf-project-landing-section-head compact">
            <SectionLabel>{t("SALES RESOURCES")}</SectionLabel>
            <h2>{t("Everything a serious buyer asks for.")}</h2>
            <p>{t(landing.resourcesDescription || "This block is a resource center: each row represents a document or sales asset. Public files can open directly; sensitive or frequently updated files can later be lead-gated or permission-controlled.")}</p>
          </div>
          <div className="pf-project-landing-resource-list">
            {landing.resources.map((item, index) => (
              <ResourceRow type={landing.resourcesAreReadOnly ? undefined : "button"} className="pf-project-landing-resource-row" key={item.name}>
                <span>0{index + 1}</span>
                <span className="pf-project-landing-resource-copy">
                  <strong>{t(item.name)}</strong>
                  <small>{t(item.description)}</small>
                </span>
                <em>{t(item.status)}</em>
                {!landing.resourcesAreReadOnly && <b>→</b>}
              </ResourceRow>
            ))}
          </div>
        </section>
      )}

      <section id="project-contact" data-project-section className="pf-project-landing-conversion pf-project-landing-section">
        {inventoryActions ? <>
          <div className="pf-project-landing-conversion-copy">
            <h2>{inventoryActions.heading}</h2>
            <p>{inventoryActions.description}</p>
          </div>
          <div className="pf-project-landing-actions">
            <button type="button" className="primary" onClick={onDetail}>{openDetailLabel}</button>
            <button type="button" className="quiet" onClick={onOverview}>{openOverviewLabel}</button>
          </div>
        </> : <>
          <div className="pf-project-landing-conversion-copy">
            <SectionLabel>{t("CONVERSION")}</SectionLabel>
            <h2>{t("Ready for the")}<br /><em>{t("next conversation?")}</em></h2>
            <p>{t("This is the primary lead-capture moment. Keep the form short, explain what the visitor receives, and make the next step feel concrete.")}</p>
          </div>
          <form className="pf-project-landing-form" onSubmit={(event) => event.preventDefault()}>
            <label><span>{t("Name")}</span><input placeholder={t("Your name")} /></label>
            <label><span>{t("Phone")}</span><input placeholder={t("Phone number")} /></label>
            <label><span>{t("Email · optional")}</span><input placeholder={t("Email address")} /></label>
            <label><span>{t("Interest")}</span><select defaultValue=""><option value="" disabled>{t("Select an interest")}</option><option>{t("Price list")}</option><option>{t("Floorplan")}</option><option>{t("Sales consultation")}</option><option>{t("Project information")}</option></select></label>
            <button type="submit">{t("Request project pack")} <span>→</span></button>
            <small>{t("Wireframe only — no lead submission is connected yet.")}</small>
          </form>
        </>}
      </section>

      <section className="pf-project-landing-faq pf-project-landing-section">
        <div className="pf-project-landing-section-head compact">
          <SectionLabel>{t("FAQ / OBJECTION HANDLING")}</SectionLabel>
          <h2>{t("Answer the questions that block action.")}</h2>
        </div>
        <div className="pf-project-landing-faq-list">
          {landing.faq.map((item, index) => (
            <details key={`${t(item.question)}-${index}`}>
              <summary>
                <span>0{index + 1}</span>
                <strong>{t(item.question)}</strong>
                <b aria-hidden="true">+</b>
              </summary>
              <p>{t(item.answer)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="pf-project-landing-final">
        <span>{project.name}</span>
        <h2>{t("Understand the project.")}<br /><em>{t("Then explore the real work.")}</em></h2>
        <div>
          <button type="button" onClick={onOverview}>{t(openOverviewLabel)} <span aria-hidden="true">→</span></button>
          <button type="button" className="quiet" onClick={onDetail}>{t(openDetailLabel)}</button>
        </div>
      </section>
    </main>
  );
}

