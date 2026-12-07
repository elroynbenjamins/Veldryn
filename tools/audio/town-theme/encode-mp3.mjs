// CBR MP3 encoder wrapper that prepends a LAME-style "Info" frame carrying the
// encoder delay and end padding. Players that honour it (ExoPlayer on Android,
// Chromium, ffmpeg) trim the codec's priming silence, so a seamless PCM loop
// stays seamless when expo-audio repeats the file.
//
// Needs @breezystack/lamejs, which is not a repo dependency:
//   npm install --no-save --prefix <dir> @breezystack/lamejs@1.2.7
// and pass that directory as LAMEJS_DIR.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ENCODER_DELAY = 576; // LAME's fixed encoder delay; decoders add their own 529.

async function loadLame() {
  const dir = process.env.LAMEJS_DIR;
  if (!dir) throw new Error('Set LAMEJS_DIR to a folder with @breezystack/lamejs installed');
  return import(pathToFileURL(path.join(dir, 'node_modules/@breezystack/lamejs/dist/lamejs.js')).href);
}

const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATES = [44100, 48000, 32000];
function walkFrames(bytes) {
  let off = 0, frames = 0, header = null;
  while (off + 4 <= bytes.length) {
    if (bytes[off] !== 0xff || (bytes[off + 1] & 0xe0) !== 0xe0) throw new Error('lost frame sync at ' + off);
    const br = BITRATES[bytes[off + 2] >> 4] * 1000, sr = RATES[(bytes[off + 2] >> 2) & 3], pad = (bytes[off + 2] >> 1) & 1;
    header ??= bytes.slice(off, off + 4);
    off += Math.floor(144 * br / sr) + pad; frames++;
  }
  if (off !== bytes.length) throw new Error('trailing partial frame');
  return { frames, header };
}

function crc16(bytes) { // CRC-16/ARC, as used for the LAME tag CRC
  let crc = 0;
  for (const b of bytes) { crc ^= b; for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1; }
  return crc & 0xffff;
}

export async function encodeMp3({ L, R }, sampleRate, kbps = 96) {
  const { Mp3Encoder } = await loadLame();
  const enc = new Mp3Encoder(2, sampleRate, kbps);
  const toI16 = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767))); return o; };
  const l = toI16(L), r = toI16(R);
  const chunks = [];
  for (let i = 0; i < l.length; i += 1152) chunks.push(enc.encodeBuffer(l.subarray(i, i + 1152), r.subarray(i, i + 1152)));
  chunks.push(enc.flush());
  const audio = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
  const { frames, header } = walkFrames(audio);
  const padding = frames * 1152 - l.length - ENCODER_DELAY;
  if (padding < 0 || padding > 0xfff) throw new Error('unexpected padding ' + padding);

  // Info frame: same header as the stream (padding bit cleared), side info zeroed.
  const size = Math.floor(144 * kbps * 1000 / sampleRate);
  const info = Buffer.alloc(size);
  info.set(header, 0); info[2] &= ~0x02;
  const mono = (header[3] >> 6) === 3;
  let o = 4 + (mono ? 17 : 32);
  info.write('Info', o); o += 4;
  info.writeUInt32BE(0x0f, o); o += 4;               // frames | bytes | TOC | quality
  info.writeUInt32BE(frames, o); o += 4;             // audio frames, excluding this one
  info.writeUInt32BE(size + audio.length, o); o += 4;
  for (let i = 0; i < 100; i++) info[o + i] = Math.floor(i * 256 / 100); o += 100;
  info.writeUInt32BE(0, o); o += 4;                  // quality
  const lame = o;
  info.write('LAME3.100', o, 'latin1'); o += 9;
  info[o++] = 0x01;                                  // tag rev 0, CBR
  info[o++] = 0;                                     // lowpass (unknown)
  o += 4 + 2 + 2;                                    // peak, radio gain, audiophile gain
  info[o++] = 0;                                     // encoding flags
  info[o++] = kbps;                                  // bitrate
  info[o++] = ENCODER_DELAY >> 4;
  info[o++] = ((ENCODER_DELAY & 0xf) << 4) | (padding >> 8);
  info[o++] = padding & 0xff;
  o += 1 + 1 + 2;                                    // misc, mp3gain, preset
  info.writeUInt32BE(size + audio.length, o); o += 4;  // music length
  o += 2;                                            // music CRC (unused)
  info.writeUInt16BE(crc16(info.subarray(0, lame + 34)), o);
  return { bytes: Buffer.concat([info, audio]), frames, delay: ENCODER_DELAY, padding };
}
