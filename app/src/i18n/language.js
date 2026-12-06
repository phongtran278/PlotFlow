import { messages } from "./messages.js";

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
  }
  for (const listener of listeners) listener();
}

export function t(message, ...values) {
  if (typeof message !== "string") return message;
  const translation = Object.hasOwn(messages, message) ? messages[message][language] : message;
  return values.length ? translation.replace(/\{\{(\d+)\}\}/g, (_, n) => String(values[Number(n) - 1] ?? "")) : translation;
}
