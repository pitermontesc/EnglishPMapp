// Small DOM helpers shared by every screen: lookups, elements, Spanish lines, icons and dates.
import { ICONS } from "../ui-icons.js";

export const $ = (id) => document.getElementById(id);
export function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
// Explanations and translations in Spanish, marked as such for screen readers and the browser.
export function es(tag, cls, text) { const e = el(tag, "es " + (cls || ""), text); e.lang = "es"; return e; }
export function icon(name) { return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + "</svg>"; }
export function setButton(btn, name, label) { btn.innerHTML = icon(name) + (label ? "<span>" + label + "</span>" : ""); }
// Brings a card back into view when its top is hidden above or under the sticky top bar (a game's lobby after
// its taller end screen, for example).
export function revealCard(card) {
  if (!card) return;
  const bar = document.querySelector(".topbar"), top = bar ? bar.getBoundingClientRect().bottom : 0, r = card.getBoundingClientRect();
  if (r.top >= top + 4) return;
  window.scrollTo({ top: Math.max(0, window.scrollY + r.top - top - 12), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "instant" });
}
export function shortDate(key) {
  if (!key) return "";
  const d = new Date(key + "T12:00:00");
  return isNaN(d) ? key : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
