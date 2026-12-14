import { displayPosterCode, posterInventory } from "./InventoryPoster.js";
import { useEffect, useState } from "react";
import { t } from "../i18n/language.js";
import LanguageSwitch from "../i18n/LanguageSwitch.jsx";
import WorkspaceAccount from "./WorkspaceAccount.jsx";
import ShareArtwork from "./ShareArtwork.jsx";
import { readWorkspaceRecord } from "./WorkspaceRecords.js";

export default function SalesLibrary() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const reload = () => readWorkspaceRecord("sales", { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) })
      .then(result => {
        setItems(result.items);
        setError("");
        setSelected(previous => result.items.some(item => item.id === previous) ? previous : null);
      }).catch(err => {
        if (!controller.signal.aborted) { setItems([]); setSelected(null); setError(err.message); }
      });
    void reload();
    const timer = window.setInterval(() => { if (!document.hidden) void reload(); }, 15000);
    window.addEventListener("focus", reload);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, []);

  const visible = (items || []).filter(item => displayPosterCode(item.code).includes(query.trim().toUpperCase()));
  return <div className="pf-sales-library">
    <header>
      <div><strong>PlotFlow</strong><small>Vinhomes Saigon Park</small></div>
      <LanguageSwitch />
      <WorkspaceAccount />
    </header>
    <main>
      <h1>{t("Sales library")}</h1>
      <label className="pf-records-field">{t("Search unit code")}
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      {!items && <p role="status">{t("Đang xử lý…")}</p>}
      {items && !visible.length && !error && <p>{t("No approved artwork has been shared with Sales yet.")}</p>}
      <div className="pf-sales-grid">{visible.map(item => {
        const path = `sales/${item.code}/${item.id}`;
        return <article key={item.id}>
          <h2>{displayPosterCode(item.code)}</h2>
          <small>{t(posterInventory(item.code) === "exclusive" ? "Giỏ độc quyền" : "Giỏ hàng chung")}</small>
          <p>{item.name}</p>
          <div className="pf-share-actions">
            <a href={`/v1/projects/vinhomes-saigon-park/${path}`} target="_blank" rel="noopener">{t("View PNG")}</a>
            <button type="button" onClick={() => setSelected(selected === item.id ? null : item.id)}>
              {t(selected === item.id ? "Đóng" : "Share artwork")}
            </button>
          </div>
          {selected === item.id && <ShareArtwork code={displayPosterCode(item.code)} id={item.id} path={path} />}
        </article>;
      })}</div>
    </main>
  </div>;
}
