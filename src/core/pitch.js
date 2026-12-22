// Intonation: the melody of a voice (its pitch over time) and how closely the learner's follows the model's.
// pitchTrack() finds the pitch every 10 ms with the YIN method; profile() turns it into a curve in semitones around
// the speaker's own middle, stretched over the time they were speaking, so a man's and a woman's voice, or a slow
// and a fast reading, can be compared. compareMelody() scores the match and picks the one tip that helps most.
// Pure functions: app/voice-ui.js decodes the audio and draws the curves.

export const RATE = 16000;        // samples are brought down to this rate first
const FRAME = 640, HOP = 160;     // 40 ms windows every 10 ms
const MIN_HZ = 70, MAX_HZ = 450;  // a speaking voice, low man to high woman
const THRESHOLD = 0.15;           // YIN: how aperiodic a frame may be and still count as voiced

// Averages blocks of samples down to about RATE. Returns { data, rate }.
export function downsample(samples, rate) {
  const k = Math.max(1, Math.floor(rate / RATE));
  if (k === 1) return { data: Float32Array.from(samples), rate };
  const out = new Float32Array(Math.floor(samples.length / k));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += samples[i * k + j]; out[i] = s / k; }
  return { data: out, rate: rate / k };
}

// The pitch of each 10 ms frame in Hz, 0 where the frame is silent or not voiced. Returns { hop (seconds), hz }.
export function pitchTrack(samples, sampleRate) {
  const { data, rate } = downsample(samples, sampleRate);
  const frame = Math.round(FRAME * rate / RATE), hop = Math.round(HOP * rate / RATE);
  const minTau = Math.floor(rate / MAX_HZ), maxTau = Math.min(Math.ceil(rate / MIN_HZ), frame - 1);
  const n = Math.max(0, Math.floor((data.length - frame - maxTau) / hop));
  const rms = new Float32Array(n);
  for (let f = 0; f < n; f++) { let s = 0; for (let i = 0; i < frame; i++) { const v = data[f * hop + i]; s += v * v; } rms[f] = Math.sqrt(s / frame); }
  const loud = Array.from(rms).sort((a, b) => a - b)[Math.floor(n * 0.95)] || 0, gate = loud * 0.12;
  const hz = new Float32Array(n), d = new Float32Array(maxTau + 1);
  for (let f = 0; f < n; f++) {
    if (!(rms[f] > gate) || rms[f] < 1e-4) continue;
    const at = f * hop;
    // difference function and its cumulative mean normalized form
    for (let tau = 1; tau <= maxTau; tau++) { let s = 0; for (let i = 0; i < frame; i++) { const x = data[at + i] - data[at + i + tau]; s += x * x; } d[tau] = s; }
    let run = 0, tau = 0;
    d[0] = 1;
    for (let t = 1; t <= maxTau; t++) { run += d[t]; d[t] = run ? d[t] * t / run : 1; }
    for (let t = minTau; t <= maxTau; t++) { if (d[t] < THRESHOLD) { while (t + 1 <= maxTau && d[t + 1] < d[t]) t++; tau = t; break; } }
    if (!tau) continue;
    // parabolic interpolation for a finer period
    const a = d[tau - 1], b = d[tau], c = tau + 1 <= maxTau ? d[tau + 1] : b, den = a + c - 2 * b;
    const exact = den ? tau + (a - c) / (2 * den) : tau;
    hz[f] = rate / exact;
  }
  return { hop: hop / rate, hz: Array.from(hz) };
}

const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// The melody as `points` values in semitones from the speaker's median pitch (null where no voice), over the
// time from the first to the last voiced frame. Lone frames and octave jumps are smoothed away.
export function profile(track, points = 60) {
  const hz = track.hz, voiced = hz.filter((h) => h > 0);
  if (voiced.length < 8) return null;
  const mid = median(voiced);
  let st = hz.map((h) => (h > 0 ? 12 * Math.log2(h / mid) : null));
  // a 5-frame median removes single wrong frames (often an octave off)
  st = st.map((v, i) => { if (v == null) return null; const w = st.slice(Math.max(0, i - 2), i + 3).filter((x) => x != null); return w.length >= 3 ? median(w) : null; });
  st = st.map((v) => (v != null && Math.abs(v) > 12 ? null : v));
  const first = st.findIndex((v) => v != null), last = st.length - 1 - st.slice().reverse().findIndex((v) => v != null);
  if (first < 0 || last - first < 8) return null;
  const span = st.slice(first, last + 1), out = [];
  for (let p = 0; p < points; p++) {
    const a = Math.floor(p * span.length / points), b = Math.max(a + 1, Math.floor((p + 1) * span.length / points));
    const w = span.slice(a, b).filter((x) => x != null);
    out.push(w.length ? w.reduce((s, x) => s + x, 0) / w.length : null);
  }
  return out;
}

// Bridges gaps of up to `max` points (a consonant between two voiced sounds), so a curve reads as one line;
// longer gaps (pauses) stay open.
export function bridge(p, max = 3) {
  const out = p.slice();
  for (let i = 0; i < out.length; i++) {
    if (out[i] != null) continue;
    let j = i; while (j < out.length && out[j] == null) j++;
    if (i > 0 && j < out.length && j - i <= max) for (let k = i; k < j; k++) out[k] = out[i - 1] + (out[j] - out[i - 1]) * (k - i + 1) / (j - i + 1);
    i = j;
  }
  return out;
}
// Fills the gaps of a profile by straight lines between the known points (ends take the nearest value).
export function fill(p) {
  const out = p.slice(), known = out.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
  if (!known.length) return out.map(() => 0);
  for (let i = 0; i < out.length; i++) {
    if (out[i] != null) continue;
    const before = known.filter((k) => k < i).pop(), after = known.find((k) => k > i);
    out[i] = before == null ? out[after] : after == null ? out[before] : out[before] + (out[after] - out[before]) * (i - before) / (after - before);
  }
  return out;
}

function pearson(a, b) {
  const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? num / Math.sqrt(da * db) : 0;
}
const spread = (p) => { const s = p.slice().sort((x, y) => x - y); return s[Math.floor(s.length * 0.9)] - s[Math.floor(s.length * 0.1)]; };
// How the voice ends: the last eighth against the stretch just before it, in semitones (+ rises, − falls).
const ending = (p) => { const n = p.length, tail = p.slice(Math.floor(n * 7 / 8)), before = p.slice(Math.floor(n * 5 / 8), Math.floor(n * 7 / 8)); const m = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length; return m(tail) - m(before); };

// model, you: profiles. Returns { score 0–100, range: { model, you } in semitones, end: { model, you }, tip }.
export function compareMelody(model, you) {
  if (!model || !you) return null;
  const a = fill(model), b = fill(you);
  const r = pearson(a, b), score = Math.max(0, Math.round(r * 100));
  const range = { model: +spread(a).toFixed(1), you: +spread(b).toFixed(1) }, end = { model: +ending(a).toFixed(1), you: +ending(b).toFixed(1) };
  let tip;
  if (end.model <= -1 && end.you >= 1) tip = "The model's voice falls at the end; yours goes up, which sounds like a question. Let it fall to sound sure.";
  else if (end.model >= 1 && end.you <= -0.5) tip = "The model's voice goes up at the end, as in a question. Let yours rise too.";
  else if (range.you < range.model * 0.6) tip = "Your voice stays flatter than the model's. Let it go higher on the important words and lower at the end.";
  else if (score >= 70) tip = "Your melody follows the model's: it rises and falls in the same places.";
  else if (range.you > range.model * 1.6) tip = "Your voice jumps more than the model's. Keep it smoother and stress only the key words.";
  else tip = "Your melody moves differently from the model's. Listen again and copy where the voice goes up and where it comes down.";
  return { score, range, end, tip };
}
