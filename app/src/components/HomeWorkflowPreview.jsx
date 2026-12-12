import { useEffect, useRef, useState } from "react";
import { getLanguage, t } from "../i18n/language.js";
import Button from "./Button.jsx";
import mapImage from "../assets/home-preview-map.webp";
import lotImage from "../assets/home-preview-lot.webp";
import houseImage from "../assets/home-preview-house.webp";
import "./HomeWorkflowPreview.css";

const copy = {
  vi: {
    intro: "Biến dữ liệu giỏ hàng và mặt bằng thành artwork để designer xem, chỉnh và xuất.",
    watch: "Xem quy trình", demo: "Minh họa", detail: "Chi tiết căn",
    type: "Liền kề", architecture: "Hiện đại nhiệt đới", ready: "Poster xuất PNG",
    steps: [
      ["Chọn lô", "Tìm đúng căn trên mặt bằng", "Chọn mã căn để xác định vị trí trong dự án."],
      ["Mở Chi tiết", "Xem và chỉnh từng căn", "Mở mặt bằng và mẫu nhà trong cùng một khung để kiểm tra bố cục."],
      ["Xuất poster", "Ra bản để gửi đi", "Mặt bằng và ảnh mẫu nhà đi cùng mã căn trong poster PNG."],
    ],
  },
  en: {
    intro: "Turn sales data and masterplans into artwork designers can review, refine and export.",
    watch: "See the workflow", demo: "Preview", detail: "Unit detail",
    type: "Townhouse", architecture: "Modern tropical", ready: "PNG poster export",
    steps: [
      ["Locate a lot", "Find the right lot", "Select a unit code to locate it on the project masterplan."],
      ["Open Detail", "Review the unit", "Open the floor plan and house model together to check the composition."],
      ["Export poster", "Make it ready to share", "Export the lot map and house image with the unit code in a single PNG poster."],
    ],
  },
};

export default function HomeWorkflowPreview({ onOpenProject }) {
  const lang = getLanguage();
  const content = copy[lang];
  const [phase, setPhase] = useState(0);
  const steps = useRef([]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) setPhase(Number(entry.target.dataset.step));
      }
    }, { rootMargin: "-34% 0px -38% 0px" });
    steps.current.forEach(step => observer.observe(step));
    return () => observer.disconnect();
  }, []);

  function openStep(index) {
    setPhase(index);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    steps.current[index]?.scrollIntoView({ block: "center", behavior: reduce ? "instant" : "smooth" });
  }

  return (
    <section className="pf-home-story" id="product" aria-labelledby="pf-home-story-title">
      <header className="pf-home-story-intro">
        <h1 id="pf-home-story-title">
          {lang === "vi" ? <>Từ mặt bằng<br />đến <em>poster.</em></> : <>From masterplan<br />to <em>poster.</em></>}
        </h1>
        <div>
          <p>{content.intro}</p>
          <div className="pf-home-story-actions">
            <Button variant="primary" size="lg" onClick={onOpenProject}>{t("Explore projects")} <span aria-hidden="true">↗</span></Button>
            <a href="#workflow-preview">{content.watch} <span aria-hidden="true">↓</span></a>
          </div>
        </div>
      </header>

      <div className="pf-home-story-grid" id="workflow-preview">
        <figure className="pf-home-story-figure">
          <div className="pf-home-story-stage" data-phase={phase}>
            <img className="pf-home-story-map" src={mapImage} width="1240" height="731" fetchPriority="high" alt="" />
            <div className="pf-home-story-vignette" aria-hidden="true" />
            <div className="pf-home-story-project"><b>Vinhomes Saigon Park</b><span>{content.demo}</span></div>

            <div className="pf-home-story-pin" aria-hidden={phase === 2}>
              <i aria-hidden="true" />
              <span>TL30-01</span>
            </div>

            <div className="pf-home-story-detail" aria-hidden={phase !== 1}>
              <div><span>{content.detail}</span><strong>TL30-01</strong></div>
              <img src={lotImage} alt="" loading="lazy" width="670" height="517" />
              <footer><span>{content.type}</span><span>{content.architecture}</span></footer>
            </div>

            <div className="pf-home-story-output" aria-hidden={phase !== 2}>
              <article className="pf-home-story-poster">
                <header><b>Saigon Park</b><strong>TL30-01</strong></header>
                <img src={houseImage} alt="" loading="lazy" width="840" height="590" />
                <img src={lotImage} alt="" loading="lazy" width="670" height="517" />
                <p>{content.type} · {content.architecture}</p>
              </article>
              <span>{content.ready}</span>
            </div>
          </div>
          <figcaption>
            <nav className="pf-home-story-steps" aria-label={content.watch}>
              {content.steps.map(([label], index) => <button
                key={label} type="button" aria-current={phase === index ? "step" : undefined}
                onClick={() => openStep(index)}
              >{label}</button>)}
            </nav>
          </figcaption>
        </figure>

        <div className="pf-home-story-chapters">
          {content.steps.map(([label, title, description], index) => <article key={label}
            ref={element => { steps.current[index] = element; }}
            className={phase === index ? "is-current" : undefined} data-step={index}>
            <h2>{title}</h2>
            <p>{description}</p>
          </article>)}
        </div>
      </div>
    </section>
  );
}
