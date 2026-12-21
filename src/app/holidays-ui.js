// Holiday looks on screen: which one is on (season.js), the banner on Today and the country list in Settings.
import { getSetting, setSettings } from "../platform/storage.js";
import { holidayOn, applyHoliday, currentHoliday, holidayWord, countdown, nextHoliday, byId, holidaysOf, setSpecialDates, specialDates } from "../season.js";
import { cleanSpecial, KINDS, PALETTES, ordinal } from "../core/special.js";
import { redrawBuddy } from "../buddy.js";
import { COUNTRIES, detectCountry } from "../countries.js";
import { $, el, icon } from "../ui/dom.js";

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
const specialGroup = typeof document !== "undefined" ? document.createElement("optgroup") : null;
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
  // The learner's own special dates, to try them now.
  specialGroup.innerHTML = "";
  setSpecialDates(specialList());
  if (specialDates().length) {
    specialGroup.label = "Your special dates";
    specialDates().forEach((h) => specialGroup.appendChild(Object.assign(document.createElement("option"), { value: h.id, textContent: h.name })));
    $("set-season").appendChild(specialGroup);
  } else specialGroup.remove();
  $("country-hint").textContent = (c ? "Holidays in " + COUNTRIES[c].name + (mine.length ? ": " + mine.map((h) => h.name).join(", ") + ". " : ". ") : "No country: only the general holidays. ") +
    "Automatic finds your country from this device's time zone; nothing is sent anywhere. The general holidays stay too.";
}
export function dressUp() {
  setSpecialDates(specialList());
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

// ---------- your special dates (Settings) ----------
// Birthdays, anniversaries and family days the learner adds: kept in this device's settings, every year.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function specialList() { const v = getSetting("specialDates", []); return Array.isArray(v) ? v.map(cleanSpecial).filter(Boolean) : []; }
function describe(s) {
  const when = MONTHS[s.month - 1] + " " + s.day, y = new Date().getFullYear();
  const next = new Date(y, s.month - 1, s.day) < new Date(new Date().setHours(0, 0, 0, 0)) ? y + 1 : y, n = s.year ? next - s.year : 0;
  const age = n > 0 ? (s.kind === "birthday" ? ", turns " + n : s.kind === "anniversary" ? ", " + ordinal(n) : "") : "";
  return KINDS[s.kind].label + " \u00b7 " + when + age;
}
export function renderSpecial() {
  const box = $("special-list"), list = specialList();
  box.textContent = "";
  list.forEach((s) => {
    const li = el("li", "special-row");
    const sw = el("span", "special-sw"); sw.style.setProperty("--c1", PALETTES[s.palette].colors[0]); sw.style.setProperty("--c2", PALETTES[s.palette].colors[1]); sw.setAttribute("aria-hidden", "true");
    const body = el("span", "special-body"); body.append(el("b", "", s.name), el("span", "small hint", describe(s)));
    const show = el("button", "pill quiet", "Try it"); show.onclick = () => { setSettings({ season: s.id }); $("set-season").value = s.id; dressUp(); redrawBuddy(); };
    const del = el("button", "pill quiet", "Remove"); del.setAttribute("aria-label", "Remove " + s.name);
    del.onclick = () => {
      const patch = { specialDates: specialList().filter((x) => x.id !== s.id) };
      if (seasonSetting() === s.id) patch.season = "auto";
      setSettings(patch); afterSpecialChange("Removed " + s.name + ".");
    };
    li.append(sw, body, show, del);
    box.appendChild(li);
  });
  $("special-empty").hidden = list.length > 0;
}
function afterSpecialChange(msg) {
  fillCountry(); $("set-season").value = seasonSetting(); dressUp(); redrawBuddy(); renderSpecial();
  $("special-msg").textContent = msg;
}
export function wireSpecial() {
  const kind = $("sd-kind"), pal = $("sd-palette"), month = $("sd-month");
  Object.entries(KINDS).forEach(([k, v]) => kind.appendChild(Object.assign(document.createElement("option"), { value: k, textContent: v.label })));
  Object.entries(PALETTES).forEach(([k, v]) => pal.appendChild(Object.assign(document.createElement("option"), { value: k, textContent: v.label })));
  MONTHS.forEach((m, i) => month.appendChild(Object.assign(document.createElement("option"), { value: i + 1, textContent: m })));
  const yearLabel = () => { $("sd-year-l").textContent = kind.value === "birthday" ? "Year of birth (optional)" : kind.value === "anniversary" ? "Year it began (optional)" : "Year (optional)"; };
  kind.onchange = yearLabel; yearLabel();
  $("sd-add").onclick = () => {
    const s = cleanSpecial({ name: $("sd-name").value, kind: kind.value, month: month.value, day: $("sd-day").value, year: $("sd-year").value, palette: pal.value });
    if (!s) { $("special-msg").textContent = $("sd-name").value.trim() ? "That day does not exist in " + MONTHS[month.value - 1] + "." : "Write a name first."; return; }
    const list = specialList();
    if (list.length >= 20) { $("special-msg").textContent = "You can keep up to 20 special dates."; return; }
    setSettings({ specialDates: list.concat(s) });
    $("sd-name").value = ""; $("sd-day").value = ""; $("sd-year").value = "";
    afterSpecialChange("Added. On " + MONTHS[s.month - 1] + " " + s.day + " the app dresses up for " + s.name + "; two days before, Today shows a countdown.");
  };
  renderSpecial();
}
