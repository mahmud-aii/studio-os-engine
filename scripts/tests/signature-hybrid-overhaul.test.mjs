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
      CalibrationArc24,
      CenteredEditorialHeader,
      ClimaxClosingChapter,
      CurtainShutterWipe,
      HighlightedCaptionOverlay,
      SeamlessEditorialPlate,
      SignatureCoverPoster,
      SignatureHybridReelStage,
      foleyDbGain,
      resolveContinuous24Tick,
    } from './engines/motion-engine/src/editorial/index.ts';
    import { computeDuckedBgmVolume } from './engines/motion-engine/src/audio-ducking.ts';

    assert.equal(ARABIC_FONT_FEATURE_SETTINGS, '"kern" 1, "liga" 0, "dlig" 0');
    assert.equal(typeof SignatureHybridReelStage, 'function');
    assert.equal(typeof SignatureCoverPoster, 'function');
    assert.equal(typeof SeamlessEditorialPlate, 'function');
    assert.equal(typeof CalibrationArc24, 'function');
    assert.equal(typeof CenteredEditorialHeader, 'function');
    assert.equal(typeof HighlightedCaptionOverlay, 'function');
    assert.equal(typeof ClimaxClosingChapter, 'function');
    assert.equal(typeof CurtainShutterWipe, 'function');

    // Continuous 24-beat calibration arc sweeps 01 -> 24 smoothly
    const beats24 = Array.from({ length: 24 }, (_, k) => k * 1.5);
    assert.equal(resolveContinuous24Tick({ globalFrame: 0, totalFrames: 2160, fps: 60, subBeatTimestampsSec: beats24 }), 1);
    assert.equal(resolveContinuous24Tick({ globalFrame: 990, totalFrames: 2160, fps: 60, subBeatTimestampsSec: beats24 }), 12);
    assert.equal(resolveContinuous24Tick({ globalFrame: 2150, totalFrames: 2160, fps: 60, subBeatTimestampsSec: beats24 }), 24);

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

test('dryCompileMotionOrders and extractOrderMediaPaths support 4-plate Golden-Benchmark SignatureHybridReelStage', () => {
  const catalogIndex = new Map([
    ['demo_arch_01', 'demo_arch_01'],
    ['demo_arch_02', 'demo_arch_02'],
    ['demo_arch_03', 'demo_arch_03'],
    ['demo_arch_04', 'demo_arch_04'],
  ]);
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
        visualPlates: ['demo_arch_01', 'demo_arch_02', 'demo_arch_03', 'demo_arch_04'],
        signatureChapters: [
          {
            id: 'ch-01',
            chapterNumber: '01',
            surface: 'dark',
            kind: 'hook-plate',
            runningHead: 'ملف الاختبار',
            headline: 'متى يبدأ سريان المهلة؟',
            archivePlate: 'demo_arch_01',
            miniDiagram: {
              kind: 'state-bridge',
              originLabel: 'بداية',
              midLabel: 'مهلة',
              terminalLabel: 'نتيجة',
            },
          },
          {
            id: 'ch-02',
            chapterNumber: '02',
            surface: 'paper',
            kind: 'swiss-diagram',
            transition: 'shutter',
            runningHead: 'المخطط الهندسي',
            headline: 'مهلة خمسة أيام',
            archivePlate: 'demo_arch_02',
            diagram: {
              kind: 'statutory-countdown',
              totalDays: 5,
              terminalTag: 'نفاذ المهلة',
              sealStatusLabel: 'مغلف مغلق',
              clockActiveLabel: 'بدء العداد',
            },
          },
          {
            id: 'ch-03',
            chapterNumber: '03',
            surface: 'dark',
            kind: 'protocol-plate',
            transition: 'curtain-vertical',
            runningHead: 'خطوات الوقاية',
            headline: 'ثلاث خطوات عملية',
            archivePlate: 'demo_arch_03',
            protocolItems: [
              { text: 'تفعيل الرقابة', detail: 'تفصيل أول', verdict: 'check' },
              { text: 'متابعة دورية', detail: 'تفصيل ثانٍ', verdict: 'check' },
              { text: 'مراجعة مسبقة', detail: 'تفصيل ثالث', verdict: 'check' },
            ],
          },
          {
            id: 'ch-04',
            chapterNumber: '04',
            surface: 'paper',
            kind: 'closing-folio',
            transition: 'shutter',
            runningHead: 'الخاتمة',
            headline: 'ترتيب الملف بدقة',
            archivePlate: 'demo_arch_04',
            legalEmblem: 'caliper-seal',
            monocleStrip: ['نقطة أولى', 'نقطة ثانية', 'نقطة ثالثة'],
            ctaPrompt: 'تواصل معنا',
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
  assert.equal(order.scenes[0].chapters.length, 4);
  assert.equal(order.scenes[0].qaCheckpoints.length, 12);
  assert.equal(order.scenes[0].subBeatTimestampsSec.length, 24);
  assert.equal(order.scenes[0].chapters.every((c) => Boolean(c.plate)), true);

  const mediaPaths = extractOrderMediaPaths('motion', order);
  assert.equal(mediaPaths.includes('images/demo_arch_01.jpg'), true);
  assert.equal(mediaPaths.includes('images/demo_arch_02.jpg'), true);
  assert.equal(mediaPaths.includes('images/demo_arch_03.jpg'), true);
  assert.equal(mediaPaths.includes('images/demo_arch_04.jpg'), true);
  assert.equal(mediaPaths.includes('sfx/executive_ambient_bgm.wav'), true);
  assert.equal(mediaPaths.includes('sfx/cotton_page_turn.wav'), true);
  assert.equal(mediaPaths.includes('sfx/swiss_escapement_tick.wav'), true);
  assert.equal(mediaPaths.includes('sfx/brass_legal_seal.wav'), true);
});
