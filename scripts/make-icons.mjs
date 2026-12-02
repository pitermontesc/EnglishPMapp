// Draws the source images that `npm run icons` hands to @capacitor/assets,
// which then produces every iOS, Android and PWA icon and splash size.
import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("assets", { recursive: true });
// ravn.com style: a near-black square with the mark in the site's gold gradient.
const INK = "#0e0e0e";
const GOLD = "url(#gold)";
const DEFS = `<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbdb87"/><stop offset="1" stop-color="#bdab7c"/></linearGradient></defs>`;

// A speech bubble with "Aa": reading aloud + vocabulary.
const mark = (scale = 1) => `
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <path d="M232 262 h560 a72 72 0 0 1 72 72 v300 a72 72 0 0 1 -72 72 h-300 l-150 118 v-118 h-110 a72 72 0 0 1 -72 -72 v-300 a72 72 0 0 1 72 -72 z" fill="${GOLD}"/>
    <text x="512" y="602" text-anchor="middle" font-family="Inter, 'Helvetica Neue', Arial, sans-serif" font-weight="800" font-size="270" letter-spacing="-8" fill="#161616">Aa</text>
  </g>`;

const svg = (body, bg, size = 1024) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${DEFS}${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ""}${body}</svg>`);

await sharp(svg(mark(1), INK)).png().toFile("assets/icon-only.png");
await sharp(svg(mark(0.72), null)).png().toFile("assets/icon-foreground.png"); // Android adaptive: keep inside safe zone
await sharp(svg("", INK)).png().toFile("assets/icon-background.png");

const splash = (bg) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732">${DEFS}<rect width="2732" height="2732" fill="${bg}"/>
   <g transform="translate(1110 1110) scale(0.5)"><rect width="1024" height="1024" rx="220" fill="${INK}"/>${mark(1)}</g></svg>`);
await sharp(splash(INK)).png().toFile("assets/splash.png");
await sharp(splash(INK)).png().toFile("assets/splash-dark.png");
console.log("Source images written to assets/");

// Web/PWA icons (PNG: iOS Safari needs PNG for the home-screen icon).
mkdirSync("public/icons", { recursive: true });
for (const size of [192, 512]) await sharp("assets/icon-only.png").resize(size).png().toFile(`public/icons/icon-${size}.png`);
await sharp("assets/icon-only.png").resize(180).png().toFile("public/icons/apple-touch-icon.png");
await sharp("assets/icon-only.png").resize(32).png().toFile("public/icons/favicon-32.png");
console.log("Web icons written to public/icons/");
