// Gentle JRPG-town synthesizer: renders sample-exact seamless loops to 16-bit WAV.
// Seamless by construction: the arrangement is rendered twice back-to-back
// (notes at t and t+L) through all stateful effects, and only [L,2L) is kept,
// so reverb/release tails from the end of the loop are already inside its head.
import fs from 'node:fs';

export const SR = 32000;
const TABLE = 8192;
const SIN = new Float32Array(TABLE + 1);
for (let i = 0; i <= TABLE; i++) SIN[i] = Math.sin((2 * Math.PI * i) / TABLE);
const sinc = (ph) => SIN[((ph - Math.floor(ph)) * TABLE) | 0];

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name) {
  const m = /^([A-G])([b#]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('bad note ' + name);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const pc = (s) => (NOTE[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12) % 12;

const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], dim: [0, 3, 6], m9: [0, 3, 7, 10, 14],
};
export function chord(name) {
  const m = /^([A-G][b#]?)(maj7|m7|m9|m|7|sus4|sus2|add9|dim)?(?:\/([A-G][b#]?))?$/.exec(name);
  if (!m) throw new Error('bad chord ' + name);
  const root = pc(m[1]);
  return { root, ints: QUAL[m[2] || ''], bass: m[3] ? pc(m[3]) : root };
}
/** Chord tones as MIDI notes within [lo, hi]. */
export function tonesIn(c, lo, hi) {
  const pcs = new Set(c.ints.map((i) => (c.root + i) % 12));
  const out = [];
  for (let n = lo; n <= hi; n++) if (pcs.has(n % 12)) out.push(n);
  return out;
}
/** Close voicing: each chord tone once, starting at or above lo. */
export function voicing(c, lo) {
  return c.ints.slice(0, 4).map((i) => { let n = c.root + i; while (n < lo) n += 12; while (n >= lo + 12) n -= 12; return n; }).sort((a, b) => a - b);
}
export function bassNote(c, lo = 36) { let n = c.bass; while (n < lo) n += 12; return n; }

// ---------- instruments (all soft: no saws, no noise, partials tamed above 4 kHz)
const P = (r, a, tau = Infinity) => ({ r, a, tau });
export const INST = {
  harp: { partials: [P(1, 1, 1.6), P(2, .45, .9), P(3, .22, .5), P(4, .1, .3), P(5, .05, .2)], atk: .004, ring: 2.2, gain: .30, send: .32 },
  pizz: { partials: [P(1, 1, .45), P(2, .3, .25), P(3, .1, .15)], atk: .006, ring: .8, gain: .42, send: .12 },
  ubass: { partials: [P(1, 1, 1.4), P(2, .28, .6), P(3, .08, .3)], atk: .008, damp: .09, gain: .46, send: .08 },
  flute: { partials: [P(1, 1), P(2, .14), P(3, .05)], atk: .07, rel: .14, vib: [5.2, .0035, .28], gain: .30, send: .30 },
  ocarina: { partials: [P(1, 1), P(2, .06), P(3, .09)], atk: .05, rel: .12, vib: [5.0, .003, .3], gain: .30, send: .28 },
  clarinet: { partials: [P(1, 1), P(2, .05), P(3, .34), P(5, .12), P(7, .04)], atk: .035, rel: .09, vib: [5.0, .002, .35], gain: .26, send: .22 },
  accordion: { partials: [P(1, 1), P(2, .45), P(3, .3), P(4, .16), P(5, .08)], detune: [-4, 4], atk: .03, rel: .08, gain: .085, send: .2 },
  strings: { partials: [P(1, 1), P(2, .42), P(3, .22), P(4, .12), P(5, .06)], detune: [-7, 0, 7], atk: .55, rel: .9, vib: [4.6, .002, .4], gain: .06, send: .45 },
  celesta: { partials: [P(1, 1, 1.8), P(2, .32, .7), P(3, .1, .3), P(4, .05, .18)], atk: .003, ring: 2.6, gain: .2, send: .4 },
  vibes: { partials: [P(1, 1, 2.2), P(4, .12, .25)], atk: .004, ring: 2.8, trem: [4.8, .22], gain: .24, send: .32 },
  ep: { fm: true, atk: .004, damp: .25, trem: [4.2, .12], gain: .14, send: .25 },
  kick: { kick: true, gain: .5, send: .05 },
  block: { block: true, gain: .06, send: .12 },
};

function seededRand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function renderNote(ev, dryL, dryR, send, offset) {
  const ins = INST[ev.inst];
  const f0 = mtof(ev.midi);
  const start = offset + Math.round(ev.t * SR);
  const vel = ev.vel ?? 0.8;
  const pan = ev.pan ?? 0;
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  const g = ins.gain * vel;
  const s = ins.send * (ev.send ?? 1);
  const write = (i, v) => { const k = start + i; if (k < 0 || k >= dryL.length) return; dryL[k] += v * gl; dryR[k] += v * gr; send[k] += v * s; };

  if (ins.kick) {
    const n = Math.round(.35 * SR); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR; const f = 45 + 70 * Math.exp(-t / .03); ph += f / SR; write(i, g * vel * sinc(ph) * Math.exp(-t / .12) * Math.min(1, t / .002)); }
    return;
  }
  if (ins.block) {
    const n = Math.round(.12 * SR);
    for (let i = 0; i < n; i++) { const t = i / SR; write(i, g * (sinc(f0 * t) + .4 * sinc(f0 * 1.48 * t)) * Math.exp(-t / .028) * Math.min(1, t / .001)); }
    return;
  }
  const dur = ev.dur;
  if (ins.fm) {
    const n = Math.round((dur + 1.2) * SR);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const idx = .25 + 1.1 * Math.exp(-t / .35);
      let a = Math.min(1, t / ins.atk) * Math.exp(-t / 1.6);
      if (t > dur) a *= Math.exp(-(t - dur) / ins.damp);
      a *= 1 - ins.trem[1] * (.5 + .5 * Math.sin(2 * Math.PI * ins.trem[0] * t));
      write(i, g * a * sinc(f0 * t + idx * sinc(f0 * t) / (2 * Math.PI)));
    }
    return;
  }
  const sustained = ins.rel != null;
  const len = sustained ? dur + ins.rel * 5 : ins.damp != null ? dur + ins.damp * 6 : Math.max(dur, ins.ring);
  const n = Math.round(len * SR);
  const dets = (ins.detune || [0]).map((c) => 2 ** (c / 1200));
  const parts = [];
  for (const p of ins.partials) for (const d of dets) {
    const f = f0 * p.r * d;
    if (f > SR * .42) continue;
    const tame = f < 4000 ? 1 : (4000 / f) ** 2;
    parts.push({ inc: f / SR, a: p.a * tame / dets.length, dec: p.tau === Infinity ? 1 : Math.exp(-1 / (p.tau * SR)), ph: ins.detune ? (Math.sin(ev.t * 7919 + ev.midi * 104.729 + parts.length * 13.1) + 1) / 2 : 0 });
  }
  let norm = 0; for (const p of ins.partials) norm += p.a; norm = 1 / norm;
  const [vr, vd, vdel] = ins.vib || [0, 0, 0];
  const relCoef = sustained ? Math.exp(-1 / (ins.rel * SR)) : ins.damp != null ? Math.exp(-1 / (ins.damp * SR)) : 1;
  let relEnv = 1;
  const endS = Math.round(dur * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = Math.min(1, t / ins.atk);
    if (sustained || ins.damp != null) { if (i > endS) relEnv *= relCoef; env *= relEnv; }
    if (ins.trem) env *= 1 - ins.trem[1] * (.5 + .5 * Math.sin(2 * Math.PI * ins.trem[0] * t));
    const fm = vd ? 1 + vd * Math.sin(2 * Math.PI * vr * t) * Math.min(1, Math.max(0, (t - vdel) / .4)) : 1;
    let v = 0;
    for (const p of parts) { p.ph += p.inc * fm; v += p.a * sinc(p.ph); p.a *= p.dec; }
    write(i, g * env * v * norm);
  }
}

function freeverb(input, room = .78, damp = .45) {
  const sc = SR / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  const fb = .28 + .7 * room;
  const mk = (spread) => ({
    c: combs.map((l) => ({ b: new Float32Array(Math.round((l + spread) * sc)), i: 0, f: 0 })),
    a: aps.map((l) => ({ b: new Float32Array(Math.round((l + spread) * sc)), i: 0 })),
  });
  const chans = [mk(0), mk(23)];
  const out = [new Float32Array(input.length), new Float32Array(input.length)];
  for (let ch = 0; ch < 2; ch++) {
    const { c, a } = chans[ch]; const o = out[ch];
    for (let n = 0; n < input.length; n++) {
      const x = input[n] * .015; let y = 0;
      for (const k of c) { const v = k.b[k.i]; k.f = v * (1 - damp) + k.f * damp; k.b[k.i] = x + k.f * fb; if (++k.i >= k.b.length) k.i = 0; y += v; }
      for (const k of a) { const v = k.b[k.i]; const z = -y + v; k.b[k.i] = y + v * .5; if (++k.i >= k.b.length) k.i = 0; y = z; }
      o[n] = y * 3;
    }
  }
  return out;
}

export function renderLoop(events, loopSec, { targetRms = -19, cutoff = 8000 } = {}) {
  const L = Math.round(loopSec * SR);
  const N = 2 * L;
  const dL = new Float32Array(N), dR = new Float32Array(N), snd = new Float32Array(N);
  for (const k of [0, 1]) for (const ev of events) renderNote(ev, dL, dR, snd, k * L);
  // Anything ringing past 2L would belong to the (unrendered) 3rd copy's head; fold it is unnecessary
  // because copy 0's tail already fills [L, ...). Notes from copy 1 that run past N are truncated,
  // exactly matching copy 0's tail that sits at [L, L+tail).
  const [wL, wR] = freeverb(snd);
  const a = Math.exp(-2 * Math.PI * cutoff / SR);
  let lpL = 0, lpR = 0, dcL = 0, dcR = 0, pxL = 0, pxR = 0;
  const outL = new Float32Array(L), outR = new Float32Array(L);
  for (let n = 0; n < N; n++) {
    let l = dL[n] + wL[n], r = dR[n] + wR[n];
    lpL = l + (lpL - l) * a; lpR = r + (lpR - r) * a; // one-pole lowpass: soft top end
    const hl = lpL - pxL + .9995 * dcL, hr = lpR - pxR + .9995 * dcR; // DC block
    pxL = lpL; pxR = lpR; dcL = hl; dcR = hr;
    if (n >= L) { outL[n - L] = hl; outR[n - L] = hr; }
  }
  // loudness: RMS target, then gentle soft-knee limiting to -1 dBFS
  let sum = 0; for (let i = 0; i < L; i++) sum += outL[i] ** 2 + outR[i] ** 2;
  const rms = Math.sqrt(sum / (2 * L));
  const gain = 10 ** (targetRms / 20) / rms;
  const ceil = 10 ** (-1 / 20);
  const lim = (x) => { const y = x * gain; const ay = Math.abs(y); const knee = ceil * .7; if (ay <= knee) return y; return Math.sign(y) * (knee + (ceil - knee) * Math.tanh((ay - knee) / (ceil - knee))); };
  for (let i = 0; i < L; i++) { outL[i] = lim(outL[i]); outR[i] = lim(outR[i]); }
  return { L: outL, R: outR };
}

export function writeWav(path, { L, R }) {
  const n = L.length; const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(path, buf);
}

/** Seam check: jump across the loop point vs. typical sample-to-sample step. */
export function seamReport({ L, R }) {
  const n = L.length; let avg = 0;
  for (let i = 1; i < n; i++) avg += Math.abs(L[i] - L[i - 1]) + Math.abs(R[i] - R[i - 1]);
  avg /= 2 * (n - 1);
  const seam = (Math.abs(L[0] - L[n - 1]) + Math.abs(R[0] - R[n - 1])) / 2;
  return { seamStep: +seam.toFixed(5), typicalStep: +avg.toFixed(5), ratio: +(seam / avg).toFixed(2) };
}

// ---------- song helpers
/** Parse "A4:2 r:1 C5:0.5" into [{midi|null, beat, dur}] relative to bar start. */
export function phrase(str, beatsPerBar, label) {
  let b = 0; const out = [];
  for (const tok of str.trim().split(/\s+/)) {
    const [n, d] = tok.split(':'); const dur = Number(d);
    if (n !== 'r') out.push({ midi: midi(n), beat: b, dur });
    b += dur;
  }
  if (Math.abs(b - beatsPerBar) > 1e-9) throw new Error(`${label}: bar has ${b} beats, expected ${beatsPerBar}: "${str}"`);
  return out;
}

export function makeSong({ bpm, beatsPerBar, bars, seed = 1 }) {
  const spb = 60 / bpm; const events = []; const rnd = seededRand(seed);
  const human = (t) => t + (rnd() - .5) * .012;
  const at = (barIdx, beat) => (barIdx * beatsPerBar + beat) * spb;
  const add = (inst, m, t, durBeats, opts = {}) => events.push({ inst, midi: m, t: Math.max(0, human(t)), dur: durBeats * spb, vel: (opts.vel ?? .8) * (.94 + rnd() * .1), pan: opts.pan ?? 0, send: opts.send });
  return { spb, events, at, add, bars, beatsPerBar, loopSec: bars.length * beatsPerBar * spb, rnd };
}
