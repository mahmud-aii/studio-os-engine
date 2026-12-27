import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBrandMetaSync } from './lib/brand-meta.mjs';
import { getDivisionPrefix, sanitizeSlug } from './lib/delivery-naming.mjs';
import {
  REPO_ROOT,
  assertCleanVectorSvg,
  createAjv,
  fileExists,
  parseCliArgs,
  readJson,
} from './order-check.mjs';

const IMAGE_EXT_RE = /\.(png|jpg|jpeg|webp|svg)$/i;
const BANNED_TTS_RE = /^gemini-2\.5-.*-preview-tts$/i;
export const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const ALLOWED_TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];

function collectAllStrings(node, pathLabel = '$', out = []) {
  if (typeof node === 'string') {
    out.push({ path: pathLabel, text: node });
    return out;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      collectAllStrings(node[i], `${pathLabel}[${i}]`, out);
    }
    return out;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      collectAllStrings(v, `${pathLabel}.${k}`, out);
    }
  }
  return out;
}

export function resolvePlateToMediaPath(rawPlate, catalogIndex) {
  const cleaned = String(rawPlate || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..')) {
    throw new Error(`Invalid plate reference "${rawPlate}"`);
  }

  if (cleaned.startsWith('images/') && IMAGE_EXT_RE.test(cleaned)) {
    return { mediaPath: cleaned, source: 'explicit-path' };
  }

  const stem = cleaned.replace(/^images\//, '').replace(IMAGE_EXT_RE, '');
  if (catalogIndex.has(cleaned) || catalogIndex.has(stem)) {
    const baseName = catalogIndex.get(cleaned) || catalogIndex.get(stem);
    const extMatch = cleaned.match(IMAGE_EXT_RE);
    const ext = extMatch ? extMatch[0].toLowerCase() : '.jpg';
    return { mediaPath: `images/${baseName}${ext}`, source: 'media-catalog' };
  }

  if (IMAGE_EXT_RE.test(cleaned)) {
    const fileName = path.posix.basename(cleaned);
    return { mediaPath: `images/${fileName}`, source: 'archive-upload' };
  }

  return null;
}

export function dryCompileVisualOrder(queue, catalogIndex) {
  const items = queue.visualBatch ?? [];
  if (items.length === 0) return null;

  const locale = queue.locale || 'ar';
  const batchId =
    queue.batchId ||
    `daily-${queue.date}-${queue.brand}${queue.division ? `-${queue.division}` : ''}`;

  const compiledItems = items.map((item) => {
    const cloned = structuredClone(item);
    delete cloned.archivePlate;

    if (item.kind === 'seamless-carousel') {
      cloned.slides = (item.slides ?? []).map((slide) => {
        const s = structuredClone(slide);
        delete s.archivePlate;
        if (slide.archivePlate) {
          const resolved = resolvePlateToMediaPath(slide.archivePlate, catalogIndex);
          if (!resolved) {
            throw new Error(
              `Unknown archivePlate "${slide.archivePlate}" in carousel "${item.id}" (not in media-catalog.json and missing file extension for 03-ARCHIVE/images/)`
            );
          }
          s.media = resolved.mediaPath;
        }
        return s;
      });
      return cloned;
    }

    if (item.archivePlate) {
      const resolved = resolvePlateToMediaPath(item.archivePlate, catalogIndex);
      if (!resolved) {
        throw new Error(
          `Unknown archivePlate "${item.archivePlate}" in visual item "${item.id}" (not in media-catalog.json and missing file extension for 03-ARCHIVE/images/)`
        );
      }
      cloned.media = resolved.mediaPath;
    }
    return cloned;
  });

  const order = {
    orderId: `${sanitizeSlug(batchId, 36)}-visual`,
    brand: queue.brand,
    locale,
    deliveryMonth: queue.month,
    mode: 'social-batch',
    items: compiledItems,
  };
  if (queue.division) order.division = queue.division;
  if (queue.visualBatchCode) order.batchCode = queue.visualBatchCode;
  if (queue.topicSlug) order.topicSlug = queue.topicSlug;
  return order;
}

export function dryCompileMotionOrders(queue, catalogIndex, tokens) {
  const reels = queue.motionReels ?? [];
  const locale = queue.locale || 'ar';
  const defaultDiv = queue.division || '';
  const contactDomain = `${queue.brand}.com`;

  return reels.map((reel) => {
    const div = reel.division || defaultDiv;
    const rlLocale = reel.locale || locale;
    const divPrefix = getDivisionPrefix(queue.brand, div);
    const resolvedPlates = (reel.visualPlates ?? []).map((p) => {
      const resolved = resolvePlateToMediaPath(p, catalogIndex);
      if (!resolved) {
        throw new Error(
          `Unknown visualPlate "${p}" in reel "${reel.code}" (not in media-catalog.json and missing file extension for 03-ARCHIVE/images/)`
        );
      }
      return resolved.mediaPath;
    });

    const audioBase = `${reel.code}${divPrefix ? `_${divPrefix}` : ''}_${reel.slug}.wav`;
    const simulatedDuration = 22.0;

    let scenes = [];
    let compiledCover = undefined;
    const isSignatureHybrid =
      Array.isArray(reel.signatureChapters) && reel.signatureChapters.length > 0;

    if (isSignatureHybrid) {
      const totalWeight = reel.signatureChapters.reduce(
        (acc, ch) => acc + (ch.weight || 1),
        0
      );
      let cursorSec = 0;
      const chapters = reel.signatureChapters.map((ch, idx) => {
        const dur =
          idx === reel.signatureChapters.length - 1
            ? Math.max(1.5, Number((simulatedDuration - cursorSec).toFixed(2)))
            : Math.max(
                1.5,
                Number((((ch.weight || 1) / totalWeight) * simulatedDuration).toFixed(2))
              );
        const startSec = Number(cursorSec.toFixed(2));
        const endSec = Number((cursorSec + dur).toFixed(2));
        cursorSec = endSec;

        let resolvedPlate = resolvedPlates[idx % Math.max(1, resolvedPlates.length)];
        if (ch.archivePlate) {
          const rp = resolvePlateToMediaPath(ch.archivePlate, catalogIndex);
          if (!rp) {
            throw new Error(
              `Unknown chapter archivePlate "${ch.archivePlate}" in reel "${reel.code}" chapter "${ch.id}"`
            );
          }
          resolvedPlate = rp.mediaPath;
        }

        const out = {
          id: ch.id,
          chapterNumber: ch.chapterNumber,
          surface: ch.surface,
          kind: ch.kind,
          startSec,
          endSec,
          runningHead: ch.runningHead,
          headline: ch.headline,
        };
        if (ch.tickIndex) out.tickIndex = ch.tickIndex;
        if (ch.transition) out.transition = ch.transition;
        if (ch.eyebrow) out.eyebrow = ch.eyebrow;
        if (ch.highlightText) out.highlightText = ch.highlightText;
        if (ch.subheadline) out.subheadline = ch.subheadline;
        if (ch.monocleStrip) out.monocleStrip = ch.monocleStrip;
        if (resolvedPlate) out.plate = resolvedPlate;
        if (ch.objectPosition) out.objectPosition = ch.objectPosition;
        if (typeof ch.panYOffset === 'number') out.panYOffset = ch.panYOffset;
        if (typeof ch.upperMeltStopPct === 'number') out.upperMeltStopPct = ch.upperMeltStopPct;
        if (typeof ch.lowerSolidStopPct === 'number') out.lowerSolidStopPct = ch.lowerSolidStopPct;
        if (typeof ch.lowerFadeStopPct === 'number') out.lowerFadeStopPct = ch.lowerFadeStopPct;
        if (typeof ch.warmDuskGlow === 'boolean') out.warmDuskGlow = ch.warmDuskGlow;
        if (ch.miniDiagram) {
          const ratio = ch.miniDiagram.revealAtRatio ?? 0.37;
          out.miniDiagram = {
            kind: ch.miniDiagram.kind,
            originLabel: ch.miniDiagram.originLabel,
            midLabel: ch.miniDiagram.midLabel,
            terminalLabel: ch.miniDiagram.terminalLabel,
            revealAtRatio: ratio,
            revealAtSec: Number((startSec + dur * ratio).toFixed(2)),
            ...(ch.miniDiagram.datumTag ? { datumTag: ch.miniDiagram.datumTag } : {}),
            ...(ch.miniDiagram.caption ? { caption: ch.miniDiagram.caption } : {}),
          };
        }
        if (ch.diagram) out.diagram = ch.diagram;
        if (Array.isArray(ch.protocolItems)) {
          out.protocolItems = ch.protocolItems.map((row) => ({
            text: row.text,
            verdict: row.verdict,
            ...(row.detail ? { detail: row.detail } : {}),
            ...(row.tag ? { tag: row.tag } : {}),
          }));
        }
        if (ch.legalEmblem) out.legalEmblem = ch.legalEmblem;
        if (ch.ctaPrompt) out.ctaPrompt = ch.ctaPrompt;
        if (ch.authorityLine) out.authorityLine = ch.authorityLine;
        if (ch.handleOrUrl) out.handleOrUrl = ch.handleOrUrl;
        if (ch.phoneOrSecondary) out.phoneOrSecondary = ch.phoneOrSecondary;
        return out;
      });

      const qaCheckpoints = chapters
        .flatMap((ch) => {
          const span = Math.max(1.2, ch.endSec - ch.startSec);
          return [
            {
              id: `${reel.code.toLowerCase()}-${ch.id}-b1`,
              atSecond: Number((ch.startSec + Math.max(0.35, span * 0.15)).toFixed(2)),
              label: `Ch ${ch.chapterNumber} Entry (${ch.surface})`,
            },
            {
              id: `${reel.code.toLowerCase()}-${ch.id}-b2`,
              atSecond: Number((ch.startSec + span * 0.5).toFixed(2)),
              label: `Ch ${ch.chapterNumber} Mid (${ch.surface})`,
            },
            {
              id: `${reel.code.toLowerCase()}-${ch.id}-b3`,
              atSecond: Number(
                Math.max(ch.startSec + 0.7, ch.endSec - Math.max(0.45, span * 0.14)).toFixed(2)
              ),
              label: `Ch ${ch.chapterNumber} Climax (${ch.surface})`,
            },
          ];
        })
        .slice(0, 24);

      const subBeatTimestampsSec = Array.from({ length: 24 }, (_, k) =>
        Number(((k / 24) * simulatedDuration).toFixed(3))
      );

      scenes = [
        {
          id: `${reel.code.toLowerCase()}-signature`,
          type: 'signature-hybrid-reel',
          durationInSeconds: simulatedDuration,
          reelCode: reel.code,
          totalChaptersLabel: `/ ${String(chapters.length).padStart(2, '0')}`,
          qaCheckpoints,
          subBeatTimestampsSec,
          chapters,
          foley: {
            enabled: true,
            foleyDb: -19,
          },
        },
      ];

      const coverSrc = reel.signatureCover;
      const firstHook = chapters[0];
      const coverPlate = coverSrc?.archivePlate
        ? resolvePlateToMediaPath(coverSrc.archivePlate, catalogIndex)?.mediaPath
        : firstHook.plate || resolvedPlates[0];
      if (coverSrc?.archivePlate && !coverPlate) {
        throw new Error(
          `Unknown signatureCover archivePlate "${coverSrc.archivePlate}" in reel "${reel.code}"`
        );
      }
      if (coverPlate) {
        compiledCover = {
          component: 'built-in:signature-cover',
          label: `[${reel.code}] 9:16 Editorial Cover`,
          props: {
            reelCode: reel.code,
            seriesLabel: coverSrc?.seriesLabel || '/ 2026',
            surface: coverSrc?.surface || 'dark',
            runningHead: coverSrc?.runningHead || firstHook.runningHead,
            ...(coverSrc?.eyebrow || firstHook.eyebrow
              ? { eyebrow: coverSrc?.eyebrow || firstHook.eyebrow }
              : {}),
            headline: coverSrc?.headline || firstHook.headline,
            ...(coverSrc?.highlightText || firstHook.highlightText
              ? { highlightText: coverSrc?.highlightText || firstHook.highlightText }
              : {}),
            ...(coverSrc?.monocleStrip || firstHook.monocleStrip
              ? { monocleStrip: coverSrc?.monocleStrip || firstHook.monocleStrip }
              : {}),
            plate: coverPlate,
            objectPosition: coverSrc?.objectPosition || firstHook.objectPosition || 'center 58%',
            ...(typeof (coverSrc?.panYOffset ?? firstHook.panYOffset) === 'number'
              ? { panYOffset: coverSrc?.panYOffset ?? firstHook.panYOffset }
              : {}),
            ...(typeof (coverSrc?.upperMeltStopPct ?? firstHook.upperMeltStopPct) === 'number'
              ? { upperMeltStopPct: coverSrc?.upperMeltStopPct ?? firstHook.upperMeltStopPct }
              : {}),
            ...(typeof (coverSrc?.lowerSolidStopPct ?? firstHook.lowerSolidStopPct) === 'number'
              ? { lowerSolidStopPct: coverSrc?.lowerSolidStopPct ?? firstHook.lowerSolidStopPct }
              : {}),
            ...(typeof (coverSrc?.lowerFadeStopPct ?? firstHook.lowerFadeStopPct) === 'number'
              ? { lowerFadeStopPct: coverSrc?.lowerFadeStopPct ?? firstHook.lowerFadeStopPct }
              : {}),
            ...(typeof (coverSrc?.warmDuskGlow ?? firstHook.warmDuskGlow) === 'boolean'
              ? { warmDuskGlow: coverSrc?.warmDuskGlow ?? firstHook.warmDuskGlow }
              : {}),
            ...(coverSrc?.authorityLine ? { authorityLine: coverSrc.authorityLine } : {}),
            ...(coverSrc?.handleOrUrl ? { handleOrUrl: coverSrc.handleOrUrl } : {}),
            ...(coverSrc?.phoneOrSecondary ? { phoneOrSecondary: coverSrc.phoneOrSecondary } : {}),
          },
        };
      }
    } else if (Array.isArray(reel.scenes) && reel.scenes.length > 0) {
      const totalWeight = reel.scenes.reduce((acc, sc) => acc + (sc.weight || 1), 0);
      scenes = reel.scenes.map((sc, idx) => {
        const dur = Number((((sc.weight || 1) / totalWeight) * simulatedDuration).toFixed(2));
        const plateMedia = sc.archivePlate
          ? resolvePlateToMediaPath(sc.archivePlate, catalogIndex)?.mediaPath
          : resolvedPlates[idx % resolvedPlates.length];
        if (sc.archivePlate && !plateMedia) {
          throw new Error(
            `Unknown scene archivePlate "${sc.archivePlate}" in reel "${reel.code}" scene "${sc.id}"`
          );
        }

        if (sc.type === 'hook-kinetic') {
          const out = {
            id: sc.id,
            type: 'hook-kinetic',
            durationInSeconds: Math.max(1.5, dur),
            headline: sc.headline,
          };
          if (sc.eyebrow) out.eyebrow = sc.eyebrow;
          if (sc.highlightText) out.highlightText = sc.highlightText;
          if (sc.subheadline) out.subheadline = sc.subheadline;
          if (sc.accentTag) out.accentTag = sc.accentTag;
          return out;
        }

        if (sc.type === 'checklist-verdict') {
          const out = {
            id: sc.id,
            type: 'checklist-verdict',
            durationInSeconds: Math.max(1.5, dur),
            headline: sc.headline,
            items:
              sc.checklistItems && sc.checklistItems.length >= 2
                ? sc.checklistItems
                : [
                    { text: sc.subheadline || sc.headline, verdict: 'check' },
                    { text: tokens.displayName || queue.brand, verdict: 'check' },
                  ],
          };
          if (sc.eyebrow) out.eyebrow = sc.eyebrow;
          if (sc.verdictSummary) out.verdictSummary = sc.verdictSummary;
          return out;
        }

        if (sc.type === 'cta-lockup') {
          const out = {
            id: sc.id,
            type: 'cta-lockup',
            durationInSeconds: Math.max(1.5, dur),
            headline: sc.headline,
            handleOrUrl: sc.handleOrUrl || contactDomain,
          };
          if (sc.eyebrow) out.eyebrow = sc.eyebrow;
          if (sc.subheadline) out.subheadline = sc.subheadline;
          if (sc.phoneOrSecondary) out.phoneOrSecondary = sc.phoneOrSecondary;
          if (sc.note) out.note = sc.note;
          return out;
        }

        const out = {
          id: sc.id,
          type: 'broll-editorial',
          durationInSeconds: Math.max(1.5, dur),
          headline: sc.headline,
        };
        if (plateMedia) out.media = plateMedia;
        if (sc.kicker || sc.eyebrow) out.kicker = sc.kicker || sc.eyebrow;
        if (sc.caption || sc.subheadline) out.caption = sc.caption || sc.subheadline;
        if (sc.creditOrLocation) out.creditOrLocation = sc.creditOrLocation;
        return out;
      });
    } else {
      const perPlate = Number((simulatedDuration / resolvedPlates.length).toFixed(2));
      scenes = resolvedPlates.map((mediaPath, idx) => ({
        id: `${reel.code.toLowerCase()}-scene-${idx + 1}`,
        type: 'broll-editorial',
        durationInSeconds: Math.max(1.5, perPlate),
        media: mediaPath,
        headline: idx === 0 ? reel.title : `${tokens.displayName || queue.brand} • ${reel.code}`,
      }));
    }

    const cueCount = reel.captions.length;
    const sliceMs = Math.floor((simulatedDuration * 1000) / cueCount);
    const captions = reel.captions.map((cue, idx) => {
      const text = typeof cue === 'string' ? cue : cue.text;
      const entry = {
        text,
        startMs: idx * sliceMs,
        endMs: (idx + 1) * sliceMs,
      };
      if (typeof cue === 'object' && cue.highlight) {
        entry.highlight = cue.highlight;
      }
      return entry;
    });

    const motionOrder = {
      orderId: reel.id,
      mode: 'single-reel',
      brand: queue.brand,
      locale: rlLocale,
      deliveryMonth: queue.month,
      batchCode: reel.code,
      topicSlug: sanitizeSlug(reel.slug, 12),
      fps: 60,
      width: 1080,
      height: 1920,
      themeVariant: reel.themeVariant || 'dark',
      theme: reel.theme || 'dark',
      title: reel.title,
      caption: reel.socialCaption,
      platforms: reel.platforms || ['instagram', 'tiktok', 'facebook', 'linkedin'],
      ...(compiledCover ? { cover: compiledCover } : {}),
      audio: {
        ...(isSignatureHybrid
          ? {
              bgm: {
                src: 'sfx/executive_ambient_bgm.wav',
                baseVolume: 1.0,
                duckingDb: -19.0,
                fadeInSec: 0.6,
                fadeOutSec: 1.0,
              },
            }
          : {}),
        voiceover: {
          src: `audio/${audioBase}`,
        },
      },
      captions,
      scenes,
    };
    if (div) motionOrder.division = div;
    if (reel.suggestedSlot) motionOrder.suggestedSlot = reel.suggestedSlot;
    return motionOrder;
  });
}

export function expandQueueDocument(doc) {
  if (doc && Array.isArray(doc.queues)) {
    return doc.queues.map((entry) => ({
      schemaVersion: entry.schemaVersion || doc.schemaVersion || '4.0',
      date: entry.date || doc.date,
      month: entry.month || doc.month,
      ...entry,
    }));
  }
  return [doc];
}

async function validateSingleQueueEntry(
  queue,
  { ajv, tokensSchema, validateVisual, validateMotion }
) {
  if (!queue.date.startsWith(`${queue.month}-`)) {
    throw new Error(`Queue date "${queue.date}" does not belong to month "${queue.month}"`);
  }

  const brandsRoot = process.env.STUDIO_BRANDS_DIR?.trim()
    ? path.resolve(REPO_ROOT, process.env.STUDIO_BRANDS_DIR.trim())
    : path.join(REPO_ROOT, 'brands');
  const brandDir = path.join(brandsRoot, queue.brand);
  const tokensPath = path.join(brandDir, 'tokens.json');
  if (!(await fileExists(tokensPath))) {
    throw new Error(`Brand "${queue.brand}" not found at ${tokensPath}`);
  }
  const tokens = await readJson(tokensPath);
  const validateTokens = ajv.compile(tokensSchema);
  if (!validateTokens(tokens)) {
    throw new Error(
      `Brand tokens validation failed for "${queue.brand}":\n${ajv.errorsText(validateTokens.errors, { separator: '\n' })}`
    );
  }

  const locale = queue.locale || tokens.defaultLocale || 'ar';
  if (!tokens.supportedLocales.includes(locale)) {
    throw new Error(`Locale "${locale}" is not supported by brand "${queue.brand}"`);
  }

  let resolvedLogo = tokens.glossary?.[locale]?.logo;
  if (queue.division) {
    const divObj = tokens.divisions?.[queue.division];
    if (!divObj) {
      throw new Error(`Division "${queue.division}" not found in brand "${queue.brand}"`);
    }
    resolvedLogo = divObj.glossary?.[locale]?.logo || resolvedLogo;
  }
  if (!resolvedLogo) {
    throw new Error(`Missing logo mapping for brand="${queue.brand}" locale="${locale}"`);
  }
  const absLogoPath = path.join(brandDir, resolvedLogo);
  if (!(await fileExists(absLogoPath))) {
    throw new Error(`Brand SVG logo missing: ${absLogoPath}`);
  }
  await assertCleanVectorSvg(absLogoPath);

  const seenVisualIds = new Set();
  for (const item of queue.visualBatch ?? []) {
    if (seenVisualIds.has(item.id)) {
      throw new Error(`Duplicate visualBatch item id "${item.id}"`);
    }
    seenVisualIds.add(item.id);
  }

  const seenReelIds = new Set();
  const seenReelCodes = new Set();
  const ALLOWED_TTS_SET = new Set(ALLOWED_TTS_MODELS);
  for (const reel of queue.motionReels ?? []) {
    if (seenReelIds.has(reel.id)) {
      throw new Error(`Duplicate motionReels id "${reel.id}"`);
    }
    if (seenReelCodes.has(reel.code)) {
      throw new Error(`Duplicate motionReels code "${reel.code}"`);
    }
    const effectiveTtsModel = reel.ttsModel || DEFAULT_TTS_MODEL;
    if (BANNED_TTS_RE.test(effectiveTtsModel) || !ALLOWED_TTS_SET.has(effectiveTtsModel)) {
      throw new Error(
        `Unsupported or deprecated ttsModel "${effectiveTtsModel}" in reel "${reel.code}" (allowed: ${ALLOWED_TTS_MODELS.join(', ')})`
      );
    }
    seenReelIds.add(reel.id);
    seenReelCodes.add(reel.code);
  }

  // Dynamic Brand Compliance Gate loaded from hydrated brands/<brand>/brand-meta.json
  const rawRules = loadBrandMetaSync(queue.brand).complianceRules || [];
  const activeRules = rawRules
    .filter((r) => r?.pattern && (!r.division || r.division === queue.division))
    .map((r) => ({
      re: new RegExp(r.pattern, r.flags || 'iu'),
      reason: r.reason || 'Brand compliance rule violation',
    }));
  if (activeRules.length > 0) {
    const strings = collectAllStrings(queue);
    for (const { path: fieldPath, text } of strings) {
      for (const rule of activeRules) {
        if (rule.re.test(text)) {
          throw new Error(`Brand Compliance Gate failed at ${fieldPath}: ${rule.reason}`);
        }
      }
    }
  }

  const catalogPath = path.join(brandDir, 'media-catalog.json');
  const catalogIndex = new Map();
  if (await fileExists(catalogPath)) {
    const catalog = await readJson(catalogPath);
    for (const plate of catalog.plates ?? []) {
      if (plate.id && plate.baseName) catalogIndex.set(plate.id, plate.baseName);
      if (plate.baseName) catalogIndex.set(plate.baseName, plate.baseName);
    }
  }

  const compiledVisual = dryCompileVisualOrder(queue, catalogIndex);
  if (compiledVisual && !validateVisual(compiledVisual)) {
    throw new Error(
      `Compiled VisualOrder failed visual.schema.json:\n${ajv.errorsText(validateVisual.errors, { separator: '\n' })}`
    );
  }

  const compiledMotions = dryCompileMotionOrders(queue, catalogIndex, tokens);
  for (const mo of compiledMotions) {
    if (!validateMotion(mo)) {
      throw new Error(
        `Compiled MotionOrder (${mo.batchCode}) failed motion.schema.json:\n${ajv.errorsText(validateMotion.errors, { separator: '\n' })}`
      );
    }
  }

  return {
    date: queue.date,
    brand: queue.brand,
    division: queue.division || 'default',
    month: queue.month,
    visualCount: (queue.visualBatch ?? []).length,
    reelCount: (queue.motionReels ?? []).length,
    catalogPlatesLoaded: catalogIndex.size,
    compiledVisual,
    compiledMotions,
  };
}

export async function validateDailyQueueFile(targetFile, { queueIndex = null } = {}) {
  const absTarget = path.resolve(process.cwd(), targetFile);
  if (!(await fileExists(absTarget))) {
    throw new Error(`Daily queue file not found: ${absTarget}`);
  }

  const ajv = createAjv();
  const [rawDoc, queueSchema, tokensSchema, visualSchema, motionSchema] = await Promise.all([
    readJson(absTarget),
    readJson(path.join(REPO_ROOT, 'schemas', 'daily-queue.schema.json')),
    readJson(path.join(REPO_ROOT, 'schemas', 'brand-tokens.schema.json')),
    readJson(path.join(REPO_ROOT, 'schemas', 'visual.schema.json')),
    readJson(path.join(REPO_ROOT, 'schemas', 'motion.schema.json')),
  ]);

  // Explicit pre-check for banned deprecated Gemini 2.5 preview TTS models across raw payload
  for (const { path: fieldPath, text } of collectAllStrings(rawDoc)) {
    if (fieldPath.endsWith('.ttsModel') && BANNED_TTS_RE.test(text)) {
      throw new Error(
        `Deprecated ttsModel "${text}" at ${fieldPath} is permanently banned (use ${ALLOWED_TTS_MODELS.join(' or ')})`
      );
    }
  }

  const validateQueue = ajv.compile(queueSchema);
  if (!validateQueue(rawDoc)) {
    throw new Error(
      `Daily queue schema validation failed:\n${ajv.errorsText(validateQueue.errors, { separator: '\n' })}`
    );
  }

  const entries = expandQueueDocument(rawDoc);
  const selectedEntries =
    queueIndex !== null && queueIndex !== undefined
      ? [entries[Number(queueIndex)]]
      : entries;
  if (selectedEntries.some((x) => !x)) {
    throw new Error(`Invalid queueIndex=${queueIndex} (total queues=${entries.length})`);
  }

  const validateVisual = ajv.compile(visualSchema);
  const validateMotion = ajv.compile(motionSchema);
  const results = [];
  for (const entry of selectedEntries) {
    results.push(
      await validateSingleQueueEntry(entry, {
        ajv,
        tokensSchema,
        validateVisual,
        validateMotion,
      })
    );
  }

  const first = results[0];
  return {
    file: absTarget,
    date: first.date,
    brand: first.brand,
    division: first.division,
    month: first.month,
    visualCount: results.reduce((sum, r) => sum + r.visualCount, 0),
    reelCount: results.reduce((sum, r) => sum + r.reelCount, 0),
    catalogPlatesLoaded: first.catalogPlatesLoaded,
    queueCount: results.length,
    queues: results,
  };
}

async function main() {
  const { mkdir, writeFile } = await import('node:fs/promises');
  const { args, positional } = parseCliArgs();
  const target = positional[0] || args.file;
  if (!target || typeof target !== 'string') {
    throw new Error(
      'Usage: pnpm queue:validate <path/to/daily-YYYY-MM-DD.json> [--queue-index=0] [--emit-visual-order=orders/active/visual/order.json]'
    );
  }

  const queueIndex =
    args['queue-index'] !== undefined && args['queue-index'] !== true
      ? Number(args['queue-index'])
      : null;
  const summary = await validateDailyQueueFile(target, { queueIndex });

  if (typeof args['emit-visual-order'] === 'string' && args['emit-visual-order'].trim()) {
    const outPath = path.resolve(process.cwd(), args['emit-visual-order'].trim());
    const targetVisual = summary.queues[0]?.compiledVisual;
    if (!targetVisual) {
      throw new Error('Selected queue entry contains zero visualBatch items to emit.');
    }
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, `${JSON.stringify(targetVisual, null, 2)}\n`, 'utf8');
    console.log(`[queue:compile-visual] OK items=${targetVisual.items.length}`);
    return;
  }

  console.log(
    `[queue:validate] PASS date=${summary.date} queues=${summary.queueCount} visuals=${summary.visualCount} reels=${summary.reelCount}`
  );
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[queue:validate] FAIL: ${err.message}`);
    process.exit(1);
  });
}
