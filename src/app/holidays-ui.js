// Holiday looks on screen: which one is on (season.js), the banner on Today and the country list in Settings.
import { getSetting } from "../platform/storage.js";
import { holidayOn, applyHoliday, currentHoliday, holidayWord, countdown, nextHoliday, byId, holidaysOf } from "../season.js";
import { COUNTRIES, detectCountry } from "../countries.js";
import { $, icon } from "../ui/dom.js";

// ---------- holiday looks (season.js) ----------
// The old Christmas setting "on" now means automatic.
export function seasonSetting() { const v = getSetting("season", "auto"); return v === "on" ? "auto" : v; }
// The learner's country, for its own holidays: picked in Settings, or found on this device
// (its time zone, then its language's region). Nothing is sent anywhere.
export function countrySetting() { return getSetting("country", "auto"); }
export function country() {
  const v = countrySetting();
  return v === "auto" ? detectCountry() : COUNTRIES[v] ? v : null;
}
// The country list in Settings, and the country's holidays under "Try a holiday now".
export const localGroup = typeof document !== "undefined" ? document.createElement("optgroup") : null;
export function fillCountry() {
  const sel = $("set-country"), found = detectCountry();
  if (!sel.options.length) {
    sel.appendChild(Object.assign(document.createElement("option"), { value: "auto" }));
    sel.appendChild(Object.assign(document.createElement("option"), { value: "none", textContent: "None: only the general holidays" }));
    Object.entries(COUNTRIES).sort((a, b) => a[1].name.localeCompare(b[1].name))
      .forEach(([code, c]) => sel.appendChild(Object.assign(document.createElement("option"), { value: code, textContent: c.name })));
  }
  sel.options[0].textContent = "Automatic: " + (found ? COUNTRIES[found].name : "not found on this device");
  sel.value = COUNTRIES[countrySetting()] || countrySetting() === "none" ? countrySetting() : "auto";
  const c = country(), mine = holidaysOf(c);
  localGroup.innerHTML = "";
  if (mine.length) {
    localGroup.label = "Holidays in " + COUNTRIES[c].name;
    mine.forEach((h) => localGroup.appendChild(Object.assign(document.createElement("option"), { value: h.id, textContent: h.name })));
    const season = $("set-season"); season.insertBefore(localGroup, season.querySelector("optgroup[label='Special event']"));
  } else localGroup.remove();
  $("country-hint").textContent = (c ? "Holidays in " + COUNTRIES[c].name + (mine.length ? ": " + mine.map((h) => h.name).join(", ") + ". " : ". ") : "No country: only the general holidays. ") +
    "Automatic finds your country from this device's time zone; nothing is sent anywhere. The general holidays stay too.";
}
export function dressUp() {
  const h = holidayOn(seasonSetting(), new Date(), country());
  applyHoliday(h);
  renderHoliday();
}
// The banner on Today and the line in Settings that says which holiday is on and which comes next.
export function renderHoliday() {
  const h = currentHoliday(), box = $("hol-banner");
  box.hidden = !h;
  if (h) {
    const when = countdown(h), w = holidayWord(h);
    $("hol-k").textContent = h.days <= 0 ? "Holiday" : "Coming up";
    $("hol-name").textContent = h.days <= 0 ? h.greet : h.name;
    $("hol-when").innerHTML = "";
    if (h.days > 0) $("hol-when").append(when, Object.assign(document.createElement("span"), { className: "hol-date", textContent: " · " + h.at.toLocaleDateString("en-US", { month: "long", day: "numeric" }) }));
    $("hol-en").innerHTML = icon("speaker") + "<span></span>";
    $("hol-en").lastChild.textContent = w.en;
    $("hol-es").textContent = w.es;
    $("hol-word").setAttribute("aria-label", "Holiday word: " + w.en + " (" + w.es + "). Play it");
    $("hol-word").title = w.es + " · tap to hear it";
  }
  const n = nextHoliday(new Date(), country()), v = seasonSetting(), hint = $("season-hint");
  const base = "As a holiday gets close, the app takes its colors, something falls behind the page, lights hang under the top bar and Ravncito wears a hat and sneakers in its colors. Today shows a countdown and a holiday word. With reduced motion turned on in your system, nothing falls.";
  let now = "";
  if (v === "auto") now = (h ? "Now: " + h.name + ". " : "") + (n ? "Next: " + n.name + ", from " + n.starts.toLocaleDateString("en-US", { month: "long", day: "numeric" }) + ". " : "");
  else if (byId(v)) now = "Showing " + byId(v).name + " now. Choose Automatic to follow the calendar. ";
  hint.textContent = now + base;
}
