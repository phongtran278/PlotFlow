import { t as uiText } from "../i18n/language.js";
import "./ProjectLanding.css";
import { canMountLegacyWorkspace } from "../project/ProjectWorkspacePolicy.js";
import ProjectSectionNav from "./ProjectSectionNav.jsx";

const FACTS = [
  ["Developer", (project) => project.developer],
  ["Location", (project) => project.location],
  ["Status", (project) => project.status],
  ["Project code", (project) => project.code],
];

function SectionLabel({ children }) {
  return <span className="pf-project-landing-label">{children}</span>;
}

export default function ProjectLanding({ project, onOverview, onDetail }) {
  const landing = project.landing;
  const workspaceReady = canMountLegacyWorkspace(project, "project");
  if (!workspaceReady) {
    return (
      <main className="pf-project-landing" data-tone={project.tone}>
        <section className="pf-project-landing-hero">
          <div className="pf-project-landing-hero-copy">
            <SectionLabel>{uiText("Sample project")}</SectionLabel>
            <h1>{project.name}</h1>
            <p>{project.developer} · {project.location}</p>
            <p className="pf-project-landing-positioning">{uiText("This project’s workspace is still being set up.")}</p>
          </div>
        </section>
      </main>
    );
  }
  const sectionNav = [
    { id: "project-introduction", label: "Introduction" },
    { id: "project-location", label: "Location", visible: Boolean(landing.location) },
    { id: "project-masterplan", label: "Masterplan" },
    { id: "project-products", label: "Products", visible: Boolean(landing.products?.length) },
    { id: "project-lifestyle", label: "Lifestyle", visible: Boolean(landing.lifestyle?.length) },
    { id: "project-resources", label: "Resources", visible: Boolean(landing.resources?.length) },
  ];

  return (
    <main className="pf-project-landing" data-tone={project.tone}>
      <ProjectSectionNav items={sectionNav} />

      <section id="project-introduction" data-project-section className="pf-project-landing-hero">
        <div className="pf-project-landing-hero-copy">
          <SectionLabel>{uiText("PROJECT INTRODUCTION")}</SectionLabel>
          <h1>{project.name}</h1>
          <p className="pf-project-landing-positioning">{uiText(landing.positioning)}</p>
          <div className="pf-project-landing-actions">
            <button type="button" className="primary" onClick={onOverview}>{uiText("Explore project") + " "}<span>→</span></button>
            <button type="button" className="quiet" onClick={onDetail}>{uiText("Open design workspace")}</button>
          </div>
        </div>
        <div className="pf-project-landing-hero-media" aria-label={uiText("Project hero visual placeholder")}>
          <span>{uiText("HERO VISUAL / PROJECT FILM")}</span>
          <b>{project.code}</b>
        </div>
      </section>

      <section className="pf-project-landing-facts" aria-label={uiText("Project facts")}>
        {FACTS.map(([label, getValue]) => (
          <article key={label}><span>{uiText(label)}</span><strong>{label === "Status" ? uiText(getValue(project)) : getValue(project)}</strong></article>
        ))}
      </section>

      <section className="pf-project-landing-story pf-project-landing-section">
        <div className="pf-project-landing-section-head">
          <SectionLabel>{uiText("WHY THIS PROJECT")}</SectionLabel>
          <h2>{uiText("A reason to care,")}<br /><em>{uiText("before the details.")}</em></h2>
        </div>
        <div className="pf-project-landing-value-grid">
          {landing.valuePillars.map((item) => (
            <article key={item.index}><span>{item.index}</span><h3>{uiText(item.title)}</h3><p>{uiText(item.copy)}</p></article>
          ))}
        </div>
      </section>

      <section id="project-location" data-project-section className="pf-project-landing-split pf-project-landing-section">
        <div className="pf-project-landing-map-placeholder">
          <span>{uiText("LOCATION / CONNECTIVITY MAP")}</span>
          <strong>{project.location}</strong>
          <small>{uiText("Map, nearby destinations and travel times will live here.")}</small>
        </div>
        <div className="pf-project-landing-split-copy">
          <SectionLabel>{uiText("LOCATION & CONNECTIVITY")}</SectionLabel>
          <h2>{uiText("Turn geography into a buyer benefit.")}</h2>
          <p>{uiText(landing.location.description)}</p>
          <div className="pf-project-landing-mini-facts">
            {landing.location.destinations.map((item, index) => <span key={`${item}-${index}`}><b>0{index + 1}</b> {uiText(item)}</span>)}
          </div>
        </div>
      </section>

      <section id="project-masterplan" data-project-section className="pf-project-landing-masterplan pf-project-landing-section">
        <div className="pf-project-landing-section-head compact">
          <SectionLabel>{uiText("MASTERPLAN")}</SectionLabel>
          <h2>{uiText("See the project as a system.")}</h2>
          <p>{uiText("The landing page introduces the story. PlotFlow Overview takes the buyer or sales team deeper into the actual masterplan and availability context.")}</p>
        </div>
        <button type="button" className="pf-project-landing-masterplan-stage" onClick={onOverview}>
          <span>{uiText("MASTERPLAN / OVERVIEW PREVIEW")}</span><strong>{uiText("Explore Overview")}</strong><b>↗</b>
        </button>
      </section>

      {landing.products?.length > 0 && (
        <section id="project-products" data-project-section className="pf-project-landing-products pf-project-landing-section">
          <div className="pf-project-landing-section-head">
            <SectionLabel>{uiText("PRODUCT COLLECTION")}</SectionLabel>
            <h2>{uiText("Make the offer easy to understand.")}</h2>
          </div>
          <div className="pf-project-landing-product-grid">
            {landing.products.map((item, index) => (
              <article key={`${uiText(item.name)}-${index}`}>
                <div className="pf-project-landing-product-media"><span>{uiText("PRODUCT VISUAL")}</span></div>
                <span>0{index + 1}</span><h3>{uiText(item.name)}</h3><p>{uiText(item.meta)}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {landing.lifestyle?.length > 0 && (
        <section id="project-lifestyle" data-project-section className="pf-project-landing-lifestyle pf-project-landing-section">
          <div className="pf-project-landing-section-head compact">
            <SectionLabel>{uiText("LIFESTYLE & AMENITIES")}</SectionLabel>
            <h2>{uiText("Sell the experience, not a checklist.")}</h2>
          </div>
          <div className="pf-project-landing-lifestyle-grid">
            {landing.lifestyle.map((item, index) => (
              <article key={`${uiText(item.title)}-${index}`}><span>0{index + 1}</span><h3>{uiText(item.title)}</h3><p>{uiText(item.copy)}</p></article>
            ))}
          </div>
        </section>
      )}

      <section className="pf-project-landing-trust pf-project-landing-section">
        <div>
          <SectionLabel>{uiText("DEVELOPER & TRUST")}</SectionLabel>
          <h2>{project.developer}</h2>
          <p>{uiText(landing.trust.copy)}</p>
        </div>
        <div className="pf-project-landing-trust-proof">
          {landing.trust.proof.map((item, index) => (
            <div className="pf-project-landing-trust-item" key={`${item}-${index}`}>
              <span>{index < 3 ? uiText(["TRACK RECORD", "PROJECT FACT", "CURRENT STATUS"][index]) : uiText("PROOF {{1}}", String(index + 1).padStart(2, "0"))}</span>
              <strong>{uiText(item)}</strong>
            </div>
          ))}
        </div>
      </section>

      {landing.resources?.length > 0 && (
        <section id="project-resources" data-project-section className="pf-project-landing-resources pf-project-landing-section">
          <div className="pf-project-landing-section-head compact">
            <SectionLabel>{uiText("SALES RESOURCES")}</SectionLabel>
            <h2>{uiText("Everything a serious buyer asks for.")}</h2>
            <p>{uiText("These documents are listed for reference. Downloads are not available here yet.")}</p>
          </div>
          <div className="pf-project-landing-resource-list">
            {landing.resources.map((item, index) => (
              <article key={`${uiText(item.name)}-${index}`}>
                <span>0{index + 1}</span>
                <span className="pf-project-landing-resource-copy">
                  <strong>{uiText(item.name)}</strong>
                  <small>{uiText(item.description)}</small>
                </span>
                <em>{uiText("Unavailable")}</em>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="pf-project-landing-faq pf-project-landing-section">
        <div className="pf-project-landing-section-head compact">
          <SectionLabel>{uiText("FAQ / OBJECTION HANDLING")}</SectionLabel>
          <h2>{uiText("Answer the questions that block action.")}</h2>
        </div>
        <div className="pf-project-landing-faq-list">
          {landing.faq.map((item, index) => (
            <details key={`${uiText(item.question)}-${index}`}>
              <summary>
                <span>0{index + 1}</span>
                <strong>{uiText(item.question)}</strong>
                <b aria-hidden="true">+</b>
              </summary>
              <p>{uiText(item.answer)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="pf-project-landing-final">
        <span>{project.name}</span>
        <h2>{uiText("Understand the project.")}<br /><em>{uiText("Then explore the real work.")}</em></h2>
        <div>
          <button type="button" onClick={onOverview}>{uiText("Explore Overview") + " "}<span>→</span></button>
          <button type="button" className="quiet" onClick={onDetail}>{uiText("Open Detail workspace")}</button>
        </div>
      </section>
    </main>
  );
}
