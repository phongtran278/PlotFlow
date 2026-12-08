import { messages } from "./messages.js";
import { interfaceMessages } from "./interfaceMessages.js";

const preference = "plotflow_language";
const listeners = new Set();
const isLanguage = value => value === "en" || value === "vi";

function readLanguage() {
  if (typeof document === "undefined") return "en";
  const value = document.cookie.split(";").map(item => item.trim())
    .find(item => item.startsWith(preference + "="))?.slice(preference.length + 1);
  return isLanguage(value) ? value : "en";
}

let language = readLanguage();
if (typeof document !== "undefined") document.documentElement.lang = language;

export const getLanguage = () => language;
export const getDefaultLanguage = () => "en";

export function subscribeLanguage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setLanguage(next) {
  if (!isLanguage(next) || next === language) return;
  language = next;
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
    const secure = document.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${preference}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    localizeRuntime(document);
  }
  for (const listener of listeners) listener();
}

export function t(message, ...values) {
  if (typeof message !== "string") return message;
  const translation = Object.hasOwn(interfaceMessages, message) ? interfaceMessages[message][language]
    : Object.hasOwn(messages, message) ? messages[message][language] : message;
  return values.length ? translation.replace(/\{\{(\d+)\}\}/g, (_, n) => String(values[Number(n) - 1] ?? "")) : translation;
}

// Imperatively created controls keep their message keys on the nodes so locale
// changes can update labels in place without resetting tool or selection state.
export function localizeRuntime(root) {
  for (const node of root.querySelectorAll("[data-ui-text], [data-ui-title], [data-ui-label]")) {
    const { uiText, uiTitle, uiLabel } = node.dataset;
    if (uiText !== undefined && node.textContent !== t(uiText)) node.textContent = t(uiText);
    if (uiTitle && node.title !== t(uiTitle)) node.title = t(uiTitle);
    if (uiLabel && node.getAttribute("aria-label") !== t(uiLabel)) node.setAttribute("aria-label", t(uiLabel));
  }
}
