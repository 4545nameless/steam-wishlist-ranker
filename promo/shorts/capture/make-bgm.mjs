// BGM をプログラムで一から作る（素材をダウンロードしないので、ライセンスの心配がない）
// 120 BPM（1拍 0.5 秒 = 30fps で 15 コマ）。ゲームっぽい矩形波のアルペジオ＋ベース＋ドラム。48 秒
// 効果音は夢絵日記の PV と同じもの（daydreamdiary/promo/pv/capture/make-audio.mjs で作ったもの）を使う
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/audio/bgm.wav');
const SR = 44100, BPM = 120, BEAT = 60 / BPM, BARS = 24;
const N = Math.floor(BARS * 4 * BEAT * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 3;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };

const add = (i, v, pan = 0) => { if (i < 0 || i >= N) return; L[i] += v * (1 - pan) ; R[i] += v * (1 + pan); };
const square = (ph, duty = 0.5) => ((ph % 1) < duty ? 1 : -1);
function note(t, m, len, vol, { duty = 0.5, pan = 0, wave = 'sq', rel = 0.03 } = {}) {
  const s = Math.floor(t * SR), n = Math.floor((len + rel) * SR), f = midi(m);
  for (let i = 0; i < n; i++) {
    const tt = i / SR;
    const env = Math.min(1, tt / 0.004) * (tt > len ? Math.max(0, 1 - (tt - len) / rel) : 1) * Math.exp(-tt * 2.2);
    const ph = f * tt;
    const v = wave === 'tri' ? (2 * Math.abs(2 * (ph % 1) - 1) - 1) : square(ph, duty);
    add(s + i, v * env * vol, pan);
  }
}
function kick(t, vol) {
  const s = Math.floor(t * SR), n = Math.floor(0.28 * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) { const tt = i / SR; const f = 50 + 110 * Math.exp(-tt * 30); ph += f / SR; add(s + i, Math.sin(2 * Math.PI * ph) * Math.exp(-tt * 9) * vol); }
}
function noise(t, len, vol, decay, pan = 0) {
  const s = Math.floor(t * SR), n = Math.floor(len * SR);
  let prev = 0;
  for (let i = 0; i < n; i++) { const x = rnd(); const hp = x - prev; prev = x; add(s + i, hp * Math.exp(-(i / SR) * decay) * vol, pan); }
}

// Am - F - C - G（2小節ずつ）
const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
for (let bar = 0; bar < BARS; bar++) {
  const t0 = bar * 4 * BEAT;
  const ch = prog[Math.floor(bar / 2) % 4];
  const intro = bar < 1;
  for (let b = 0; b < 4; b++) {
    const t = t0 + b * BEAT;
    if (!intro) kick(t, 0.85);
    if (!intro && (b === 1 || b === 3)) noise(t, 0.18, 0.5, 18);
    noise(t + BEAT / 2, 0.05, 0.18, 70, 0.3);
    // ベース（8分で根音とオクターブ）
    note(t, ch[0] - 24, BEAT / 2 - 0.02, 0.22, { wave: 'tri' });
    note(t + BEAT / 2, ch[0] - 12, BEAT / 2 - 0.02, 0.18, { wave: 'tri' });
  }
  // アルペジオ（16分）
  for (let k = 0; k < 16; k++) {
    const m = ch[k % 3] + 12 + (k % 6 >= 3 ? 12 : 0);
    note(t0 + k * BEAT / 4, m, BEAT / 4 - 0.02, 0.07, { duty: 0.25, pan: -0.3 });
  }
  // メロディ（4小節ごとに同じ形。サビっぽく 8 小節目以降だけ）
  if (bar >= 4) {
    const mel = [0, 2, 4, 7, 4, 2, 0, -1];
    for (let k = 0; k < 8; k++) note(t0 + k * BEAT / 2, ch[2] + 12 + mel[(k + bar) % 8], BEAT / 2 - 0.05, 0.06, { duty: 0.5, pan: 0.3 });
  }
}

// 音量をそろえて書き出す
let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.9 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i] * g * 32000), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * g * 32000), 46 + i * 4); }
fs.writeFileSync(OUT, buf);
console.log('bgm.wav', (N / SR).toFixed(1), 's');
