import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const EDITORIAL_DIR = path.join(REPO_ROOT, 'engines', 'motion-engine', 'src', 'editorial');

test('@motion-editorial enforces zero Math.random and zero CSS transitions across all bricks', () => {
  const files = readdirSync(EDITORIAL_DIR).filter(
    (name) => name.endsWith('.ts') || name.endsWith('.tsx')
  );
  assert.ok(files.length >= 16, 'Expected full @motion-editorial component suite');

  for (const file of files) {
    const raw = readFileSync(path.join(EDITORIAL_DIR, file), 'utf8');
    // Strip block and line comments before scanning executable code
    const codeOnly = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.equal(
      /\bMath\.random\s*\(/.test(codeOnly),
      false,
      `Forbidden Math.random() detected in ${file}`
    );
    assert.equal(
      /\btransition\s*:\s*['"`]/.test(codeOnly),
      false,
      `Forbidden CSS transition detected in ${file}`
    );
  }
});

test('Pack 2 Creative-Brain stages export deterministic physics, RTL mirroring, and seeded SVG helpers', () => {
  const tsxBin = path.join(REPO_ROOT, 'node_modules', '.bin', 'tsx');
  const probeScript = `
    import assert from 'node:assert/strict';
    import {
      CHARCOAL_PIVOT,
      CREAM_TRUST,
      DualCardBeforeAfterStage,
      EDITORIAL_METAPHOR_KARAOKE_DISABLED,
      EditorialMetaphorStage,
      MobileChatPullbackHook,
      appleUiSpring,
      buildSeededSketchCircle,
      buildSeededSketchRect,
      computeAfterCardFlipState,
      computePullbackCameraState,
      institutionalSpring,
      resolveMetaphorSurfaceTheme,
    } from './engines/motion-engine/src/editorial/index.ts';

    assert.deepEqual(institutionalSpring, { stiffness: 210, damping: 24, mass: 0.88 });
    assert.deepEqual(appleUiSpring, { stiffness: 245, damping: 17, mass: 0.76 });

    assert.equal(typeof EditorialMetaphorStage, 'function');
    assert.equal(typeof MobileChatPullbackHook, 'function');
    assert.equal(typeof DualCardBeforeAfterStage, 'function');

    // 1. EditorialMetaphorStage semantic surface switcher & accent gate
    assert.equal(CREAM_TRUST, '#F5F1E6');
    assert.equal(CHARCOAL_PIVOT, '#0F1316');
    assert.equal(EDITORIAL_METAPHOR_KARAOKE_DISABLED, true);

    const gatedTheme = resolveMetaphorSurfaceTheme('accent-gated', {
      allowAccentSurface: false,
      accentColor: '#D4AF37',
    });
    assert.equal(gatedTheme.resolvedSurface, 'charcoal-pivot');
    assert.equal(gatedTheme.background, '#0F1316');

    const unlockedTheme = resolveMetaphorSurfaceTheme('accent-gated', {
      allowAccentSurface: true,
      accentColor: '#D4AF37',
    });
    assert.equal(unlockedTheme.resolvedSurface, 'accent-gated');
    assert.equal(unlockedTheme.background, '#D4AF37');
    assert.equal(unlockedTheme.ink, '#0F1316');

    // 2. MobileChatPullbackHook 0.0s-3.5s full-bleed lock & RTL/LTR 3D tilt mirroring
    const holdStart = computePullbackCameraState({
      frame: 0,
      fps: 60,
      pullbackStartFrame: 210,
      direction: 'rtl',
      physics: 'institutional',
    });
    const holdEnd = computePullbackCameraState({
      frame: 209,
      fps: 60,
      pullbackStartFrame: 210,
      direction: 'rtl',
      physics: 'institutional',
    });
    assert.equal(holdStart.isFullBleedPhase, true);
    assert.equal(holdEnd.isFullBleedPhase, true);
    assert.equal(holdEnd.pullProgress, 0);
    assert.equal(holdEnd.tiltXDeg, 0);
    assert.equal(holdEnd.tiltYDeg, 0);

    const settledRtl = computePullbackCameraState({
      frame: 300,
      fps: 60,
      pullbackStartFrame: 210,
      direction: 'rtl',
      physics: 'institutional',
    });
    const settledLtr = computePullbackCameraState({
      frame: 300,
      fps: 60,
      pullbackStartFrame: 210,
      direction: 'ltr',
      physics: 'apple-ui',
    });
    assert.equal(settledRtl.isFullBleedPhase, false);
    assert.ok(settledRtl.pullProgress > 0.99);
    assert.ok(settledRtl.tiltYDeg > 0 && settledLtr.tiltYDeg < 0, 'Expected mirrored Y-axis 3D tilt');

    // 3. DualCardBeforeAfterStage pure SVG seeded rough-sketch determinism & 3D rotateY flip
    const sketchA1 = buildSeededSketchRect(0, 0, 668, 392, 31);
    const sketchA2 = buildSeededSketchRect(0, 0, 668, 392, 31);
    const sketchB = buildSeededSketchRect(0, 0, 668, 392, 32);
    assert.equal(sketchA1, sketchA2);
    assert.notEqual(sketchA1, sketchB);
    assert.equal(buildSeededSketchCircle(80, 80, 24, 99), buildSeededSketchCircle(80, 80, 24, 99));

    const preFlip = computeAfterCardFlipState({ frame: 10, fps: 60, flipStartFrame: 34, direction: 'rtl' });
    const postFlip = computeAfterCardFlipState({ frame: 120, fps: 60, flipStartFrame: 34, direction: 'rtl' });
    assert.equal(preFlip.showingBackFace, true);
    assert.equal(postFlip.showingBackFace, false);
    assert.ok(Math.abs(postFlip.renderedRotateYDeg) < 0.01);
  `;

  execFileSync(tsxBin, ['--eval', probeScript], {
    cwd: REPO_ROOT,
    stdio: 'pipe',
  });
});
