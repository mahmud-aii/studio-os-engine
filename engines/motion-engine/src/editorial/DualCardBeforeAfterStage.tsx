import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { Direction, ResolvedMotionBrand } from '../types.js';
import {
  ARCHIVAL_PAPER,
  SOVEREIGN_NAVY,
  createSeededRandom,
  lerp,
  resolveEditorialSpring,
  type EditorialPhysicsTier,
} from './editorial-physics.js';
import {
  hexToRgba,
  resolveEditorialFonts,
  resolveEditorialPalette,
  type EditorialResolvedFonts,
} from './editorial-tokens.js';

/**
 * DualCardBeforeAfterStage (بطاقتا قبل وبعد مع جسر متجهي وقلب ثلاثي الأبعاد)
 * Compact muted BEFORE card rendered with deterministic seeded hand-sketched SVG
 * wireframe strokes (pure SVG rough-sketch generator using createSeededRandom —
 * zero external non-deterministic deps), connected via an RTL-aware animated
 * vector bridge arrow into an upscaled full-fidelity AFTER hero container
 * executing a crisp 3D `rotateY` card-flip.
 */

export type DualCardStageSurface = 'paper' | 'charcoal';

export interface AfterCardFlipState {
  flipProgress: number;
  rawRotateYDeg: number;
  renderedRotateYDeg: number;
  showingBackFace: boolean;
  sheenOpacity: number;
  elevation: number;
}

export interface DualCardBeforeAfterStageProps {
  stageKicker?: string;
  stageHeadline?: string;
  beforeTag?: string;
  beforeTitle?: string;
  beforeItems?: string[];
  beforeMetric?: string;
  bridgeLabel?: string;
  afterTag?: string;
  afterTitle?: string;
  afterMetric?: string;
  afterMetricLabel?: string;
  afterItems?: Array<{
    title: string;
    badge?: string;
  }>;
  /** Optional custom React node rendered inside the full-fidelity AFTER front face. */
  afterContent?: React.ReactNode;
  /** Optional custom React node rendered inside the compact BEFORE card body. */
  beforeContent?: React.ReactNode;
  surface?: DualCardStageSurface;
  physics?: EditorialPhysicsTier;
  startFrame?: number;
  /** Local frame at which the AFTER hero card begins its 180deg 3D rotateY flip. */
  flipStartFrame?: number;
  flipDurationInFrames?: number;
  /** Fixed integer seed for deterministic hand-sketched SVG wireframe strokes. */
  seed?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

const CANVAS_W = 1080;
const BEFORE_W = 668;
const BEFORE_H = 392;
const BEFORE_TOP = 266;
const AFTER_W = 936;
const AFTER_H = 924;
const AFTER_LEFT = 72;
const AFTER_TOP = 836;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Pure deterministic double-pass hand-sketched SVG line generator using fixed
 * integer seed from `editorial-physics.ts` (zero external rough-sketch deps).
 */
export function buildSeededSketchLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  roughness = 1.75
): string {
  const rand = createSeededRandom(seed);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const ux = dx / len;
  const uy = dy / len;

  const passes: string[] = [];
  for (let pass = 0; pass < 2; pass += 1) {
    const scale = pass === 0 ? roughness : roughness * 0.72;
    const overStart = (1.2 + rand() * 2.4) * (pass === 0 ? 1 : -0.4);
    const overEnd = (1.2 + rand() * 2.4) * (pass === 0 ? 1 : 0.5);

    const sx = x1 - ux * overStart + nx * (rand() - 0.5) * scale * 1.4;
    const sy = y1 - uy * overStart + ny * (rand() - 0.5) * scale * 1.4;
    const ex = x2 + ux * overEnd + nx * (rand() - 0.5) * scale * 1.4;
    const ey = y2 + uy * overEnd + ny * (rand() - 0.5) * scale * 1.4;

    const bow1 = (rand() - 0.5) * scale * Math.min(5.2, len * 0.025);
    const bow2 = (rand() - 0.5) * scale * Math.min(5.2, len * 0.025);

    const c1x = lerp(sx, ex, 0.32) + nx * bow1;
    const c1y = lerp(sy, ey, 0.32) + ny * bow1;
    const c2x = lerp(sx, ex, 0.68) + nx * bow2;
    const c2y = lerp(sy, ey, 0.68) + ny * bow2;

    passes.push(
      `M ${sx.toFixed(2)} ${sy.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${ex.toFixed(2)} ${ey.toFixed(2)}`
    );
  }
  return passes.join(' ');
}

/** Deterministic hand-sketched SVG wireframe rectangle (4 overshot double-pass edges). */
export function buildSeededSketchRect(
  x: number,
  y: number,
  width: number,
  height: number,
  seed: number,
  roughness = 1.75
): string {
  return [
    buildSeededSketchLine(x, y, x + width, y, seed + 11, roughness),
    buildSeededSketchLine(x + width, y, x + width, y + height, seed + 29, roughness),
    buildSeededSketchLine(x + width, y + height, x, y + height, seed + 47, roughness),
    buildSeededSketchLine(x, y + height, x, y, seed + 71, roughness),
  ].join(' ');
}

/** Deterministic hand-sketched diagonal hachure strokes inside a bounding box. */
export function buildSeededSketchHatch(
  x: number,
  y: number,
  width: number,
  height: number,
  seed: number,
  step = 18
): string {
  const paths: string[] = [];
  const total = width + height;
  let idx = 0;
  for (let d = step; d < total; d += step) {
    const sx = d <= width ? x + d : x + width;
    const sy = d <= width ? y : y + (d - width);
    const ex = d <= height ? x : x + (d - height);
    const ey = d <= height ? y + d : y + height;
    paths.push(buildSeededSketchLine(sx, sy, ex, ey, seed + idx * 17, 0.9));
    idx += 1;
  }
  return paths.join(' ');
}

/** Deterministic double-loop hand-sketched circle/oval path. */
export function buildSeededSketchCircle(
  cx: number,
  cy: number,
  radius: number,
  seed: number,
  roughness = 1.5
): string {
  const rand = createSeededRandom(seed);
  const steps = 12;
  const loops: string[] = [];
  for (let loop = 0; loop < 2; loop += 1) {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i += 1) {
      const theta = (i / steps) * Math.PI * 2 + loop * 0.28;
      const jitter = (rand() - 0.5) * 2 * roughness * (loop === 0 ? 1 : 0.75);
      const r = radius + jitter;
      pts.push({
        x: cx + Math.cos(theta) * r,
        y: cy + Math.sin(theta) * r,
      });
    }
    const cmds = [`M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`];
    for (let i = 1; i < pts.length; i += 1) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const mx = ((prev.x + curr.x) / 2).toFixed(2);
      const my = ((prev.y + curr.y) / 2).toFixed(2);
      cmds.push(`Q ${prev.x.toFixed(2)} ${prev.y.toFixed(2)} ${mx} ${my}`);
    }
    loops.push(cmds.join(' '));
  }
  return loops.join(' ');
}

export function computeAfterCardFlipState(params: {
  frame: number;
  fps: number;
  startFrame?: number;
  flipStartFrame?: number;
  flipDurationInFrames?: number;
  direction?: Direction;
  physics?: EditorialPhysicsTier;
}): AfterCardFlipState {
  const {
    frame,
    fps,
    startFrame = 0,
    flipStartFrame = 34,
    flipDurationInFrames = 44,
    direction = 'rtl',
    physics = 'institutional',
  } = params;

  const local = frame - startFrame;
  const isRtl = direction === 'rtl';
  const flipProgress =
    local < flipStartFrame
      ? 0
      : spring({
          frame: local - flipStartFrame,
          fps,
          config: resolveEditorialSpring(physics),
          durationInFrames: Math.max(1, flipDurationInFrames),
        });

  // Full 180deg physical card flip mirrored for RTL vs LTR reading direction
  const startAngle = isRtl ? 180 : -180;
  const rawRotateYDeg = (1 - flipProgress) * startAngle;
  const showingBackFace = Math.abs(rawRotateYDeg) > 90;
  const renderedRotateYDeg = showingBackFace
    ? rawRotateYDeg - startAngle
    : rawRotateYDeg;

  const rad = (Math.abs(renderedRotateYDeg) * Math.PI) / 180;
  const elevation = Math.sin((clamp01(flipProgress) * Math.PI));
  const sheenOpacity = Number((Math.sin(rad) * 0.42).toFixed(3));

  return {
    flipProgress,
    rawRotateYDeg,
    renderedRotateYDeg,
    showingBackFace,
    sheenOpacity,
    elevation,
  };
}

interface CubicPoint {
  x: number;
  y: number;
}

function evalCubicBezier(
  p0: CubicPoint,
  p1: CubicPoint,
  p2: CubicPoint,
  p3: CubicPoint,
  t: number
): { point: CubicPoint; angleDeg: number } {
  const u = clamp01(t);
  const inv = 1 - u;
  const x =
    inv * inv * inv * p0.x +
    3 * inv * inv * u * p1.x +
    3 * inv * u * u * p2.x +
    u * u * u * p3.x;
  const y =
    inv * inv * inv * p0.y +
    3 * inv * inv * u * p1.y +
    3 * inv * u * u * p2.y +
    u * u * u * p3.y;

  const dx =
    3 * inv * inv * (p1.x - p0.x) +
    6 * inv * u * (p2.x - p1.x) +
    3 * u * u * (p3.x - p2.x);
  const dy =
    3 * inv * inv * (p1.y - p0.y) +
    6 * inv * u * (p2.y - p1.y) +
    3 * u * u * (p3.y - p2.y);

  return {
    point: { x, y },
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

const BlueprintCardBack: React.FC<{
  width: number;
  height: number;
  seed: number;
  accent: string;
  fonts: EditorialResolvedFonts;
  direction: Direction;
  isDarkStage: boolean;
}> = ({ width, height, seed, accent, fonts, direction, isDarkStage }) => {
  const bg = isDarkStage ? '#141B24' : '#EAE4D6';
  const stroke = isDarkStage ? 'rgba(245, 241, 230, 0.34)' : hexToRgba(SOVEREIGN_NAVY, 0.34);
  const outerSketch = buildSeededSketchRect(18, 18, width - 36, height - 36, seed + 301, 1.8);
  const innerCircle = buildSeededSketchCircle(width / 2, height / 2, 196, seed + 409, 1.9);
  const crossA = buildSeededSketchLine(56, 56, width - 56, height - 56, seed + 503, 1.4);
  const crossB = buildSeededSketchLine(width - 56, 56, 56, height - 56, seed + 607, 1.4);

  return (
    <div
      dir={direction}
      style={{
        width,
        height,
        borderRadius: 32,
        backgroundColor: bg,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <path d={outerSketch} fill="none" stroke={stroke} strokeWidth={2} />
        <path d={crossA} fill="none" stroke={stroke} strokeWidth={1.2} strokeDasharray="8 10" />
        <path d={crossB} fill="none" stroke={stroke} strokeWidth={1.2} strokeDasharray="8 10" />
        <path d={innerCircle} fill="none" stroke={accent} strokeWidth={2.5} />
      </svg>
      <div
        style={{
          padding: '16px 32px',
          borderRadius: 999,
          backgroundColor: isDarkStage ? '#0F1316' : ARCHIVAL_PAPER,
          border: `2px solid ${accent}`,
          fontFamily: fonts.mono,
          fontSize: 22,
          fontWeight: 800,
          color: isDarkStage ? ARCHIVAL_PAPER : SOVEREIGN_NAVY,
        }}
      >
        <bdi dir="ltr" style={{ letterSpacing: '0px' }}>
          {direction === 'rtl' ? 'WIREFRAME -> VERIFIED' : 'DRAFT -> PRODUCTION'}
        </bdi>
      </div>
    </div>
  );
};

export const DualCardBeforeAfterStage: React.FC<DualCardBeforeAfterStageProps> = ({
  stageKicker,
  stageHeadline,
  beforeTag,
  beforeTitle,
  beforeItems,
  beforeMetric,
  bridgeLabel,
  afterTag,
  afterTitle,
  afterMetric = '99.4%',
  afterMetricLabel,
  afterItems,
  afterContent,
  beforeContent,
  surface = 'paper',
  physics = 'institutional',
  startFrame = 0,
  flipStartFrame = 34,
  flipDurationInFrames = 44,
  seed = 31,
  brand,
  accentColor,
  zIndex = 20,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const direction = palette.direction;
  const isRtl = direction === 'rtl';
  const accent = accentColor ?? palette.accent;
  const config = resolveEditorialSpring(physics);
  const isDarkStage = surface === 'charcoal';

  const stageBg = isDarkStage ? '#0F1316' : ARCHIVAL_PAPER;
  const stageInk = isDarkStage ? ARCHIVAL_PAPER : SOVEREIGN_NAVY;
  const stageMuted = isDarkStage
    ? hexToRgba(ARCHIVAL_PAPER, 0.62)
    : hexToRgba(SOVEREIGN_NAVY, 0.62);

  const resolvedKicker =
    stageKicker ?? (isRtl ? 'تحوّل البنية · قبل ← بعد' : 'BEFORE → AFTER · ARCHITECTURE');
  const resolvedHeadline =
    stageHeadline ??
    (isRtl ? 'من مسودات يدوية إلى نظام تشغيلي معتمد' : 'From rough manual drafts to an audited system');
  const resolvedBeforeTag = beforeTag ?? (isRtl ? 'قبل · مسودة يدوية' : 'BEFORE · ROUGH DRAFT');
  const resolvedBeforeTitle =
    beforeTitle ?? (isRtl ? 'متابعة متفرقة بلا معيار موحد' : 'Fragmented manual tracking');
  const resolvedBeforeItems =
    beforeItems ??
    (isRtl
      ? ['جداول متضاربة وموافقات متأخرة', 'مراجعة يدوية عرضة للخطأ', 'غياب سجل التدقيق الموحد']
      : ['Conflicting sheets & delayed sign-off', 'Error-prone manual handoffs', 'No unified audit trail']);
  const resolvedBeforeMetric = beforeMetric ?? (isRtl ? '~4.5d تأخير' : '~4.5d lag');
  const resolvedBridgeLabel = bridgeLabel ?? (isRtl ? 'أتمتة معيارية' : 'SYSTEM UPGRADE');
  const resolvedAfterTag = afterTag ?? (isRtl ? 'بعد التحوّل · معتمد' : 'AFTER · VERIFIED');
  const resolvedAfterTitle =
    afterTitle ??
    (isRtl ? 'منصة تنفيذ وتوثيق فورية عالية الدقة' : 'Full-fidelity automated execution hub');
  const resolvedAfterMetricLabel =
    afterMetricLabel ??
    (isRtl ? 'دقة امتثال وتسليم في الوقت المحدد' : 'On-time audited delivery precision');
  const resolvedAfterItems =
    afterItems ??
    (isRtl
      ? [
          { title: 'مصدر موحد للحقيقة مع تدقيق آلي فوري', badge: '100% Sync' },
          { title: 'اعتماد وتوجيه المسارات خلال أقل من 24h', badge: '< 24h SLA' },
          { title: 'لوحة مؤشرات تنفيذية جاهزة للقرار', badge: 'AA Verified' },
        ]
      : [
          { title: 'Single source of truth with live validation', badge: '100% Sync' },
          { title: 'Automated routing & sign-off under 24h', badge: '< 24h SLA' },
          { title: 'Executive-ready telemetry & audit ledger', badge: 'AA Verified' },
        ]);

  const local = Math.max(0, frame - startFrame);
  const headerIn = spring({ frame: local, fps, config });
  const beforeIn = spring({ frame: local - 4, fps, config });
  const sketchDraw = interpolate(local, [2, 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const bridgeProgress = clamp01(
    spring({
      frame: local - 18,
      fps,
      config,
      durationInFrames: 30,
    })
  );

  const flip = computeAfterCardFlipState({
    frame,
    fps,
    startFrame,
    flipStartFrame,
    flipDurationInFrames,
    direction,
    physics,
  });

  const afterPresence = clamp01(
    spring({
      frame: local - 14,
      fps,
      config,
    })
  );

  // Compact BEFORE card sits at inline-start (right in RTL, left in LTR)
  const beforeLeft = isRtl ? CANVAS_W - 72 - BEFORE_W : 72;

  // Deterministic hand-sketched SVG wireframe paths for BEFORE card
  const sketchInk = isDarkStage ? '#8E939B' : '#58554E';
  const sketchFaint = isDarkStage ? 'rgba(142, 147, 155, 0.34)' : 'rgba(88, 85, 78, 0.32)';
  const beforeCardBg = isDarkStage ? '#171B20' : '#E6E1D5';

  const outerSketchPath = buildSeededSketchRect(0, 0, BEFORE_W, BEFORE_H, seed, 2.0);
  const thumbBoxSketch = buildSeededSketchRect(
    isRtl ? 28 : BEFORE_W - 168,
    26,
    140,
    92,
    seed + 101,
    1.5
  );
  const thumbHatchPath = buildSeededSketchHatch(
    isRtl ? 28 : BEFORE_W - 168,
    26,
    140,
    92,
    seed + 131,
    16
  );
  const warnCirclePath = buildSeededSketchCircle(
    isRtl ? 98 : BEFORE_W - 98,
    72,
    24,
    seed + 163,
    1.4
  );
  const dividerSketch = buildSeededSketchLine(28, 142, BEFORE_W - 28, 142, seed + 191, 1.4);

  // RTL-aware animated vector bridge arrow geometry (sweeps through open inline-end corridor)
  const mapX = (ltrX: number): number => (isRtl ? CANVAS_W - ltrX : ltrX);
  const p0: CubicPoint = { x: mapX(72 + BEFORE_W + 14), y: BEFORE_TOP + BEFORE_H * 0.52 };
  const p1: CubicPoint = { x: mapX(926), y: BEFORE_TOP + BEFORE_H * 0.52 };
  const p2: CubicPoint = { x: mapX(926), y: AFTER_TOP - 102 };
  const p3: CubicPoint = { x: mapX(756), y: AFTER_TOP - 14 };

  const bridgePathD = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;
  const tipState = evalCubicBezier(p0, p1, p2, p3, Math.max(0.02, bridgeProgress));
  const pillAnchor = evalCubicBezier(p0, p1, p2, p3, 0.48).point;
  const pillLeft = Math.min(CANVAS_W - 72 - 188, Math.max(72, pillAnchor.x - 94));

  // Gauge arc in AFTER hero card
  const afterContentReveal = clamp01((flip.flipProgress - 0.45) / 0.55);
  const gaugeCirc = 2 * Math.PI * 52;

  return (
    <AbsoluteFill
      dir={direction}
      data-editorial-stage="dual-card-before-after"
      data-editorial-surface={surface}
      style={{
        zIndex,
        backgroundColor: stageBg,
        color: stageInk,
        overflow: 'hidden',
      }}
    >
      {/* Top editorial stage header */}
      <div
        dir={direction}
        style={{
          position: 'absolute',
          top: 82,
          left: 72,
          right: 72,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          opacity: clamp01(headerIn),
          transform: `translateY(${((1 - clamp01(headerIn)) * -18).toFixed(2)}px)`,
        }}
      >
        <div
          style={{
            fontFamily: isRtl ? fonts.heading : fonts.mono,
            fontSize: 19,
            fontWeight: 700,
            color: accent,
            letterSpacing: isRtl ? '0px' : '0.03em',
            alignSelf: 'flex-start',
          }}
        >
          <BidiText text={resolvedKicker} direction={direction} />
        </div>
        <div
          style={{
            fontFamily: fonts.cairoDisplay,
            fontSize: 44,
            fontWeight: 900,
            lineHeight: 1.24,
            color: stageInk,
            letterSpacing: fonts.letterSpacing,
          }}
        >
          <BidiText text={resolvedHeadline} direction={direction} />
        </div>
      </div>

      {/* CARD 1: Compact Muted BEFORE Card with deterministic hand-sketched SVG wireframe */}
      <div
        data-dual-card="before-sketch"
        dir={direction}
        style={{
          position: 'absolute',
          left: beforeLeft,
          top: BEFORE_TOP,
          width: BEFORE_W,
          height: BEFORE_H,
          backgroundColor: beforeCardBg,
          opacity: clamp01(beforeIn),
          transform: `translateY(${((1 - clamp01(beforeIn)) * 24).toFixed(2)}px) rotate(${(isRtl ? 0.65 : -0.65).toFixed(2)}deg)`,
        }}
      >
        {beforeContent ?? (
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              padding: '26px 32px',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            {/* Top compact sketch header */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                maxWidth: BEFORE_W - 216,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: 19,
                    fontWeight: 800,
                    color: sketchInk,
                    letterSpacing: fonts.letterSpacing,
                  }}
                >
                  <BidiText text={resolvedBeforeTag} direction={direction} />
                </span>
                <span
                  style={{
                    padding: '2px 10px',
                    border: `1px dashed ${sketchInk}`,
                    fontFamily: isRtl ? fonts.body : fonts.mono,
                    fontSize: 15,
                    fontWeight: 600,
                    color: sketchInk,
                    letterSpacing: '0px',
                  }}
                >
                  <BidiText text={resolvedBeforeMetric} direction={direction} />
                </span>
              </div>
              <div
                style={{
                  fontFamily: fonts.heading,
                  fontSize: 30,
                  fontWeight: 800,
                  lineHeight: 1.28,
                  color: isDarkStage ? '#AEB4BC' : '#3F3D38',
                  letterSpacing: fonts.letterSpacing,
                }}
              >
                <BidiText text={resolvedBeforeTitle} direction={direction} />
              </div>
            </div>

            {/* Muted pain-point rows with hand-sketched checkboxes & strikethrough strokes */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
                paddingTop: 18,
              }}
            >
              {resolvedBeforeItems.slice(0, 3).map((item, idx) => {
                const boxSketch = buildSeededSketchRect(0, 2, 24, 24, seed + 220 + idx * 19, 1.3);
                const strikeSketch = buildSeededSketchLine(
                  0,
                  15,
                  320,
                  14,
                  seed + 260 + idx * 23,
                  1.2
                );
                return (
                  <div
                    key={`before-row-${idx}`}
                    style={{
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 16,
                    }}
                  >
                    <svg width={28} height={28} style={{ overflow: 'visible', flexShrink: 0 }}>
                      <path d={boxSketch} fill="none" stroke={sketchInk} strokeWidth={1.6} />
                      <path
                        d={buildSeededSketchLine(5, 6, 19, 21, seed + 280 + idx, 1.1)}
                        fill="none"
                        stroke={sketchInk}
                        strokeWidth={1.5}
                      />
                    </svg>
                    <div style={{ position: 'relative', display: 'inline-block' }}>
                      <span
                        style={{
                          fontFamily: fonts.body,
                          fontSize: 25,
                          color: isDarkStage ? '#9CA3AF' : '#535049',
                          letterSpacing: fonts.letterSpacing,
                        }}
                      >
                        <BidiText text={item} direction={direction} />
                      </span>
                      {idx % 2 === 0 ? (
                        <svg
                          viewBox="0 0 320 28"
                          preserveAspectRatio="none"
                          style={{
                            position: 'absolute',
                            top: 3,
                            left: -4,
                            width: 'calc(100% + 8px)',
                            height: 28,
                            overflow: 'visible',
                            pointerEvents: 'none',
                          }}
                        >
                          <path
                            d={strikeSketch}
                            fill="none"
                            stroke={sketchInk}
                            strokeWidth={1.4}
                            vectorEffect="non-scaling-stroke"
                            opacity={0.74 * sketchDraw}
                          />
                        </svg>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Deterministic seeded hand-sketched SVG wireframe overlay */}
        <svg
          width={BEFORE_W}
          height={BEFORE_H}
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'visible',
            pointerEvents: 'none',
          }}
        >
          <path d={thumbHatchPath} fill="none" stroke={sketchFaint} strokeWidth={1.1} />
          <path
            d={thumbBoxSketch}
            fill="none"
            stroke={sketchInk}
            strokeWidth={1.6}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - sketchDraw}
          />
          <path d={warnCirclePath} fill="none" stroke={sketchInk} strokeWidth={1.7} />
          <path d={dividerSketch} fill="none" stroke={sketchFaint} strokeWidth={1.4} />
          <path
            d={outerSketchPath}
            fill="none"
            stroke={sketchInk}
            strokeWidth={2.2}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - sketchDraw}
          />
        </svg>
      </div>

      {/* RTL-Aware Animated Vector Bridge Arrow connecting BEFORE -> AFTER */}
      <svg
        data-bridge-arrow={direction}
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}
      >
        {/* Subtle guide track */}
        <path
          d={bridgePathD}
          fill="none"
          stroke={hexToRgba(stageInk, 0.14)}
          strokeWidth={2}
          strokeDasharray="6 10"
        />
        {/* Animated primary vector bridge curve */}
        <path
          d={bridgePathD}
          fill="none"
          stroke={accent}
          strokeWidth={4.5}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - bridgeProgress}
        />
        {/* Origin anchor ring on BEFORE flank */}
        <circle
          cx={p0.x}
          cy={p0.y}
          r={8 * clamp01(bridgeProgress * 3)}
          fill={stageBg}
          stroke={accent}
          strokeWidth={3.5}
        />
        {/* Live tangent-aligned arrowhead riding the bridge tip */}
        {bridgeProgress > 0.04 ? (
          <g
            transform={`translate(${tipState.point.x.toFixed(2)} ${tipState.point.y.toFixed(2)}) rotate(${tipState.angleDeg.toFixed(2)})`}
          >
            <path
              d="M -18 -11 L 4 0 L -18 11"
              fill="none"
              stroke={accent}
              strokeWidth={4.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : null}
      </svg>

      {/* Bridge transformation label chip along the open corridor */}
      <div
        dir={direction}
        style={{
          position: 'absolute',
          left: pillLeft,
          top: pillAnchor.y - 24,
          width: 188,
          padding: '9px 14px',
          borderRadius: 999,
          backgroundColor: stageInk,
          color: stageBg,
          border: `2px solid ${accent}`,
          textAlign: 'center',
          fontFamily: fonts.heading,
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: fonts.letterSpacing,
          opacity: interpolate(bridgeProgress, [0.3, 0.7], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          }),
          transform: `scale(${interpolate(bridgeProgress, [0.3, 0.7], [0.85, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          })})`,
          boxShadow: `0 12px 28px ${hexToRgba(SOVEREIGN_NAVY, 0.22)}`,
          pointerEvents: 'none',
        }}
      >
        <BidiText text={resolvedBridgeLabel} direction={direction} />
      </div>

      {/* CARD 2: Upscaled Full-Fidelity AFTER Hero Container executing 3D rotateY card-flip */}
      <div
        style={{
          position: 'absolute',
          left: AFTER_LEFT,
          top: AFTER_TOP,
          width: AFTER_W,
          height: AFTER_H,
          perspective: '1600px',
          opacity: afterPresence,
        }}
      >
        <div
          data-dual-card="after-hero"
          data-card-face={flip.showingBackFace ? 'back' : 'front'}
          style={{
            width: '100%',
            height: '100%',
            transformOrigin: '50% 50%',
            transform: `translateY(${((1 - afterPresence) * 32 - flip.elevation * 14).toFixed(2)}px) scale(${(0.96 + 0.04 * clamp01(flip.flipProgress) + flip.elevation * 0.02).toFixed(4)}) rotateY(${flip.renderedRotateYDeg.toFixed(3)}deg)`,
            borderRadius: 34,
            boxShadow: isDarkStage
              ? `0 ${36 + Math.round(flip.elevation * 26)}px ${90 + Math.round(flip.elevation * 40)}px rgba(0, 0, 0, 0.62), 0 0 60px ${hexToRgba(accent, 0.16)}`
              : `0 ${34 + Math.round(flip.elevation * 24)}px ${84 + Math.round(flip.elevation * 36)}px ${hexToRgba(SOVEREIGN_NAVY, 0.24)}`,
          }}
        >
          {flip.showingBackFace ? (
            <BlueprintCardBack
              width={AFTER_W}
              height={AFTER_H}
              seed={seed}
              accent={accent}
              fonts={fonts}
              direction={direction}
              isDarkStage={isDarkStage}
            />
          ) : afterContent ? (
            <div
              dir={direction}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 34,
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              {afterContent}
            </div>
          ) : (
            <div
              dir={direction}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 34,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: isDarkStage ? '#151D28' : '#FFFFFF',
                border: `2.5px solid ${isDarkStage ? hexToRgba(accent, 0.55) : SOVEREIGN_NAVY}`,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Hero Sovereign Header Banner */}
              <div
                style={{
                  backgroundColor: SOVEREIGN_NAVY,
                  color: ARCHIVAL_PAPER,
                  padding: '38px 46px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 28,
                  borderBottom: `4px solid ${accent}`,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 99,
                        backgroundColor: accent,
                      }}
                    />
                    <span
                      style={{
                        fontFamily: fonts.heading,
                        fontSize: 22,
                        fontWeight: 800,
                        color: accent,
                        letterSpacing: fonts.letterSpacing,
                      }}
                    >
                      <BidiText text={resolvedAfterTag} direction={direction} />
                    </span>
                  </div>
                  <div
                    style={{
                      fontFamily: fonts.cairoDisplay,
                      fontSize: 42,
                      fontWeight: 900,
                      lineHeight: 1.24,
                      color: ARCHIVAL_PAPER,
                      letterSpacing: fonts.letterSpacing,
                    }}
                  >
                    <BidiText text={resolvedAfterTitle} direction={direction} />
                  </div>
                  <div
                    style={{
                      fontFamily: fonts.body,
                      fontSize: 23,
                      color: hexToRgba(ARCHIVAL_PAPER, 0.74),
                      letterSpacing: fonts.letterSpacing,
                    }}
                  >
                    <BidiText text={resolvedAfterMetricLabel} direction={direction} />
                  </div>
                </div>

                {/* Full-fidelity animated radial KPI gauge */}
                <div
                  style={{
                    width: 164,
                    height: 164,
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <svg width={164} height={164} viewBox="0 0 132 132">
                    <circle
                      cx={66}
                      cy={66}
                      r={52}
                      fill="none"
                      stroke="rgba(245, 241, 230, 0.16)"
                      strokeWidth={9}
                    />
                    <circle
                      cx={66}
                      cy={66}
                      r={52}
                      fill="none"
                      stroke={accent}
                      strokeWidth={9}
                      strokeLinecap="round"
                      strokeDasharray={gaugeCirc}
                      strokeDashoffset={gaugeCirc * (1 - 0.92 * afterContentReveal)}
                      transform="rotate(-90 66 66)"
                    />
                  </svg>
                  <bdi
                    dir="ltr"
                    style={{
                      position: 'absolute',
                      fontFamily: fonts.mono,
                      fontSize: 30,
                      fontWeight: 800,
                      color: ARCHIVAL_PAPER,
                      letterSpacing: '0px',
                    }}
                  >
                    {afterMetric}
                  </bdi>
                </div>
              </div>

              {/* Full-fidelity audited outcome rows */}
              <div
                style={{
                  flex: 1,
                  padding: '38px 46px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 20,
                }}
              >
                {resolvedAfterItems.slice(0, 3).map((row, idx) => {
                  const rowSurface = isDarkStage
                    ? 'rgba(255, 255, 255, 0.04)'
                    : ARCHIVAL_PAPER;
                  const rowBorder = isDarkStage
                    ? 'rgba(255, 255, 255, 0.1)'
                    : hexToRgba(SOVEREIGN_NAVY, 0.14);
                  const rowInk = isDarkStage ? ARCHIVAL_PAPER : SOVEREIGN_NAVY;
                  return (
                    <div
                      key={`after-row-${idx}`}
                      style={{
                        padding: '26px 30px',
                        borderRadius: 22,
                        backgroundColor: rowSurface,
                        border: `1.5px solid ${rowBorder}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 20,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 20, minWidth: 0 }}>
                        <div
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 14,
                            backgroundColor: hexToRgba(accent, 0.16),
                            border: `1.5px solid ${accent}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <svg width={26} height={26} viewBox="0 0 26 26">
                            <path
                              d="M 5.5 13.5 L 10.8 18.8 L 20.5 7.8"
                              fill="none"
                              stroke={accent}
                              strokeWidth={3.2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </div>
                        <span
                          style={{
                            fontFamily: fonts.heading,
                            fontSize: 30,
                            fontWeight: 800,
                            color: rowInk,
                            letterSpacing: fonts.letterSpacing,
                            lineHeight: 1.32,
                          }}
                        >
                          <BidiText text={row.title} direction={direction} />
                        </span>
                      </div>

                      {row.badge ? (
                        <span
                          style={{
                            padding: '8px 18px',
                            borderRadius: 999,
                            backgroundColor: SOVEREIGN_NAVY,
                            color: ARCHIVAL_PAPER,
                            fontFamily: fonts.mono,
                            fontSize: 18,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          <bdi dir="ltr" style={{ letterSpacing: '0px' }}>
                            {row.badge}
                          </bdi>
                        </span>
                      ) : null}
                    </div>
                  );
                })}

                {/* Footer audited status strip */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 10,
                    borderTop: `1px solid ${
                      isDarkStage ? 'rgba(255,255,255,0.1)' : hexToRgba(SOVEREIGN_NAVY, 0.14)
                    }`,
                  }}
                >
                  <span
                    style={{
                      fontFamily: fonts.body,
                      fontSize: 21,
                      fontWeight: 600,
                      color: stageMuted,
                      letterSpacing: fonts.letterSpacing,
                    }}
                  >
                    <BidiText
                      text={
                        isRtl
                          ? 'تم التحقق من الجاهزية والامتثال بالكامل'
                          : 'Verified end-to-end production readiness'
                      }
                      direction={direction}
                    />
                  </span>
                  <bdi
                    dir="ltr"
                    style={{
                      fontFamily: fonts.mono,
                      fontSize: 18,
                      fontWeight: 800,
                      color: accent,
                      letterSpacing: '0px',
                    }}
                  >
                    READY · 60FPS
                  </bdi>
                </div>
              </div>

              {/* Specular light sweep during 3D rotateY motion */}
              {flip.sheenOpacity > 0.01 ? (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(115deg, rgba(255,255,255,0) 20%, rgba(255,255,255,0.75) 50%, rgba(255,255,255,0) 80%)',
                    opacity: flip.sheenOpacity,
                    pointerEvents: 'none',
                  }}
                />
              ) : null}
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};
