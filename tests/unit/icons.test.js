import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ICONS } from "../../src/ui-icons.js";

// Button icons are drawn from ICONS (src/ui-icons.js); an unknown name draws an empty box beside the label.
// Section icons (data-icon, src/icons.css) are another set, so a name in one is not always in the other.
const SRC = join(__dirname, "../../src");
const files = [];
const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : /\.js$/.test(e.name) && files.push(join(d, e.name))));
walk(SRC);

describe("button icons", () => {
  it("every icon a button asks for by name exists", () => {
    const missing = [];
    for (const f of files) {
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        for (const re of [/setButton\([^,]+,\s*"([a-z0-9-]+)"/g, /\bicon\("([a-z0-9-]+)"\)/g]) {
          for (const m of line.matchAll(re)) if (!(m[1] in ICONS)) missing.push(f.slice(SRC.length + 1) + ":" + (i + 1) + " " + m[1]);
        }
      });
    }
    expect(missing).toEqual([]);
  });

  it("every next step on Today has a button icon", () => {
    const src = readFileSync(join(SRC, "app/rewards-ui.js"), "utf8");
    const names = [...src.matchAll(/return \{ icon: "([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(5);
    expect(names.filter((n) => !(n in ICONS))).toEqual([]);
  });
});
