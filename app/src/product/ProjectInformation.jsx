import ProjectSectionNav from "./ProjectSectionNav.jsx";
import "./ProjectInformation.css";

const SECTIONS = [
  { id: "project-summary", label: "Tổng quan" },
  { id: "project-zones", label: "Phân khu" },
  { id: "project-location", label: "Vị trí" },
  { id: "project-amenities", label: "Tiện ích" },
  { id: "project-documents", label: "Tài liệu" },
  { id: "project-legal", label: "Pháp lý" },
  { id: "project-faq", label: "Câu hỏi thường gặp" },
];

function ProjectPhoto({ image, eager = false }) {
  return (
    <figure className="pf-info-photo">
      <img src={image.src} alt={image.alt} width="450" height="300"
        loading={eager ? "eager" : "lazy"} decoding="async" />
      <figcaption>Ảnh phối cảnh · Vinhomes Market</figcaption>
    </figure>
  );
}

function InformationCards({ items }) {
  return (
    <div className="pf-info-grid">
      {items.map(item => (
        <article className="pf-info-card" key={item.name}>
          {item.image && <ProjectPhoto image={item.image} />}
          {item.label && <small>{item.label}</small>}
          <h3>{item.name}</h3>
          <p>{item.text}</p>
          {item.url && <a href={item.url} target="_blank" rel="noopener noreferrer"
            aria-label={`Xem thêm về ${item.name} trên Vinhomes Market`}>Xem trên Vinhomes Market <span aria-hidden="true">↗</span></a>}
        </article>
      ))}
    </div>
  );
}

function SourceLinks({ items }) {
  return (
    <ul className="pf-info-links">
      {items.map(item => (
        <li key={item.url}>
          <a href={item.url} target="_blank" rel="noopener noreferrer">
            <strong>{item.name}</strong>
            <small>{item.text}</small>
            <span aria-hidden="true">↗</span>
          </a>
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
        <ProjectPhoto image={information.hero} eager />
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
        <SourceLinks items={information.documents} />
      </section>

      <section id="project-legal" data-project-section className="pf-project-landing-section">
        <h2>Hồ sơ pháp lý</h2>
        <SourceLinks items={information.legal} />
      </section>

      <section id="project-faq" data-project-section className="pf-project-landing-section">
        <h2>Câu hỏi thường gặp</h2>
        <div className="pf-info-faq">
          {information.faq.map(item => (
            <details key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
        <p className="pf-info-source">
          Nguồn thông tin và ảnh phối cảnh <a href={information.sourceUrl} target="_blank" rel="noopener noreferrer">Vinhomes Market ↗</a>
        </p>
      </section>
    </main>
  );
}
