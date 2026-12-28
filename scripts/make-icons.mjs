// Draws the source images that `npm run icons` hands to @capacitor/assets,
// which then produces every iOS, Android and PWA icon and splash size.
import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("assets", { recursive: true });
const INK = "#0e0e0e";
// The background: the gold of ravn.com, light at the top left and deeper at the bottom right.
const GOLD = `<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c2"/><stop offset=".55" stop-color="#f6cf6b"/><stop offset="1" stop-color="#c98a2b"/></linearGradient>`;

// The mark: Ravncito walking and talking, a cartoon raven with an open beak, among sparkles. Drawn on a
// 1024 square; original drawing.
const LINE = "#1b1a22", BODY = "#3b3946", DEEP = "#2c2a35", CREAM = "#efe9dc", BEAK = "#dcd6ca", BEAK2 = "#b7b0a3";
const L = `stroke="${LINE}" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"`;
const spark = (x, y, r, fill) => `<path d="M${x} ${y - r} C${x + r * 0.12} ${y - r * 0.12} ${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y} C${x + r * 0.12} ${y + r * 0.12} ${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r} C${x - r * 0.12} ${y + r * 0.12} ${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y} C${x - r * 0.12} ${y - r * 0.12} ${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r} Z" fill="${fill}" ${L.replace('14', '9')}/>`;

const raven = (sparkFill = CREAM) => `
<defs>
  <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4" cy="4" r="2.6" fill="#ffffff" opacity=".10"/></pattern>
  <clipPath id="bodyclip"><path id="sil" d="M300 300 C318 205 420 165 500 178 C600 195 652 282 640 382 C700 402 780 452 820 522 L960 548 L922 596 L972 640 L896 650 L926 702 L818 684 C790 762 700 804 600 804 C470 804 360 742 332 642 C312 572 322 522 292 482 C272 452 280 422 300 410 Z"/></clipPath>
</defs>
${spark(196, 214, 40, sparkFill)}${spark(880, 300, 62, sparkFill)}${spark(806, 160, 30, sparkFill)}${spark(170, 560, 46, sparkFill)}
<!-- back leg and foot -->
<path d="M640 790 L700 900" stroke="${LINE}" stroke-width="30" stroke-linecap="round"/>
<path d="M736 896 C706 886 662 890 636 908 C624 918 632 932 646 928 L668 922 C662 936 672 946 686 940 L710 930 C712 942 726 946 736 936 L754 918 C764 906 754 896 736 896 Z" fill="${BEAK}" ${L}/>
<!-- tail and body -->
<use href="#sil" fill="${BODY}" ${L}/>
<g clip-path="url(#bodyclip)">
  <path d="M300 520 C360 600 420 700 600 760 C700 790 790 740 830 690 L830 900 L280 900 Z" fill="${DEEP}"/>
  <rect width="1024" height="1024" fill="url(#dots)"/>
</g>

<!-- head tuft -->
<path d="M486 190 C492 150 520 126 556 126 C540 142 536 156 542 168 C560 138 594 130 626 140 C604 152 594 168 598 182 C618 172 642 178 656 194 C634 200 624 214 628 232 C592 204 542 188 486 190 Z" fill="${BODY}" ${L}/>
<!-- wing -->
<path d="M520 520 C600 468 722 498 764 580 C794 642 764 722 694 742 L652 720 L622 748 L590 716 L552 732 C516 680 490 592 520 520 Z" fill="${DEEP}" ${L}/>
<path d="M548 536 C612 500 698 512 742 574" fill="none" stroke="${CREAM}" stroke-width="16" stroke-linecap="round"/>
<path d="M600 600 C640 610 680 640 700 690 M560 620 C590 640 610 670 620 710" fill="none" stroke="#5a5766" stroke-width="10" stroke-linecap="round"/>
<!-- front little wing, swinging -->
<path d="M372 590 C306 584 252 616 238 662 L272 656 L256 694 L298 678 L304 710 C346 684 386 652 394 616 Z" fill="${DEEP}" ${L}/>
<!-- front leg and foot -->
<path d="M520 790 L456 896" stroke="${LINE}" stroke-width="30" stroke-linecap="round"/>
<path d="M482 896 C452 886 408 890 382 908 C370 918 378 932 392 928 L414 922 C408 936 418 946 432 940 L456 930 C458 942 472 946 482 936 L500 918 C510 906 500 896 482 896 Z" fill="${BEAK}" ${L}/>
<!-- open mouth -->
<path d="M318 368 C252 350 190 344 138 342 C184 376 252 398 318 400 Z" fill="#2a1820" ${L}/>
<path d="M250 384 C226 372 200 370 184 376 C206 392 236 398 258 396 Z" fill="#d77a8a"/>
<!-- upper beak -->
<path d="M312 296 C250 276 168 288 116 334 C126 346 140 346 154 342 C204 338 262 346 320 372 Z" fill="${BEAK}" ${L}/>
<path d="M300 318 C250 306 196 312 160 330" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" opacity=".7"/>
<!-- lower beak -->
<path d="M320 402 C262 404 206 400 170 386 C204 432 266 450 324 436 Z" fill="${BEAK2}" ${L}/>
<!-- eye -->
<ellipse cx="424" cy="322" rx="60" ry="68" fill="#ffffff" ${L}/>
<ellipse cx="404" cy="330" rx="34" ry="43" fill="${LINE}"/>
<circle cx="391" cy="312" r="12" fill="#ffffff"/><circle cx="414" cy="350" r="5" fill="#ffffff"/>
<!-- blush -->
<ellipse cx="452" cy="424" rx="8" ry="14" fill="${CREAM}"/><ellipse cx="478" cy="420" rx="8" ry="14" fill="${CREAM}"/>
`;


const mark = (scale = 1) => `<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${raven("#ffffff")}</g>`;

const svg = (body, bg, size = 1024) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>${GOLD}</defs>${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ""}${body}</svg>`);

await sharp(svg(mark(1), "url(#gold)")).png().toFile("assets/icon-only.png");
await sharp(svg(mark(0.7), null)).png().toFile("assets/icon-foreground.png"); // Android adaptive: keep inside safe zone
await sharp(svg("", "url(#gold)")).png().toFile("assets/icon-background.png");

const splash = (bg) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732"><defs>${GOLD}</defs><rect width="2732" height="2732" fill="${bg}"/>
   <g transform="translate(1110 1110) scale(0.5)"><rect width="1024" height="1024" rx="220" fill="url(#gold)"/>${mark(1)}</g></svg>`);
await sharp(splash(INK)).png().toFile("assets/splash.png");
await sharp(splash(INK)).png().toFile("assets/splash-dark.png");
console.log("Source images written to assets/");

// Web/PWA icons (PNG: iOS Safari needs PNG for the home-screen icon).
mkdirSync("public/icons", { recursive: true });
for (const size of [192, 512]) await sharp("assets/icon-only.png").resize(size).png().toFile(`public/icons/icon-${size}.png`);
await sharp("assets/icon-only.png").resize(180).png().toFile("public/icons/apple-touch-icon.png");
await sharp("assets/icon-only.png").resize(32).png().toFile("public/icons/favicon-32.png");
console.log("Web icons written to public/icons/");
