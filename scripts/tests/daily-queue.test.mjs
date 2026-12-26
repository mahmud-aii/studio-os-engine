import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { REPO_ROOT, readJson } from '../order-check.mjs';
import { validateDailyQueueFile } from '../queue-validate.mjs';

const EXAMPLE_PATH = path.join(REPO_ROOT, 'templates', 'daily-queue.example.json');

test('validates synthetic _demo templates/daily-queue.example.json cleanly', async () => {
  const res = await validateDailyQueueFile(EXAMPLE_PATH);
  assert.equal(res.brand, '_demo');
  assert.equal(res.month, '2026-12');
  assert.equal(res.visualCount, 2);
  assert.equal(res.reelCount, 2);
  assert.equal(res.queueCount, 1);
});

test('validates multi-brand queues[] document cleanly', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'studio-os-mbrand-'));
  try {
    const base = await readJson(EXAMPLE_PATH);
    const second = structuredClone(base);
    second.batchId = 'daily-2026-12-27-demo-b';
    second.visualBatchCode = 'V02';
    const multiDoc = {
      schemaVersion: '4.0',
      date: '2026-12-27',
      month: '2026-12',
      queues: [base, second],
    };
    const multiPath = path.join(tmpDir, 'daily-2026-12-27.json');
    await writeFile(multiPath, JSON.stringify(multiDoc, null, 2), 'utf8');

    const res = await validateDailyQueueFile(multiPath);
    assert.equal(res.queueCount, 2);
    assert.equal(res.visualCount, 4);
    assert.equal(res.reelCount, 4);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('enforces dynamic brand-meta.json complianceRules at runtime', async () => {
  const tmpBrands = await mkdtemp(path.join(os.tmpdir(), 'studio-os-brands-'));
  const prevEnv = process.env.STUDIO_BRANDS_DIR;
  try {
    const { cp } = await import('node:fs/promises');
    await mkdir(path.join(tmpBrands, '_demo'), { recursive: true });
    await cp(path.join(REPO_ROOT, 'brands', '_demo'), path.join(tmpBrands, '_demo'), {
      recursive: true,
    });
    await writeFile(
      path.join(tmpBrands, '_demo', 'brand-meta.json'),
      JSON.stringify({
        complianceRules: [
          {
            pattern: 'FORBIDDEN_SYNTHETIC_TERM',
            flags: 'iu',
            reason: 'Synthetic compliance test rule',
          },
        ],
      }),
      'utf8'
    );

    process.env.STUDIO_BRANDS_DIR = tmpBrands;
    const base = await readJson(EXAMPLE_PATH);
    base.visualBatch[0].subheadline = 'Contains FORBIDDEN_SYNTHETIC_TERM here';
    const badPath = path.join(tmpBrands, 'daily-2026-12-27.json');
    await writeFile(badPath, JSON.stringify(base, null, 2), 'utf8');

    await assert.rejects(
      () => validateDailyQueueFile(badPath),
      /Synthetic compliance test rule/i
    );
  } finally {
    if (prevEnv === undefined) {
      delete process.env.STUDIO_BRANDS_DIR;
    } else {
      process.env.STUDIO_BRANDS_DIR = prevEnv;
    }
    await rm(tmpBrands, { recursive: true, force: true });
  }
});

test('enforces max 10 visual items, max 5 reels, Puck voice lock, and Gemini 3.8 TTS lock', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'studio-os-qtest-'));
  try {
    const base = await readJson(EXAMPLE_PATH);

    const tooManyVisuals = structuredClone(base);
    tooManyVisuals.visualBatch = Array.from({ length: 11 }, (_, idx) => ({
      ...base.visualBatch[0],
      id: `p${50 + idx}-test`,
    }));
    const vPath = path.join(tmpDir, 'too-many-visuals.json');
    await writeFile(vPath, JSON.stringify(tooManyVisuals, null, 2), 'utf8');
    await assert.rejects(() => validateDailyQueueFile(vPath), /schema validation failed/i);

    const tooManyReels = structuredClone(base);
    tooManyReels.motionReels = Array.from({ length: 6 }, (_, idx) => ({
      ...base.motionReels[0],
      id: `demo-r${20 + idx}`,
      code: `R${20 + idx}`,
    }));
    const rPath = path.join(tmpDir, 'too-many-reels.json');
    await writeFile(rPath, JSON.stringify(tooManyReels, null, 2), 'utf8');
    await assert.rejects(() => validateDailyQueueFile(rPath), /schema validation failed/i);

    const wrongVoice = structuredClone(base);
    wrongVoice.motionReels[0].voice = 'Zephyr';
    const wPath = path.join(tmpDir, 'wrong-voice.json');
    await writeFile(wPath, JSON.stringify(wrongVoice, null, 2), 'utf8');
    await assert.rejects(() => validateDailyQueueFile(wPath), /schema validation failed/i);

    // Omitted ttsModel defaults to gemini-3.8-flash-lite-tts
    const omittedModel = structuredClone(base);
    delete omittedModel.motionReels[0].ttsModel;
    const omitPath = path.join(tmpDir, 'default-lite.json');
    await writeFile(omitPath, JSON.stringify(omittedModel, null, 2), 'utf8');
    const omitRes = await validateDailyQueueFile(omitPath);
    assert.equal(omitRes.reelCount, 2);

    // Deprecated 2.5 preview TTS model -> must fail immediately
    const legacyModel = structuredClone(base);
    legacyModel.motionReels[0].ttsModel = ['gemini', '2.5', 'flash', 'preview', 'tts'].join('-');
    const legacyPath = path.join(tmpDir, 'legacy-tts.json');
    await writeFile(legacyPath, JSON.stringify(legacyModel, null, 2), 'utf8');
    await assert.rejects(() => validateDailyQueueFile(legacyPath), /permanently banned|schema validation failed/i);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
