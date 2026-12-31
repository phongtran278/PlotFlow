import React, { useState } from "react";
import { sectionLabel } from "./landingTemplates.mjs";
import "./LandingLivePreview.css";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function safeBrandAccent(value) {
  return typeof value === "string" && HEX_COLOR.test(value.trim()) ? value.trim() : "";
}

// Purely presentational live preview shared by CMS LandingBuilder and Design System.
// Consumes plotflow-tokens.css; never performs network calls or mutates draft state.
export default function LandingLivePreview({
  lang = "vi",
  projectName = "",
  brandColor = "",
  title = "",
  description = "",
  sections = [],
}) {
  const [viewport, setViewport] = useState("desktop");
  const vi = lang !== "en";
  const accent = safeBrandAccent(brandColor);
  const frameStyle = accent ? { "--pf-preview-accent": accent } : undefined;
  const displayName = projectName || title || (vi ? "Dự án mới" : "New project");

  return (
    <aside className="pf-landing-preview" aria-label={vi ? "Xem trước trực tiếp" : "Live preview"}>
      <div className="pf-landing-preview-bar">
        <div>
          <strong>{vi ? "Xem trước trực tiếp" : "Live preview"}</strong>
          <small>{vi ? "Tự cập nhật khi sửa hoặc kéo-thả" : "Updates live as you edit or drag"}</small>
        </div>
        <div className="pf-landing-preview-modes" role="group" aria-label={vi ? "Khung màn hình" : "Preview viewport"}>
          <button
            type="button"
            className={viewport === "desktop" ? "is-active" : ""}
            aria-pressed={viewport === "desktop"}
            onClick={() => setViewport("desktop")}
          >
            {vi ? "Máy tính" : "Desktop"}
          </button>
          <button
            type="button"
            className={viewport === "mobile" ? "is-active" : ""}
            aria-pressed={viewport === "mobile"}
            onClick={() => setViewport("mobile")}
          >
            {vi ? "Điện thoại" : "Mobile"}
          </button>
        </div>
      </div>

      <div className={`pf-landing-preview-canvas is-${viewport}`} style={frameStyle}>
        <header className="pf-landing-preview-header">
          <span className="pf-landing-preview-brand">PlotFlow</span>
          <span className="pf-landing-preview-meta">{displayName}</span>
        </header>

        <div className="pf-landing-preview-body">
          {sections.length === 0 ? (
            <p className="pf-landing-preview-empty">
              {vi ? "Chọn mẫu khởi tạo hoặc thêm khối để xem trước." : "Apply a starter template or add sections to preview."}
            </p>
          ) : (
            sections.map((section, index) => {
              const isHero = section.type === "hero" || index === 0;
              const heading = section.heading?.trim() || sectionLabel(section.type, lang);
              return (
                <section key={section.id || `${section.type}-${index}`} className={`pf-landing-preview-section is-${section.type}`}>
                  <span className="pf-landing-preview-badge">
                    {index + 1}. {sectionLabel(section.type, lang)}
                  </span>
                  {isHero ? (
                    <>
                      <p className="pf-landing-preview-project">{displayName}</p>
                      <h1>{heading}</h1>
                    </>
                  ) : (
                    <h2>{heading}</h2>
                  )}
                  {section.text?.trim() ? (
                    <p className="pf-landing-preview-text">{section.text}</p>
                  ) : (
                    <p className="pf-landing-preview-placeholder">
                      {isHero && description?.trim()
                        ? description
                        : (vi ? "Nội dung khối sẽ hiển thị tại đây…" : "Section copy will appear here…")}
                    </p>
                  )}
                  {Array.isArray(section.images) && section.images.length > 0 && (
                    <div className="pf-landing-preview-images">
                      {section.images.map(id => (
                        <img key={id} src={`/v1/cms/admin/media/${encodeURIComponent(id)}`} alt={heading} loading="lazy" />
                      ))}
                    </div>
                  )}
                  {section.type === "cta" && (
                    <span className="pf-landing-preview-cta">
                      {vi ? "Khám phá PlotFlow →" : "Explore PlotFlow →"}
                    </span>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
