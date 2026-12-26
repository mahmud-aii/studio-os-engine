import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { REPO_ROOT, createAjv, readJson } from '../order-check.mjs';

test('cloud-tts-align.py --self-test passes key routing, 2.5 TTS ban, Arabic QA, and 60fps lock', () => {
  const out = execFileSync(
    'python3',
    [path.join(REPO_ROOT, 'scripts', 'cloud-tts-align.py'), '--self-test'],
    { cwd: REPO_ROOT, encoding: 'utf8' }
  );
  assert.match(out, /\[tts-align:self-test\] PASS/);
});

test('cloud-tts-align.py compiles pre-supplied WAV into schema-valid 1080x1920 @ 60fps motion order', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'studio-os-tts-test-'));
  try {
    const rawWav = path.join(tmpDir, 'synthetic.wav');
    // Generate 2.0s 24kHz silent test WAV via Python stdlib wave
    execFileSync(
      'python3',
      [
        '-c',
        `import wave, sys; wf=wave.open(sys.argv[1],'wb'); wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(24000); wf.writeframes(b'\\x00\\x00'*48000); wf.close()`,
        rawWav,
      ],
      { cwd: REPO_ROOT }
    );

    const outOrder = path.join(tmpDir, 'order.json');
    const outAudioDir = path.join(tmpDir, 'audio');
    execFileSync(
      'python3',
      [
        path.join(REPO_ROOT, 'scripts', 'cloud-tts-align.py'),
        '--queue-file',
        path.join(REPO_ROOT, 'templates', 'daily-queue.example.json'),
        '--reel-code',
        'R01',
        '--pre-supplied-wav',
        rawWav,
        '--transcriber',
        'none',
        '--out-order',
        outOrder,
        '--out-audio-dir',
        outAudioDir,
      ],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    );

    const compiled = await readJson(outOrder);
    assert.equal(compiled.fps, 60);
    assert.equal(compiled.width, 1080);
    assert.equal(compiled.height, 1920);
    assert.equal(compiled.brand, '_demo');

    const ajv = createAjv();
    const motionSchema = await readJson(path.join(REPO_ROOT, 'schemas', 'motion.schema.json'));
    const validate = ajv.compile(motionSchema);
    assert.equal(
      validate(compiled),
      true,
      ajv.errorsText(validate.errors)
    );
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
