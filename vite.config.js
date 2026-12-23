import { defineConfig } from "vite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The keys of the stories bundled with the app (src/lessons/bundled/<date>.json): "<date>" or "<date>@<rev>".
// main.js only needs these at start; the stories themselves load on demand, so they stay out of the first download.
function bundledKeys() {
  const id = "virtual:bundled-keys", rid = "\0" + id, dir = fileURLToPath(new URL("./src/lessons/bundled/", import.meta.url));
  return {
    name: "bundled-keys",
    resolveId: (s) => (s === id ? rid : null),
    load(i) {
      if (i !== rid) return null;
      const keys = {};
      for (const f of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
        this.addWatchFile(dir + f);
        const L = JSON.parse(readFileSync(dir + f, "utf8"));
        keys["./lessons/bundled/" + f] = L.date + (L.rev ? "@" + L.rev : "");
      }
      return "export default " + JSON.stringify(keys) + ";";
    },
  };
}

// Relative base so the same build works on a web host, inside the iOS/Mac app
// (capacitor://localhost) and inside the Android app (https://localhost).
export default defineConfig({
  base: "./",
  plugins: [bundledKeys()],
  build: { outDir: "dist", target: "es2020", sourcemap: false },
  worker: { format: "es" }, // the natural voice runs in a module worker (src/platform/neural-worker.js)
  server: { host: true, port: 5173 },
});
