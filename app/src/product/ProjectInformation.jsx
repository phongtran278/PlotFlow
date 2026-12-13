import ProjectSectionNav from "./ProjectSectionNav.jsx";
import "./ProjectInformation.css";

const SECTIONS = [
  { id: "project-summary", label: "Tổng quan" },
  { id: "project-zones", label: "Phân khu" },
  { id: "project-location", label: "Vị trí" },
  { id: "project-amenities", label: "Tiện ích" },
  { id: "project-documents", label: "Tài liệu" },
  { id: "project-legal", label: "Pháp lý" },
];

function InformationCards({ items }) {
  return (
    <div className="pf-info-grid">
      {items.map(item => (
        <article className="pf-info-card" key={item.name}>
          {item.label && <small>{item.label}</small>}
          <h3>{item.name}</h3>
          <p>{item.text}</p>
        </article>
      ))}
    </div>
  );
}

function DocumentList({ items }) {
  return (
    <ul className="pf-info-documents" role="list">
      {items.map(item => (
        <li key={item.name}>
          <strong>{item.name}</strong>
          <p>{item.text}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ProjectInformation({ project, information, onOverview, onDetail }) {
  return (
    <main className="pf-project-landing pf-project-information" data-tone={project.tone}>
      <ProjectSectionNav items={SECTIONS} />

      <section className="pf-project-landing-hero" aria-labelledby="project-title">
        <div className="pf-project-landing-hero-copy">
          <span className="pf-project-landing-label">{project.location}</span>
          <h1 id="project-title">{project.name}</h1>
          <p className="pf-project-landing-positioning">{information.introduction}</p>
          <div className="pf-project-landing-actions">
            <button type="button" className="primary" onClick={onDetail}>Mở giỏ hàng <span aria-hidden="true">→</span></button>
            <button type="button" className="quiet" onClick={onOverview}>Tổng quan giỏ hàng</button>
          </div>
        </div>
      </section>

      <section id="project-summary" data-project-section className="pf-project-landing-section">
        <h2>Tổng quan dự án</h2>
        <dl className="pf-info-facts">
          {information.facts.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <InformationCards items={information.highlights} />
      </section>

      <section id="project-zones" data-project-section className="pf-project-landing-section">
        <h2>Các phân khu</h2>
        <InformationCards items={information.zones} />
      </section>

      <section id="project-location" data-project-section className="pf-project-landing-section">
        <h2>Vị trí và kết nối</h2>
        <p className="pf-info-intro">{information.location}</p>
        <InformationCards items={information.connections} />
      </section>

      <section id="project-amenities" data-project-section className="pf-project-landing-section">
        <h2>Tiện ích theo quy hoạch</h2>
        <InformationCards items={information.amenities} />
      </section>

      <section id="project-documents" data-project-section className="pf-project-landing-section">
        <h2>Tài liệu dự án</h2>
        <DocumentList items={information.documents} />
      </section>

      <section id="project-legal" data-project-section className="pf-project-landing-section">
        <h2>Hồ sơ pháp lý</h2>
        <DocumentList items={information.legal} />
      </section>
    </main>
  );
}
