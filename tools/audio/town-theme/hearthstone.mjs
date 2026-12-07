// "Hearthstone Square": original village waltz used as the Asterfall / town theme.
// 64 bars of 3/4 at 112 bpm (102.86 s), rendered as a sample-exact seamless loop.
//   node tools/audio/town-theme/hearthstone.mjs [--wav out.wav] [--mp3 apps/mobile/assets/audio/music/asterfall.mp3]
// MP3 output needs LAMEJS_DIR (see encode-mp3.mjs).
import fs from 'node:fs';
import { makeSong, phrase, chord, voicing, bassNote, tonesIn, midi, renderLoop, writeWav, seamReport, SR } from './synth.mjs';
import { encodeMp3 } from './encode-mp3.mjs';

const A = [
  ['F', 'A4:2 C5:1'], ['C', 'G4:2 E4:1'], ['Dm', 'F4:1 A4:1 D5:1'], ['Bb', 'D5:2 C5:1'],
  ['F', 'A4:1.5 Bb4:0.5 C5:1'], ['Gm', 'Bb4:1 A4:1 G4:1'], ['C7', 'E4:1 G4:1 Bb4:1'], ['C7', 'G4:3'],
  ['F', 'A4:2 C5:1'], ['C', 'E5:2 D5:1'], ['Dm', 'D5:1 C5:1 A4:1'], ['Am', 'C5:2 E5:1'],
  ['Bb', 'D5:1.5 C5:0.5 Bb4:1'], ['C', 'A4:1 G4:1 E4:1'], ['F', 'F4:3'], ['F', 'r:3'],
];
const B = [
  ['Bb', 'F5:2 D5:1'], ['C', 'E5:2 C5:1'], ['Am', 'A4:1 C5:1 E5:1'], ['Dm', 'F5:2 D5:1'],
  ['Gm', 'D5:1 Bb4:1 G4:1'], ['C', 'C5:1.5 D5:0.5 E5:1'], ['F', 'F5:3'], ['F', 'r:1 C5:1 D5:1'],
  ['Bb', 'F5:1.5 E5:0.5 D5:1'], ['C', 'E5:1.5 D5:0.5 C5:1'], ['Am', 'C5:2 A4:1'], ['Dm', 'D5:2 F5:1'],
  ['Gm', 'G5:1 F5:1 D5:1'], ['C7', 'E5:1 Bb4:1 G4:1'], ['F', 'A4:1 C5:1 F5:1'], ['C7', 'E5:2 G4:1'],
];
// Second pass fills the rests of A with a short harp/flute answer.
const A2 = A.map(([c, m], i) => [c, i === 15 ? 'r:1 A4:1 Bb4:1' : m]);
const rows = [...A, ...B, ...A2, ...B];

const F_MAJOR = [5, 7, 9, 10, 0, 2, 4];
/** Diatonic third below in F major (for the pass-two harmony line). */
function thirdBelow(m) {
  const idx = F_MAJOR.indexOf(m % 12);
  if (idx < 0) return m - 3;
  const target = F_MAJOR[(idx + 5) % 7];
  let n = m - 1; while (n % 12 !== target) n--; return n;
}

export function hearthstone() {
  const s = makeSong({ bpm: 112, beatsPerBar: 3, seed: 11, bars: rows.map(([c, m]) => ({ c, m })) });
  s.bars.forEach((b, i) => {
    const c = chord(b.c);
    const pass = i < 32 ? 1 : 2;
    const section = (i % 32) < 16 ? 'A' : 'B';
    const notes = phrase(b.m, 3, `hearthstone bar ${i + 1}`);

    // Melody: ocarina (pass 1, and B of pass 2); flute with soft celesta for pass-2 A.
    for (const n of notes) {
      const t = s.at(i, n.beat), accent = n.beat === 0 ? .85 : .75;
      if (pass === 2 && section === 'A') {
        s.add('flute', n.midi, t, n.dur, { vel: accent, pan: .05 });
        s.add('celesta', n.midi + 12, t, n.dur, { vel: .26, pan: -.35 });
      } else {
        s.add('ocarina', n.midi, t, n.dur, { vel: accent, pan: .05 });
        if (pass === 2) s.add('flute', thirdBelow(n.midi), t, n.dur, { vel: .45, pan: -.2 });
      }
    }

    // Waltz bass and harp arpeggio throughout.
    s.add('pizz', bassNote(c, 41), s.at(i, 0), 1, { vel: .9 });
    const arp = tonesIn(c, 53, 77); const pat = [0, 2, 4, 5, 4, 2];
    pat.forEach((k, j) => s.add('harp', arp[Math.min(k, arp.length - 1)], s.at(i, j * .5), .5, { vel: j === 0 ? .7 : .5, pan: .3 }));

    // Accordion oom-pah-pah, except pass-2 A where sustained strings take over.
    const v = voicing(c, 57);
    if (pass === 2 && section === 'A') for (const m of v) s.add('strings', m, s.at(i, 0), 3, { vel: .85 });
    else for (const beat of [1, 2]) for (const m of v) s.add('accordion', m, s.at(i, beat), .55, { vel: .55, pan: -.25 });

    // Bell colour on downbeats in the B sections.
    if (section === 'B') s.add('celesta', b.c === 'F' ? midi('C6') : voicing(c, 72)[1], s.at(i, 0), 2, { vel: .35, pan: -.4 });
    if (pass === 2 && section === 'B') for (const m of v) s.add('strings', m - 12, s.at(i, 0), 3, { vel: .55 });
  });
  return s;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('hearthstone.mjs')) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const s = hearthstone();
  const audio = renderLoop(s.events, s.loopSec);
  console.log(`loop ${s.loopSec.toFixed(3)}s, ${audio.L.length} samples @ ${SR} Hz, ${s.events.length} notes`, seamReport(audio));
  if (arg('--wav')) writeWav(arg('--wav'), audio);
  if (arg('--mp3')) {
    const { bytes, frames, delay, padding } = await encodeMp3(audio, SR, 96);
    fs.writeFileSync(arg('--mp3'), bytes);
    console.log(`mp3 ${bytes.length} bytes, ${frames} frames, delay ${delay}, padding ${padding}`);
  }
}
