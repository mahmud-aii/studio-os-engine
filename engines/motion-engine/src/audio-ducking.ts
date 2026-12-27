import { interpolate } from 'remotion';

export interface FrameRange {
  startFrame: number;
  endFrame: number;
}

// -22dB attenuation ratio: 10^(-22 / 20) ~= 0.0794328
export const DEFAULT_DUCKING_DB = -22;
export const DUCK_GAIN_MINUS_22_DB = Math.pow(10, DEFAULT_DUCKING_DB / 20);
const FADE_FRAMES = 12;

export function dbToLinearGain(db: number): number {
  return Math.pow(10, db / 20);
}

export interface BgmEnvelopeOptions {
  totalFrames?: number;
  fadeInFrames?: number;
  fadeOutFrames?: number;
}

export function computeDuckedBgmVolume(
  frame: number,
  voiceoverRanges: FrameRange[],
  baseVolume = 0.65,
  duckingDb = DEFAULT_DUCKING_DB,
  envelope?: BgmEnvelopeOptions
): number {
  let volume = baseVolume;

  if (voiceoverRanges.length > 0) {
    const duckGain = dbToLinearGain(duckingDb);
    let minGain = 1;

    for (const range of voiceoverRanges) {
      if (frame >= range.startFrame && frame <= range.endFrame) {
        minGain = duckGain;
        break;
      }
      if (frame >= range.startFrame - FADE_FRAMES && frame < range.startFrame) {
        const gain = interpolate(
          frame,
          [range.startFrame - FADE_FRAMES, range.startFrame],
          [1, duckGain],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );
        minGain = Math.min(minGain, gain);
      } else if (frame > range.endFrame && frame <= range.endFrame + FADE_FRAMES) {
        const gain = interpolate(
          frame,
          [range.endFrame, range.endFrame + FADE_FRAMES],
          [duckGain, 1],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );
        minGain = Math.min(minGain, gain);
      }
    }

    volume = baseVolume * minGain;
  }

  let envGain = 1;
  const fadeInFrames = envelope?.fadeInFrames ?? 0;
  if (fadeInFrames > 0 && frame < fadeInFrames) {
    envGain *= interpolate(frame, [0, fadeInFrames], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
  }

  const totalFrames = envelope?.totalFrames ?? 0;
  const fadeOutFrames = envelope?.fadeOutFrames ?? 0;
  if (totalFrames > 0 && fadeOutFrames > 0 && frame > totalFrames - fadeOutFrames) {
    envGain *= interpolate(frame, [totalFrames - fadeOutFrames, totalFrames], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
  }

  return volume * envGain;
}

