import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
export const SFX_DIR = path.join(REPO_ROOT, '.cache', 'media', 'sfx');

/**
 * All cues are normalized to -3.0 dBFS peak (linear ~0.7079) for clean 16-bit PCM
 * dynamic range. Scenes apply Remotion `<Audio volume={...} />` relative to -3 dBFS
 * to land precisely at -18 dB..-20 dB for tactile Foley and -22 dB for ambient BGM.
 */
export const FOLEY_REFERENCE_PEAK_DB = -3.0;
const REFERENCE_PEAK_LINEAR = Math.pow(10, FOLEY_REFERENCE_PEAK_DB / 20);

function createPrng(seedInit) {
  let seed = seedInit >>> 0;
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) / 0xffffffff) * 2 - 1;
  };
}

function normalizeAndEncodeMono16Wav(floatSamples, sampleRate, peakLinear = REFERENCE_PEAK_LINEAR) {
  let maxAbs = 0;
  for (let i = 0; i < floatSamples.length; i++) {
    const a = Math.abs(floatSamples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = maxAbs > 1e-6 ? peakLinear / maxAbs : 0;

  const pcm = new Int16Array(floatSamples.length);
  for (let i = 0; i < floatSamples.length; i++) {
    const v = Math.max(-0.98, Math.min(0.98, floatSamples[i] * scale));
    pcm[i] = Math.round(v * 32767);
  }

  const dataSize = pcm.length * 2;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)]);
}

function onePoleAlpha(cutoffHz, sampleRate) {
  const dt = 1 / sampleRate;
  const rc = 1 / (2 * Math.PI * cutoffHz);
  return dt / (rc + dt);
}

/**
 * 1. cotton_page_turn.wav (~0.26s @ 44.1kHz)
 * Warm heavy 320gsm cotton rag paper brush for 10-frame chapter shutter wipes.
 * Strictly low-pass filtered (< 950 Hz) — zero harsh digital whoosh.
 */
function synthesizeCottonPageTurn() {
  const sampleRate = 44100;
  const durationSec = 0.26;
  const total = Math.round(durationSec * sampleRate);
  const out = new Float32Array(total);
  const rand = createPrng(0x240f15a1);

  let lp1 = 0;
  let lp2 = 0;
  let lp3 = 0;
  let hpPrev = 0;
  const hpAlpha = onePoleAlpha(110, sampleRate);

  for (let i = 0; i < total; i++) {
    const u = i / total;
    const t = i / sampleRate;
    const env = Math.sin(Math.PI * Math.pow(u, 0.72)) * Math.pow(1 - u * 0.25, 1.2);
    const white = rand();

    // Sweep low-pass gently down as the cotton page settles
    const fc = 920 - 520 * Math.pow(u, 0.85);
    const a = onePoleAlpha(fc, sampleRate);
    lp1 += a * (white - lp1);
    lp2 += a * (lp1 - lp2);
    lp3 += a * (lp2 - lp3);

    // Gentle high-pass to remove sub-110Hz rumble while keeping cotton warmth
    hpPrev += hpAlpha * (lp3 - hpPrev);
    const cottonBrush = lp3 - hpPrev;

    // Subtle paper crease body
    const flexFreq = 165 - 55 * u;
    const flexBody =
      Math.sin(2 * Math.PI * flexFreq * t) * Math.exp(-u * 6.5) * 0.16;

    out[i] = (cottonBrush * 2.1 + flexBody) * env;
  }

  return normalizeAndEncodeMono16Wav(out, sampleRate);
}

/**
 * 2. brass_legal_seal.wav (~0.34s @ 44.1kHz)
 * Deep, damped mahogany-and-brass legal stamp thud when authority badges or verdicts lock in.
 */
function synthesizeBrassLegalSeal() {
  const sampleRate = 44100;
  const durationSec = 0.34;
  const total = Math.round(durationSec * sampleRate);
  const out = new Float32Array(total);
  const rand = createPrng(0x240f15b2);

  let lp1 = 0;
  let lp2 = 0;
  const lpAlpha = onePoleAlpha(1350, sampleRate);

  let phaseBody = 0;
  let phaseBlotter = 0;

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.0045);

    // Damped mahogany desk resonance (98 Hz -> 52 Hz)
    const bodyFreq = 52 + 46 * Math.exp(-t * 28);
    phaseBody += (2 * Math.PI * bodyFreq) / sampleRate;
    const woodThud = Math.sin(phaseBody) * Math.exp(-t * 15.5) * 0.78;

    // Leather desk blotter contact warmth (185 Hz -> 96 Hz)
    const blotterFreq = 96 + 89 * Math.exp(-t * 48);
    phaseBlotter += (2 * Math.PI * blotterFreq) / sampleRate;
    const blotterTap = Math.sin(phaseBlotter) * Math.exp(-t * 36) * 0.36;

    // Hushed damped solid-brass harmonic weight (never bright or ringing)
    const brassWeight =
      (Math.sin(2 * Math.PI * 490 * t) * 0.09 + Math.sin(2 * Math.PI * 780 * t) * 0.04) *
      Math.exp(-t * 34);

    // Tiny velvet contact texture
    const texture = rand() * Math.exp(-t * 75) * 0.12;

    const raw = (woodThud + blotterTap + brassWeight + texture) * attack;
    lp1 += lpAlpha * (raw - lp1);
    lp2 += lpAlpha * (lp1 - lp2);
    out[i] = lp2;
  }

  return normalizeAndEncodeMono16Wav(out, sampleRate);
}

/**
 * 3. swiss_escapement_tick.wav (~0.11s @ 44.1kHz)
 * Soft mechanical watch escapement doublet pulse for compliance holds & timeline steps.
 */
function synthesizeSwissEscapementTick() {
  const sampleRate = 44100;
  const durationSec = 0.11;
  const total = Math.round(durationSec * sampleRate);
  const out = new Float32Array(total);
  const rand = createPrng(0x240f15c3);

  let lp1 = 0;
  let lp2 = 0;
  const lpAlpha = onePoleAlpha(1300, sampleRate);

  const pulses = [
    { startSec: 0.004, amp: 1.0, baseHz: 390, hiHz: 820 },
    { startSec: 0.023, amp: 0.48, baseHz: 330, hiHz: 710 },
  ];

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    let sig = 0;
    for (const p of pulses) {
      const dt = t - p.startSec;
      if (dt < 0) continue;
      const attack = Math.min(1, dt / 0.0014);
      const decay = Math.exp(-dt * 125);
      const tone =
        Math.sin(2 * Math.PI * p.baseHz * dt) * 0.62 +
        Math.sin(2 * Math.PI * p.hiHz * dt) * 0.28 +
        rand() * 0.18 * Math.exp(-dt * 210);
      sig += tone * attack * decay * p.amp;
    }
    lp1 += lpAlpha * (sig - lp1);
    lp2 += lpAlpha * (lp1 - lp2);
    out[i] = lp2;
  }

  return normalizeAndEncodeMono16Wav(out, sampleRate);
}

/**
 * 4. executive_ambient_bgm.wav (50.0s @ 24kHz)
 * Low-pass quiet-luxury sovereign harmonic pad (< 420 Hz) designed to sit invisibly
 * at -22 dB beneath Arabic baritone voiceovers without masking vocal clarity.
 */
function synthesizeExecutiveAmbientBgm() {
  const sampleRate = 24000;
  const durationSec = 50.0;
  const total = Math.round(durationSec * sampleRate);
  const out = new Float32Array(total);

  // Deep sovereign chord: D2, A2, E3, F#3 (warm muted cello / felt-piano register)
  const voices = [
    { freq: 73.416, weight: 0.44, phase: 0.0, lfoHz: 0.09 },
    { freq: 110.0, weight: 0.30, phase: 0.8, lfoHz: 0.13 },
    { freq: 164.814, weight: 0.16, phase: 1.7, lfoHz: 0.17 },
    { freq: 184.997, weight: 0.10, phase: 2.4, lfoHz: 0.11 },
  ];

  let lp1 = 0;
  let lp2 = 0;
  const lpAlpha = onePoleAlpha(380, sampleRate);

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    let sum = 0;
    for (const v of voices) {
      const breath = 0.84 + 0.16 * Math.sin(2 * Math.PI * v.lfoHz * t + v.phase);
      sum +=
        v.weight *
        breath *
        (Math.sin(2 * Math.PI * v.freq * t + v.phase) +
          0.18 * Math.sin(2 * Math.PI * v.freq * 2 * t + v.phase * 0.5));
    }

    const fadeIn = Math.min(1, t / 0.65);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 0.85));
    const shaped = sum * fadeIn * fadeOut;

    lp1 += lpAlpha * (shaped - lp1);
    lp2 += lpAlpha * (lp1 - lp2);
    out[i] = lp2;
  }

  return normalizeAndEncodeMono16Wav(out, sampleRate);
}

export async function ensureTactileFoley() {
  await mkdir(SFX_DIR, { recursive: true });

  const cues = [
    { name: 'cotton_page_turn.wav', build: synthesizeCottonPageTurn },
    { name: 'brass_legal_seal.wav', build: synthesizeBrassLegalSeal },
    { name: 'swiss_escapement_tick.wav', build: synthesizeSwissEscapementTick },
    { name: 'executive_ambient_bgm.wav', build: synthesizeExecutiveAmbientBgm },
  ];

  const written = [];
  for (const cue of cues) {
    const target = path.join(SFX_DIR, cue.name);
    const wav = cue.build();
    await writeFile(target, wav);
    written.push(cue.name);
  }

  console.log(
    `[foley:ensure] Generated ${written.length} deterministic acoustic cues in .cache/media/sfx/ (${written.join(', ')})`
  );
  return written;
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  ensureTactileFoley().catch((err) => {
    console.error(`[foley:ensure] error: ${err.message}`);
    process.exit(1);
  });
}
