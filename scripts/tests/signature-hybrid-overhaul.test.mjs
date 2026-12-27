import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractOrderMediaPaths } from '../order-check.mjs';
import { dryCompileMotionOrders } from '../queue-validate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

test('sanitizeArabicOpenTypeShaping repairs teh/yeh + alef-maksura ligatures while preserving lam-alef', () => {
  const tsxBin = path.join(REPO_ROOT, 'node_modules', '.bin', 'tsx');
  const probe = `
    import assert from 'node:assert/strict';
    import {
      ARABIC_FONT_FEATURE_SETTINGS,
      buildFontStack,
      sanitizeArabicOpenTypeShaping,
    } from './packages/shared-fonts/index.ts';
    import {
      SignatureCoverPoster,
      SignatureHybridReelStage,
      foleyDbGain,
    } from './engines/motion-engine/src/editorial/index.ts';
    import { computeDuckedBgmVolume } from './engines/motion-engine/src/audio-ducking.ts';

    assert.equal(ARABIC_FONT_FEATURE_SETTINGS, '"kern" 1, "liga" 0, "dlig" 0');
    assert.equal(typeof SignatureHybridReelStage, 'function');
    assert.equal(typeof SignatureCoverPoster, 'function');

    // ZWJ inserted between medial joining tooth (ت/ب/ث/ن/ي/ئ) and final ى
    const shapedMata = sanitizeArabicOpenTypeShaping('متى يصبح التبليغ نافذاً حتى دون فتحه؟ الإقامة لا تسقط');
    assert.equal(shapedMata.includes('مت\\u200Dى'), true, 'Expected ZWJ inside متى');
    assert.equal(shapedMata.includes('حت\\u200Dى'), true, 'Expected ZWJ inside حتى');
    assert.equal(shapedMata.includes('لا'), true, 'Expected لا lam-alef intact without ZWJ');

    // Mono numeric role routes to Plus Jakarta Sans clean oval zeros
    const monoStack = buildFontStack('JetBrains Mono', 'latin', 'mono');
    assert.equal(monoStack.startsWith("'Plus Jakarta Sans'"), true);

    // -19dB Foley relative to -3dBFS reference peak -> -16dB linear gain (~0.1585)
    const gain19 = foleyDbGain(-19, -3);
    assert.ok(gain19 > 0.15 && gain19 < 0.17);

    // BGM envelope fades in over 36 frames (0.6s) and fades out over 60 frames (1.0s)
    const v0 = computeDuckedBgmVolume(0, [{ startFrame: 0, endFrame: 600 }], 1.0, -19, {
      totalFrames: 600,
      fadeInFrames: 36,
      fadeOutFrames: 60,
    });
    const vMid = computeDuckedBgmVolume(180, [{ startFrame: 0, endFrame: 600 }], 1.0, -19, {
      totalFrames: 600,
      fadeInFrames: 36,
      fadeOutFrames: 60,
    });
    const vEnd = computeDuckedBgmVolume(600, [{ startFrame: 0, endFrame: 600 }], 1.0, -19, {
      totalFrames: 600,
      fadeInFrames: 36,
      fadeOutFrames: 60,
    });
    assert.equal(v0, 0);
    assert.ok(vMid > 0.11 && vMid < 0.12);
    assert.equal(vEnd, 0);
  `;
  execFileSync(tsxBin, ['--eval', probe], { cwd: REPO_ROOT, stdio: 'pipe' });
});

test('dryCompileMotionOrders and extractOrderMediaPaths support SignatureHybridReelStage + tactile Foley', () => {
  const catalogIndex = new Map([['demo_arch_01', 'demo_arch_01']]);
  const fakeQueue = {
    date: '2026-12-27',
    month: '2026-12',
    brand: '_demo',
    locale: 'ar',
    visualBatch: [],
    motionReels: [
      {
        id: 'demo-r01-sig',
        code: 'R01',
        slug: 'sig-test',
        title: 'اختبار المرحلة الهجينة',
        script: 'متى يبدأ سريان المهلة التنظيمية حتى تكتمل المراجعة المسبقة وفق النظام المعتمد.',
        ttsStylePrompt: 'Calm executive Arabic narrator.',
        voice: 'Puck',
        temperatures: [0.8],
        requiredQaTokens: ['المهلة'],
        visualPlates: ['demo_arch_01'],
        signatureChapters: [
          {
            id: 'ch-01',
            chapterNumber: '01',
            surface: 'dark',
            kind: 'hook-plate',
            runningHead: 'ملف الاختبار',
            headline: 'متى يبدأ سريان المهلة؟',
            archivePlate: 'demo_arch_01',
          },
          {
            id: 'ch-02',
            chapterNumber: '02',
            surface: 'paper',
            kind: 'swiss-diagram',
            runningHead: 'المخطط الهندسي',
            headline: 'مهلة خمسة أيام',
            diagram: {
              kind: 'statutory-countdown',
              totalDays: 5,
              terminalTag: 'نفاذ المهلة',
              sealStatusLabel: 'مغلف مغلق',
              clockActiveLabel: 'بدء العداد',
            },
          },
        ],
        captions: ['متى يبدأ سريان المهلة', 'حتى تكتمل المراجعة المسبقة'],
        socialCaption: 'اختبار معياري للمحرك الهجين المفتوح المصدر.',
      },
    ],
  };

  const [order] = dryCompileMotionOrders(fakeQueue, catalogIndex, { displayName: 'Demo' });
  assert.equal(order.fps, 60);
  assert.equal(order.cover.component, 'built-in:signature-cover');
  assert.equal(order.audio.bgm.src, 'sfx/executive_ambient_bgm.wav');
  assert.equal(order.scenes[0].type, 'signature-hybrid-reel');

  const mediaPaths = extractOrderMediaPaths('motion', order);
  assert.equal(mediaPaths.includes('images/demo_arch_01.jpg'), true);
  assert.equal(mediaPaths.includes('sfx/executive_ambient_bgm.wav'), true);
  assert.equal(mediaPaths.includes('sfx/cotton_page_turn.wav'), true);
  assert.equal(mediaPaths.includes('sfx/swiss_escapement_tick.wav'), true);
  assert.equal(mediaPaths.includes('sfx/brass_legal_seal.wav'), true);
});
