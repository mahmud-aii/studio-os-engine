import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { Direction, ResolvedMotionBrand } from '../types.js';
import {
  ARCHIVAL_PAPER,
  SOVEREIGN_NAVY,
  createSeededRandom,
  resolveEditorialSpring,
  type EditorialPhysicsTier,
} from './editorial-physics.js';
import {
  hexToRgba,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';

/**
 * EditorialMetaphorStage (مسرح الاستعارة التحريرية)
 * ~65%+ negative-space Typography-as-Hero stage with bottom karaoke bar strictly
 * disabled, capped at 3 focal items per beat (authoritative headline, central
 * deterministic SVG metaphor diagram slot, concise sub-label), semantic surface
 * switcher ('cream-trust' #F5F1E6, 'charcoal-pivot' #0F1316, optional gated
 * accent surface), subtle 1px slow-rotating corner orbital rings, and a quiet
 * bottom micro-logo anchor.
 */

export const CREAM_TRUST = ARCHIVAL_PAPER; // #F5F1E6
export const CHARCOAL_PIVOT = '#0F1316';
export const EDITORIAL_METAPHOR_KARAOKE_DISABLED = true as const;

export type EditorialMetaphorSurface =
  | 'cream-trust'
  | 'charcoal-pivot'
  | 'accent-gated';

export type EditorialMetaphorPreset =
  | 'equilibrium-scale'
  | 'signal-prism'
  | 'sovereign-compass'
  | 'modular-lattice';

export interface EditorialMetaphorBeat {
  startFrame: number;
  endFrame?: number;
  headline: string;
  subLabel?: string;
  /** Custom deterministic SVG diagram node (overrides metaphorPreset). */
  metaphor?: React.ReactNode;
  metaphorPreset?: EditorialMetaphorPreset;
  surface?: EditorialMetaphorSurface;
}

export interface EditorialMetaphorSurfaceTheme {
  resolvedSurface: EditorialMetaphorSurface;
  background: string;
  ink: string;
  subInk: string;
  ringStroke: string;
  diagramStroke: string;
  diagramMuted: string;
  accentInk: string;
  isDark: boolean;
}

export interface EditorialMetaphorStageProps {
  headline?: string;
  subLabel?: string;
  /** Custom central deterministic SVG metaphor diagram slot. */
  metaphor?: React.ReactNode;
  /** Built-in deterministic SVG metaphor diagram when custom slot is omitted. */
  metaphorPreset?: EditorialMetaphorPreset;
  /** Optional multi-beat sequence; each beat holds at most 3 focal items. */
  beats?: EditorialMetaphorBeat[];
  surface?: EditorialMetaphorSurface;
  /**
   * Explicit gate required to unlock `surface="accent-gated"`.
   * Defaults to false so automated pipelines preserve brand maxAccentRatio
   * and fall back safely to `charcoal-pivot` (#0F1316) unless unlocked.
   */
  allowAccentSurface?: boolean;
  /** Optional custom hex color when `surface="accent-gated"` is unlocked. */
  accentSurfaceColor?: string;
  physics?: EditorialPhysicsTier;
  startFrame?: number;
  /** Fixed integer seed for deterministic diagram geometry & orbital ticks. */
  seed?: number;
  headlineSize?: number;
  /** Override micro-logo data URI / URL at bottom anchor. */
  microLogoDataUri?: string;
  /** Fallback micro-anchor label if brand.logoDataUri is empty. */
  microLogoLabel?: string;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [15, 19, 22];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function resolveMetaphorSurfaceTheme(
  surface: EditorialMetaphorSurface = 'cream-trust',
  options: {
    allowAccentSurface?: boolean;
    accentColor: string;
    accentSurfaceColor?: string;
  }
): EditorialMetaphorSurfaceTheme {
  const { allowAccentSurface = false, accentColor, accentSurfaceColor } = options;

  if (surface === 'accent-gated' && allowAccentSurface) {
    const bg = accentSurfaceColor ?? accentColor;
    const lightBg = relativeLuminance(bg) > 0.36;
    const ink = lightBg ? CHARCOAL_PIVOT : CREAM_TRUST;
    return {
      resolvedSurface: 'accent-gated',
      background: bg,
      ink,
      subInk: hexToRgba(ink, 0.74),
      ringStroke: hexToRgba(ink, 0.18),
      diagramStroke: ink,
      diagramMuted: hexToRgba(ink, 0.34),
      accentInk: lightBg ? SOVEREIGN_NAVY : CREAM_TRUST,
      isDark: !lightBg,
    };
  }

  if (surface === 'charcoal-pivot' || surface === 'accent-gated') {
    return {
      resolvedSurface: 'charcoal-pivot',
      background: CHARCOAL_PIVOT,
      ink: CREAM_TRUST,
      subInk: hexToRgba(CREAM_TRUST, 0.68),
      ringStroke: hexToRgba(CREAM_TRUST, 0.14),
      diagramStroke: CREAM_TRUST,
      diagramMuted: hexToRgba(CREAM_TRUST, 0.28),
      accentInk: accentColor,
      isDark: true,
    };
  }

  return {
    resolvedSurface: 'cream-trust',
    background: CREAM_TRUST,
    ink: SOVEREIGN_NAVY,
    subInk: hexToRgba(SOVEREIGN_NAVY, 0.66),
    ringStroke: hexToRgba(SOVEREIGN_NAVY, 0.13),
    diagramStroke: SOVEREIGN_NAVY,
    diagramMuted: hexToRgba(SOVEREIGN_NAVY, 0.24),
    accentInk: accentColor,
    isDark: false,
  };
}

const CornerOrbitalRings: React.FC<{
  frame: number;
  stroke: string;
  accent: string;
  direction: Direction;
  seed: number;
}> = ({ frame, stroke, accent, direction, seed }) => {
  const isRtl = direction === 'rtl';
  const dirSign = isRtl ? -1 : 1;
  const rand = createSeededRandom(seed ^ 0x51a7);
  const startOffsetA = Math.round(rand() * 180);
  const startOffsetB = Math.round(rand() * 180);

  // Slow horological rotation: ~4.8 deg/sec and ~3.1 deg/sec at 60fps
  const angleA = startOffsetA + frame * 0.08 * dirSign;
  const angleB = startOffsetB - frame * 0.052 * dirSign;

  const topCornerX = isRtl ? 1080 - 36 : 36;
  const topCornerY = 36;
  const bottomCornerX = isRtl ? 36 : 1080 - 36;
  const bottomCornerY = 1920 - 36;

  const renderOrbitCluster = (
    cx: number,
    cy: number,
    rotOuter: number,
    rotInner: number,
    keyPrefix: string
  ) => (
    <g key={keyPrefix} transform={`translate(${cx} ${cy})`}>
      <g transform={`rotate(${rotOuter.toFixed(3)})`}>
        <circle r={332} fill="none" stroke={stroke} strokeWidth={1} />
        <circle
          r={304}
          fill="none"
          stroke={stroke}
          strokeWidth={1}
          strokeDasharray="3 14"
        />
        <circle cx={332} cy={0} r={3} fill={accent} opacity={0.65} />
      </g>
      <g transform={`rotate(${rotInner.toFixed(3)})`}>
        <circle
          r={242}
          fill="none"
          stroke={stroke}
          strokeWidth={1}
          strokeDasharray="84 28"
        />
        <circle cx={0} cy={-242} r={2.4} fill={stroke} />
      </g>
    </g>
  );

  return (
    <svg
      width={1080}
      height={1920}
      viewBox="0 0 1080 1920"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      aria-hidden="true"
    >
      {renderOrbitCluster(topCornerX, topCornerY, angleA, angleB, 'top-orbit')}
      {renderOrbitCluster(
        bottomCornerX,
        bottomCornerY,
        -angleB * 0.9,
        angleA * 0.75,
        'bottom-orbit'
      )}
    </svg>
  );
};

const DeterministicMetaphorDiagram: React.FC<{
  preset: EditorialMetaphorPreset;
  progress: number;
  localFrame: number;
  theme: EditorialMetaphorSurfaceTheme;
  direction: Direction;
  seed: number;
}> = ({ preset, progress, localFrame, theme, direction, seed }) => {
  const isRtl = direction === 'rtl';
  const dirSign = isRtl ? -1 : 1;
  const rand = createSeededRandom(seed);
  const draw = Math.min(1, Math.max(0, progress));
  const breathe = Math.sin(localFrame * 0.045) * 2.5;

  if (preset === 'signal-prism') {
    const rayOffsets = Array.from({ length: 5 }, (_, i) => ({
      y: 72 + i * 44 + (rand() - 0.5) * 14,
      amp: 8 + rand() * 10,
    }));
    return (
      <svg
        width={340}
        height={320}
        viewBox="0 0 340 320"
        style={{
          overflow: 'visible',
          transform: isRtl ? 'scaleX(-1)' : undefined,
        }}
      >
        {/* Scattered incoming rays */}
        {rayOffsets.map((ray, idx) => {
          const len = 138;
          return (
            <path
              key={`ray-${idx}`}
              d={`M 18 ${ray.y.toFixed(1)} Q 76 ${(ray.y + (idx - 2) * ray.amp * 0.45).toFixed(1)} 131.4 160`}
              fill="none"
              stroke={theme.diagramMuted}
              strokeWidth={1.5}
              strokeDasharray={len}
              strokeDashoffset={len * (1 - draw)}
              strokeLinecap="round"
            />
          );
        })}
        {/* Central architectural prism */}
        <polygon
          points="170,76 238,224 102,224"
          fill={hexToRgba(theme.accentInk, 0.08 * draw)}
          stroke={theme.diagramStroke}
          strokeWidth={2.2}
          strokeLinejoin="round"
          opacity={draw}
        />
        <circle cx={170} cy={166} r={5.5 * draw} fill={theme.accentInk} />
        {/* Unified coherent output beam */}
        <line
          x1={208.6}
          y1={160}
          x2={208.6 + 112 * draw}
          y2={160}
          stroke={theme.accentInk}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <circle
          cx={208.6 + 112 * draw}
          cy={160}
          r={6 * draw}
          fill={theme.accentInk}
        />
      </svg>
    );
  }

  if (preset === 'sovereign-compass') {
    const ticks = Array.from({ length: 24 }, (_, i) => ({
      deg: i * 15,
      major: i % 6 === 0,
      jitter: 0.85 + rand() * 0.3,
    }));
    const needleDeg = (1 - draw) * 42 * dirSign + breathe * 0.35;
    const ringCirc = 2 * Math.PI * 116;
    return (
      <svg width={340} height={320} viewBox="0 0 340 320" style={{ overflow: 'visible' }}>
        <circle
          cx={170}
          cy={160}
          r={116}
          fill="none"
          stroke={theme.diagramStroke}
          strokeWidth={1.8}
          strokeDasharray={ringCirc}
          strokeDashoffset={ringCirc * (1 - draw)}
          transform="rotate(-90 170 160)"
        />
        <circle
          cx={170}
          cy={160}
          r={82}
          fill="none"
          stroke={theme.diagramMuted}
          strokeWidth={1}
          strokeDasharray="4 8"
          opacity={draw}
        />
        {ticks.map((t) => (
          <g key={`tick-${t.deg}`} transform={`translate(170 160) rotate(${t.deg})`} opacity={draw}>
            <line
              x1={0}
              y1={-116}
              x2={0}
              y2={-116 + (t.major ? 14 : 7 * t.jitter)}
              stroke={t.major ? theme.diagramStroke : theme.diagramMuted}
              strokeWidth={t.major ? 1.8 : 1}
            />
          </g>
        ))}
        <g transform={`translate(170 160) rotate(${needleDeg.toFixed(2)})`} opacity={draw}>
          <polygon
            points="0,-94 11,0 0,18 -11,0"
            fill={theme.accentInk}
          />
          <polygon
            points="0,94 9,0 0,-12 -9,0"
            fill="none"
            stroke={theme.diagramStroke}
            strokeWidth={1.6}
          />
          <circle cx={0} cy={0} r={5} fill={theme.background} stroke={theme.diagramStroke} strokeWidth={2} />
        </g>
      </svg>
    );
  }

  if (preset === 'modular-lattice') {
    const nodes: Array<{ x: number; y: number; active: boolean }> = [];
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const jitter = (1 - draw) * (rand() - 0.5) * 34;
        nodes.push({
          x: 94 + c * 76 + jitter,
          y: 84 + r * 76 - jitter * 0.6,
          active: r === 1 && c === 1,
        });
      }
    }
    return (
      <svg width={340} height={320} viewBox="0 0 340 320" style={{ overflow: 'visible' }}>
        <rect
          x={62}
          y={52}
          width={216}
          height={216}
          rx={18}
          fill="none"
          stroke={theme.diagramMuted}
          strokeWidth={1.2}
          opacity={draw}
        />
        {[0, 1, 2].map((i) => (
          <React.Fragment key={`grid-lines-${i}`}>
            <line
              x1={94}
              y1={84 + i * 76}
              x2={94 + 152 * draw}
              y2={84 + i * 76}
              stroke={theme.diagramMuted}
              strokeWidth={1.2}
            />
            <line
              x1={94 + i * 76}
              y1={84}
              x2={94 + i * 76}
              y2={84 + 152 * draw}
              stroke={theme.diagramMuted}
              strokeWidth={1.2}
            />
          </React.Fragment>
        ))}
        {nodes.map((n, idx) => (
          <g key={`node-${idx}`} opacity={draw}>
            <rect
              x={n.x - (n.active ? 18 : 12)}
              y={n.y - (n.active ? 18 : 12)}
              width={n.active ? 36 : 24}
              height={n.active ? 36 : 24}
              rx={n.active ? 8 : 5}
              fill={n.active ? theme.accentInk : theme.background}
              stroke={n.active ? theme.accentInk : theme.diagramStroke}
              strokeWidth={n.active ? 2.2 : 1.6}
            />
          </g>
        ))}
      </svg>
    );
  }

  // Default: 'equilibrium-scale' — architectural balance settling to precision level
  const tiltDeg = ((1 - draw) * 16 * dirSign + breathe * 0.28).toFixed(2);
  const tickMarks = Array.from({ length: 9 }, (_, i) => ({
    x: 90 + i * 20,
    h: i === 4 ? 16 : 7 + rand() * 5,
  }));

  return (
    <svg width={340} height={320} viewBox="0 0 340 320" style={{ overflow: 'visible' }}>
      {/* Outer quiet circular halo */}
      <circle
        cx={170}
        cy={160}
        r={132}
        fill="none"
        stroke={theme.diagramMuted}
        strokeWidth={1}
        opacity={0.7 * draw}
      />
      {/* Base calibration rule */}
      <line
        x1={76}
        y1={246}
        x2={76 + 188 * draw}
        y2={246}
        stroke={theme.diagramStroke}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      {tickMarks.map((m, idx) => (
        <line
          key={`cal-${idx}`}
          x1={m.x}
          y1={246}
          x2={m.x}
          y2={246 - m.h * draw}
          stroke={idx === 4 ? theme.accentInk : theme.diagramMuted}
          strokeWidth={idx === 4 ? 2 : 1}
        />
      ))}
      {/* Central fulcrum */}
      <polygon
        points="170,158 188,226 152,226"
        fill="none"
        stroke={theme.diagramStroke}
        strokeWidth={2}
        strokeLinejoin="round"
        opacity={draw}
      />
      {/* Pivoting beam + geometric counterweights */}
      <g transform={`translate(170 154) rotate(${tiltDeg})`} opacity={draw}>
        <line
          x1={-112}
          y1={0}
          x2={112}
          y2={0}
          stroke={theme.diagramStroke}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
        <line x1={-96} y1={0} x2={-96} y2={42} stroke={theme.diagramMuted} strokeWidth={1.4} />
        <circle
          cx={-96}
          cy={56}
          r={15}
          fill={theme.background}
          stroke={theme.diagramStroke}
          strokeWidth={2}
        />
        <line x1={96} y1={0} x2={96} y2={42} stroke={theme.diagramMuted} strokeWidth={1.4} />
        <circle cx={96} cy={56} r={15} fill={theme.accentInk} />
        <circle
          cx={0}
          cy={0}
          r={6}
          fill={theme.accentInk}
          stroke={theme.background}
          strokeWidth={2}
        />
      </g>
    </svg>
  );
};

export const EditorialMetaphorStage: React.FC<EditorialMetaphorStageProps> = ({
  headline = 'الوضوح يسبق السرعة',
  subLabel = 'قرار واحد متزن يغني عن عشرات التعديلات المتأخرة',
  metaphor,
  metaphorPreset = 'equilibrium-scale',
  beats,
  surface = 'cream-trust',
  allowAccentSurface = false,
  accentSurfaceColor,
  physics = 'institutional',
  startFrame = 0,
  seed = 19,
  headlineSize = 84,
  microLogoDataUri,
  microLogoLabel,
  brand,
  accentColor,
  zIndex = 24,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const direction = palette.direction;
  const accent = accentColor ?? palette.accent;
  const config = resolveEditorialSpring(physics);

  // Resolve active beat when multi-beat switching is used
  const activeBeat: EditorialMetaphorBeat = (() => {
    if (beats && beats.length > 0) {
      const sorted = [...beats].sort((a, b) => a.startFrame - b.startFrame);
      let current = sorted[0];
      for (const candidate of sorted) {
        if (frame >= candidate.startFrame) {
          if (candidate.endFrame === undefined || frame < candidate.endFrame) {
            current = candidate;
          }
        }
      }
      return current;
    }
    return {
      startFrame,
      headline,
      subLabel,
      metaphor,
      metaphorPreset,
      surface,
    };
  })();

  const activeSurface = activeBeat.surface ?? surface;
  const theme = resolveMetaphorSurfaceTheme(activeSurface, {
    allowAccentSurface,
    accentColor: accent,
    accentSurfaceColor,
  });

  const beatLocal = Math.max(0, frame - activeBeat.startFrame);
  const headEnter = spring({ frame: beatLocal, fps, config });
  const diagramEnter = spring({ frame: beatLocal - 8, fps, config });
  const subEnter = spring({ frame: beatLocal - 16, fps, config });
  const anchorEnter = spring({ frame: Math.max(0, frame - startFrame - 12), fps, config });

  const resolvedLogoUri = (microLogoDataUri ?? brand?.logoDataUri ?? '').trim();
  const fallbackAnchorText =
    microLogoLabel ??
    (brand?.officialName?.trim()
      ? brand.officialName
      : direction === 'rtl'
        ? 'استوديو التحرير'
        : 'EDITORIAL STUDIO');

  return (
    <AbsoluteFill
      dir={direction}
      data-editorial-stage="editorial-metaphor"
      data-editorial-surface={theme.resolvedSurface}
      data-karaoke-bar="disabled"
      style={{
        zIndex,
        backgroundColor: theme.background,
        color: theme.ink,
        overflow: 'hidden',
      }}
    >
      {/* Subtle 1px slow-rotating corner orbital rings framing ~65%+ negative space */}
      <CornerOrbitalRings
        frame={frame}
        stroke={theme.ringStroke}
        accent={theme.accentInk}
        direction={direction}
        seed={seed}
      />

      {/* Central Typography-as-Hero stack — strictly capped at 3 focal items */}
      <div
        style={{
          position: 'absolute',
          top: 360,
          bottom: 300,
          left: 104,
          right: 104,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 68,
        }}
      >
        {/* Focal Item 1: Authoritative Headline */}
        <h1
          data-focal-item="1-headline"
          style={{
            margin: 0,
            maxWidth: 860,
            textAlign: 'center',
            fontFamily: fonts.cairoDisplay,
            fontSize: headlineSize,
            fontWeight: 900,
            lineHeight: 1.24,
            color: theme.ink,
            letterSpacing: fonts.letterSpacing,
            opacity: interpolate(headEnter, [0, 1], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            }),
            transform: `translateY(${interpolate(headEnter, [0, 1], [26, 0])}px)`,
          }}
        >
          <BidiText text={activeBeat.headline} direction={direction} />
        </h1>

        {/* Focal Item 2: Central Deterministic SVG Metaphor Diagram Slot */}
        <div
          data-focal-item="2-metaphor-diagram"
          style={{
            width: 340,
            height: 320,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: interpolate(diagramEnter, [0, 1], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            }),
            transform: `scale(${interpolate(diagramEnter, [0, 1], [0.92, 1])})`,
          }}
        >
          {activeBeat.metaphor ?? (
            <DeterministicMetaphorDiagram
              preset={activeBeat.metaphorPreset ?? metaphorPreset}
              progress={diagramEnter}
              localFrame={beatLocal}
              theme={theme}
              direction={direction}
              seed={seed}
            />
          )}
        </div>

        {/* Focal Item 3: Concise Sub-Label */}
        {activeBeat.subLabel ? (
          <p
            data-focal-item="3-sub-label"
            style={{
              margin: 0,
              maxWidth: 740,
              textAlign: 'center',
              fontFamily: fonts.body,
              fontSize: 32,
              fontWeight: 500,
              lineHeight: 1.56,
              color: theme.subInk,
              letterSpacing: fonts.letterSpacing,
              opacity: interpolate(subEnter, [0, 1], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              }),
              transform: `translateY(${interpolate(subEnter, [0, 1], [18, 0])}px)`,
            }}
          >
            <BidiText text={activeBeat.subLabel} direction={direction} />
          </p>
        ) : null}
      </div>

      {/* Bottom micro-logo anchor (quiet authority, no bottom karaoke bar) */}
      <div
        data-editorial-anchor="micro-logo"
        style={{
          position: 'absolute',
          bottom: 92,
          left: 104,
          right: 104,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          opacity: 0.76 * Math.min(1, anchorEnter),
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            width: 24,
            height: 1,
            backgroundColor: theme.diagramMuted,
          }}
        />
        {resolvedLogoUri ? (
          <img
            src={resolvedLogoUri}
            alt={fallbackAnchorText}
            style={{
              height: 28,
              maxWidth: 160,
              width: 'auto',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        ) : (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              fontFamily: direction === 'rtl' ? fonts.heading : fonts.mono,
              fontSize: 19,
              fontWeight: 700,
              color: theme.subInk,
              letterSpacing: direction === 'rtl' ? '0px' : '0.08em',
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 99,
                backgroundColor: theme.accentInk,
              }}
            />
            <BidiText text={fallbackAnchorText} direction={direction} />
          </span>
        )}
        <span
          style={{
            width: 24,
            height: 1,
            backgroundColor: theme.diagramMuted,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
