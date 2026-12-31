import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import { t as uiText } from "../i18n/language.js";

const compactCode = (value) => normalizeUnitCode(value).replace(/-/g, "");

export function matchOverviewUnitCodes(codes, query) {
  const needle = compactCode(query);
  if (!query.trim()) return codes;
  if (!needle) return [];
  const exact = [];
  const partial = [];
  for (const code of codes) {
    const key = compactCode(code);
    if (key === needle) exact.push(code);
    else if (key.includes(needle)) partial.push(code);
  }
  return [...exact, ...partial];
}

export function createOverviewUnitCodeSearch({ select, onSelect, labelForCode = code => code }) {
  const container = document.createElement("div");
  container.className = "pf-overview-unit-search";
  const input = document.createElement("input");
  input.type = "search";
  input.autocomplete = "off";
  input.spellcheck = false;
  const status = document.createElement("small");
  status.setAttribute("role", "status");
  container.append(input, status);
  let codes = [];
  let selected = "";
  let matches = [];

  function render() {
    matches = matchOverviewUnitCodes(codes, input.value);
    const options = matches.map(code => new Option(labelForCode(code), code));
    select.replaceChildren(new Option(uiText("Select unit code"), ""), ...options);
    select.value = matches.includes(selected) ? selected : "";
    select.disabled = !matches.length;
    status.hidden = !input.value.trim();
    status.textContent = matches.length
      ? uiText("{{1}} căn", matches.length)
      : uiText("Không có căn phù hợp bộ lọc.");
  }

  function localize() {
    input.setAttribute("aria-label", uiText("Tìm mã căn"));
    input.placeholder = uiText("Tìm mã căn...");
    select.setAttribute("aria-label", uiText("Select unit code"));
    render();
  }

  function choose(code) {
    if (!code) return;
    input.value = "";
    selected = code;
    render();
    onSelect(code);
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" && matches.length) {
      event.preventDefault();
      select.focus();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const query = compactCode(input.value);
      const exact = matches.filter(code => compactCode(code) === query);
      if (exact.length === 1) choose(exact[0]);
      else if (matches.length === 1) choose(matches[0]);
      else if (matches.length) select.focus();
    }
  });
  select.addEventListener("change", () => choose(select.value));

  return {
    container,
    localize,
    sync(nextCodes, nextSelected) {
      codes = nextCodes;
      selected = nextSelected;
      render();
    },
    select(code) {
      selected = code;
      if (code && codes.includes(code) && !matches.includes(code)) {
        input.value = "";
        render();
      } else {
        select.value = matches.includes(code) ? code : "";
      }
    },
  };
}
