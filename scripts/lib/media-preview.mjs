import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export function getVideoDurationSec(mp4Path) {
  const out = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      mp4Path,
    ],
    { encoding: 'utf8' }
  ).trim();
  const parsed = Number.parseFloat(out);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Could not determine video duration for ${mp4Path} (got "${out}")`);
  }
  return parsed;
}

export async function imageToWebpDataUri(imagePath, { width = 460, quality = 74 } = {}) {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'studio-os-webp-'));
  const tmpWebp = path.join(tmpDir, 'preview.webp');
  try {
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-i',
        imagePath,
        '-vf',
        `scale='min(iw,${width})':-1:flags=lanczos`,
        '-c:v',
        'libwebp',
        '-quality',
        String(quality),
        '-compression_level',
        '4',
        tmpWebp,
      ],
      { stdio: 'pipe' }
    );
    const buf = await readFile(tmpWebp);
    return `data:image/webp;base64,${buf.toString('base64')}`;
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function extractReelCoverPng(mp4Path, coverOutPath) {
  const duration = getVideoDurationSec(mp4Path);
  const t = Math.min(Math.max(duration * 0.15, 2.0), 6.2);
  await mkdir(path.dirname(coverOutPath), { recursive: true });
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-ss',
      t.toFixed(3),
      '-i',
      mp4Path,
      '-frames:v',
      '1',
      '-q:v',
      '1',
      coverOutPath,
    ],
    { stdio: 'pipe' }
  );
  return { coverOutPath, durationSec: duration, timestampSec: Number(t.toFixed(2)) };
}

export async function extractReelKeyframeDataUris(mp4Path, durationSec = null) {
  const dur = durationSec && durationSec > 0 ? durationSec : getVideoDurationSec(mp4Path);
  const specs = [
    { frac: 0.15, label: 'لقطة 1 / 3 (15%)' },
    { frac: 0.5, label: 'لقطة 2 / 3 (50%)' },
    { frac: 0.85, label: 'لقطة 3 / 3 (85%)' },
  ];

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'studio-os-kf-'));
  const frames = [];
  try {
    for (let i = 0; i < specs.length; i++) {
      const { frac, label } = specs[i];
      const t = Math.max(0.2, Math.min(dur - 0.15, dur * frac));
      const tmpWebp = path.join(tmpDir, `kf_${i + 1}.webp`);
      execFileSync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-y',
          '-ss',
          t.toFixed(3),
          '-i',
          mp4Path,
          '-frames:v',
          '1',
          '-vf',
          "scale='min(iw,380)':-1:flags=lanczos",
          '-c:v',
          'libwebp',
          '-quality',
          '72',
          '-compression_level',
          '4',
          tmpWebp,
        ],
        { stdio: 'pipe' }
      );
      const buf = await readFile(tmpWebp);
      frames.push({
        label,
        timeSec: Number(t.toFixed(2)),
        previewDataUri: `data:image/webp;base64,${buf.toString('base64')}`,
      });
    }
    return frames;
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
