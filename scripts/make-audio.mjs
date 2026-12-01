// Records the voice clips for the stories bundled with the app (npm run audio).
//
// Each sentence, each word of the story, each vocabulary word with its example and each
// sound-of-the-day item is spoken by Kokoro, an open neural voice that runs on this Mac,
// and saved as public/audio/<key>.m4a. src/lessons/audio.json lists the keys, so the
// app plays the clip when it has one and the system voice otherwise.
//
// Safe to run again: clips that already exist are kept, and only new texts are recorded.
// The first run downloads the Kokoro model (about 90 MB) from Hugging Face.
// Needs macOS (afconvert compresses the audio to AAC).
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { audioKey, spokenTexts } from "../src/core/audiokey.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BUNDLED = join(ROOT, "src/lessons/bundled");
const OUT = join(ROOT, "public/audio");
const MANIFEST = join(ROOT, "src/lessons/audio.json");
const VOICE = "af_heart"; // American English, Kokoro's most natural voice

mkdirSync(OUT, { recursive: true });
const lessons = [JSON.parse(readFileSync(join(ROOT, "src/lessons/starter.json"), "utf8"))]
  .concat(readdirSync(BUNDLED).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(BUNDLED, f), "utf8"))));

const texts = new Map(); // key -> text
lessons.forEach((L) => spokenTexts(L).forEach((t) => { const k = audioKey(t); if (!texts.has(k)) texts.set(k, t); }));
const todo = [...texts].filter(([k]) => !existsSync(join(OUT, k + ".m4a")));
console.log(`${texts.size} clips for ${lessons.length} stories, ${todo.length} to record.`);

if (todo.length) {
  const { KokoroTTS } = await import("kokoro-js");
  const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
  const wav = join(tmpdir(), `daily-english-${process.pid}.wav`);
  let n = 0;
  for (const [k, text] of todo) {
    const audio = await tts.generate(text, { voice: VOICE });
    await audio.save(wav);
    const part = join(OUT, k + ".part.m4a");
    execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "40000", "-c", "1", wav, part]);
    renameSync(part, join(OUT, k + ".m4a")); // a crash never leaves a half-written clip behind
    if (++n % 25 === 0 || n === todo.length) console.log(`  ${n}/${todo.length}`);
  }
  try { unlinkSync(wav); } catch (e) { /* already gone */ }
}

writeFileSync(MANIFEST, JSON.stringify([...texts.keys()].sort()) + "\n");
console.log(`Wrote ${MANIFEST}`);
