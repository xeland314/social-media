// Sintetiza `piano-retro-loop.wav`: la misma pista de piano retro, pero en bucle sin costuras.
// 96 BPM, 4/4, La menor (Am – F – C – G), 8 compases = 20 s exactos, sin acorde final ni fades.
// Las colas de las notas que pasan del final se pliegan sobre el principio (aritmética circular).
// Salida: shared/audio/piano-retro-loop.wav (mono, 44,1 kHz, 16 bit). Uso: npm run audio:loop
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.mjs";

const SR = 44100;
const OUT = path.join(ROOT, "shared/audio");
fs.mkdirSync(OUT, { recursive: true });

const BPM = 96, BARS = 8;
const BAR = (60 / BPM) * 4;                 // 2,5 s
const LOOP = Math.round(BAR * BARS * SR);   // 882000 muestras = 20 s
const TAIL = Math.ceil(3 * SR);             // margen para las colas (> 2,2 s)

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

/** Reducción de bits y de tasa de muestreo: la textura "8-bit". */
function crush(b, bits = 8, hold = 1) {
  const q = 2 ** (bits - 1);
  let last = 0;
  for (let i = 0; i < b.length; i++) {
    if (i % hold === 0) last = Math.round(b[i] * q) / q;
    b[i] = last;
  }
  return b;
}

function save(name, b, peak = 0.5) {
  let m = 0;
  for (const v of b) m = Math.max(m, Math.abs(v));
  const g = m > 0 ? peak / m : 1;
  const pcm = Buffer.alloc(b.length * 2);
  for (let i = 0; i < b.length; i++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(b[i] * g * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(path.join(OUT, name), Buffer.concat([h, pcm]));
  console.log(`  ${name}  ${(b.length / SR).toFixed(2)} s  (${BARS} compases)`);
}

// Misma función piano() que piano-retro.wav.
function piano(out, t0, note, { vol = 0.5, len = 1.4 } = {}) {
  const f = midi(note), n = Math.floor(len * SR), s = Math.floor(t0 * SR);
  const H = [1, 0.6, 0.35, 0.2, 0.1];
  for (let i = 0; i < n && s + i < out.length; i++) {
    const t = i / SR;
    let v = 0;
    H.forEach((a, h) => { v += a * Math.sin(2 * Math.PI * f * (h + 1) * (1 + 0.0004 * h * h) * t) * Math.exp(-t * (2.2 + h * 1.1)); });
    out[s + i] += v * vol * Math.min(1, t / 0.004) * Math.min(1, (n - i) / (0.05 * SR));
  }
}

const long = new Float32Array(LOOP + TAIL);
const STEP = 60 / BPM / 2; // corcheas
const chords = [
  { bass: 45, tones: [57, 60, 64] }, // Am
  { bass: 41, tones: [53, 57, 60] }, // F
  { bass: 48, tones: [55, 60, 64] }, // C
  { bass: 43, tones: [55, 59, 62] }, // G
];
const pattern = [0, 1, 2, 1, 0, 1, 2, 1];
for (let bar = 0; bar < BARS; bar++) {
  const t = bar * BAR, c = chords[Math.floor(bar / 2) % 4];
  piano(long, t, c.bass, { vol: 0.55, len: 2.2 });
  for (let k = 0; k < 8; k++) {
    const note = c.tones[pattern[k]] + (k === 4 ? 12 : 0);
    piano(long, t + k * STEP, note, { vol: k === 4 ? 0.42 : 0.32, len: 1.1 });
  }
}
// Plegado circular: lo que sobra de LOOP se suma al principio.
const music = long.slice(0, LOOP);
for (let i = LOOP; i < long.length; i++) music[i - LOOP] += long[i];

console.log("Música (bucle):");
save("piano-retro-loop.wav", crush(music, 10, 2), 0.5);
