import { useId, useRef, useState } from "react";
import { t as uiText } from "../i18n/language.js";
import "./GlobalNav.css";
import LanguageSwitch from "../i18n/LanguageSwitch.jsx";
import BrandWordmark from "./BrandWordmark.jsx";

function go(path) {
  if (window.location.pathname === path) return;
  window.location.assign(path);
}

export default function GlobalNav({ active = "", onProduct, onProjects, onPricing, onOpenWorkspace, onSignIn }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuButton = useRef(null);
  const menu = useRef(null);
  function closeMenuOnEscape(event) {
    if (event.key !== "Escape" || !menuOpen) return;
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  const product = onProduct || (() => go("/"));
  const projects = onProjects || (() => go("/projects"));
  const pricing = onPricing || (() => go("/pricing"));
  const workspace = onOpenWorkspace || projects;

  return (
    <header className="pf-global-nav" onKeyDown={closeMenuOnEscape}>
      <div className="pf-global-nav-start">
        <BrandWordmark className="pf-global-nav-brand" onClick={product} />
        {onSignIn && <button className="pf-global-nav-signin" type="button" onClick={onSignIn}>
          {uiText("Sign in")} <span aria-hidden="true">↗</span>
        </button>}
      </div>
      <nav ref={menu} id={menuId} className="pf-global-nav-links" data-expanded={menuOpen} aria-label={uiText("PlotFlow navigation")}>
        <button type="button" className={active === "product" ? "active" : ""} onClick={() => { setMenuOpen(false); product(); }}>{uiText("Product")}</button>
        <button type="button" className={active === "projects" ? "active" : ""} onClick={() => { setMenuOpen(false); projects(); }}>{uiText("Projects")}</button>
        <button type="button" className={active === "pricing" ? "active" : ""} onClick={() => { setMenuOpen(false); pricing(); }}>{uiText("Pricing") + " "}<i aria-hidden="true">✦</i></button>
      </nav>
      <div className="pf-global-nav-actions">
        <button
          ref={menuButton}
          type="button"
          className="pf-global-nav-menu"
          aria-controls={menuId}
          aria-expanded={menuOpen}
          aria-label={uiText("Navigation menu")}
          onClick={() => {
            setMenuOpen(!menuOpen);
            if (!menuOpen) requestAnimationFrame(() => menu.current?.querySelector("button")?.focus());
          }}
        >☰</button>
        <LanguageSwitch />
        <button type="button" className="pf-global-nav-cta" onClick={workspace}>{uiText("Open workspace") + " "}<span>↗</span></button>
      </div>
    </header>
  );
}
