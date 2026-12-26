import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import {
  ARCHIVAL_PAPER,
  SOVEREIGN_NAVY,
  resolveEditorialSpring,
  type EditorialPhysicsTier,
} from './editorial-physics.js';
import {
  hexToRgba,
  normalizeEditorialMediaPath,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';

/**
 * MonochromeCollageStage (بصمة المجلة الأرشيفية)
 * Print-first archival canvas: warm paper + sovereign navy ink, a high-contrast
 * B&W cutout plate, Z-occluded display headline (Slot-Mask: one copy behind the
 * plate, one band-clipped copy in front), folio masthead and EXACTLY ONE accent.
 * Zero Web UI: no buttons, pills, or browser chrome.
 */

export type ArchivalAccentPrimitive = 'circle' | 'rule' | 'arch' | 'seal';

export interface MonochromeCollageStageProps {
  headline: string;
  deck?: string;
  masthead?: string;
  issueLine?: string;
  folio?: string;
  /** Transparent B&W cutout (path under .cache/media). Falls back to an SVG plate. */
  plateSrc?: string;
  accent?: ArchivalAccentPrimitive;
  /** Fraction band [top, bottom] (0..1) of the headline that sits IN FRONT of the plate. */
  slotMask?: { top: number; bottom: number };
  physics?: EditorialPhysicsTier;
  startFrame?: number;
  /** Fixed integer seed for the paper grain turbulence. */
  grainSeed?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  /** Display size in px (keep ≤ 3 lines at 968px measure). */
  headlineSize?: number;
  zIndex?: number;
}

const HEADLINE_TOP = 470;
const PLATE = { left: 85, top: 460, width: 910, height: 1300 };

const ArchivalAccent: React.FC<{
  shape: ArchivalAccentPrimitive;
  color: string;
  draw: number;
  mirror: boolean;
}> = ({ shape, color, draw, mirror }) => {
  const style: React.CSSProperties = { position: 'absolute', overflow: 'visible' };
  if (shape === 'circle') {
    const c = 2 * Math.PI * 300;
    return (
      <svg width={640} height={640} style={{ ...style, top: 680, left: mirror ? 260 : 180 }}>
        <circle cx={320} cy={320} r={300} fill="none" stroke={color} strokeWidth={14} strokeDasharray={c} strokeDashoffset={c * (1 - draw)} transform="rotate(-90 320 320)" />
      </svg>
    );
  }
  if (shape === 'rule') {
    return (
      <div style={{ ...style, top: 420, height: 14, width: 360 * draw, background: color, [mirror ? 'right' : 'left']: 72 }} />
    );
  }
  if (shape === 'arch') {
    const len = 2 * 620 + Math.PI * 290;
    return (
      <svg width={640} height={980} style={{ ...style, top: 600, left: 220 }}>
        <path d="M30 960 L30 320 A290 290 0 0 1 610 320 L610 960" fill="none" stroke={color} strokeWidth={14} strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
      </svg>
    );
  }
  const scale = 0.4 + 0.6 * draw;
  return (
    <svg width={180} height={180} style={{ ...style, top: 250, [mirror ? 'left' : 'right']: 72, opacity: draw, transform: `scale(${scale}) rotate(${mirror ? 10 : -10}deg)` }}>
      <circle cx={90} cy={90} r={84} fill={color} />
      <circle cx={90} cy={90} r={68} fill="none" stroke={ARCHIVAL_PAPER} strokeWidth={3} strokeDasharray="4 7" />
    </svg>
  );
};

const FallbackPlate: React.FC = () => {
  const bust =
    'M40 1000 C 60 820 170 730 280 705 L 288 640 C 220 600 188 510 196 410 C 206 270 284 205 350 205 C 416 205 494 270 504 410 C 512 510 480 600 412 640 L 420 705 C 530 730 640 820 660 1000 Z';
  return (
    <svg viewBox="0 0 700 1000" width="100%" height="100%" preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="archival-plate-tone" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0" stopColor="#3A3A3A" />
          <stop offset="0.45" stopColor="#141414" />
          <stop offset="1" stopColor="#050505" />
        </linearGradient>
        <pattern id="archival-halftone" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <circle cx="4.5" cy="4.5" r="1.8" fill="#EDEDED" />
        </pattern>
        <clipPath id="archival-bust-clip">
          <path d={bust} />
        </clipPath>
      </defs>
      {/* Placeholder B&W cutout: pass plateSrc for a real photographic plate. */}
      <path d={bust} fill="url(#archival-plate-tone)" />
      <g clipPath="url(#archival-bust-clip)">
        <ellipse cx="250" cy="420" rx="120" ry="200" fill="url(#archival-halftone)" opacity="0.22" />
        <path d="M280 705 L350 880 L420 705" fill="none" stroke="#E6E6E6" strokeWidth="5" opacity="0.75" />
        <path d="M350 880 L350 1000" stroke="#E6E6E6" strokeWidth="3" opacity="0.5" />
        <path d="M150 1000 C 190 860 240 790 300 760" fill="none" stroke="#5A5A5A" strokeWidth="4" />
        <path d="M550 1000 C 510 860 460 790 400 760" fill="none" stroke="#2A2A2A" strokeWidth="4" />
      </g>
      <path d="M214 400 C 236 300 290 252 350 250" fill="none" stroke="#F2F2F2" strokeWidth="5" opacity="0.55" />
    </svg>
  );
};

export const MonochromeCollageStage: React.FC<MonochromeCollageStageProps> = ({
  headline,
  deck,
  masthead = 'الأرشيف',
  issueLine = 'العدد 07 · ديسمبر 2026',
  folio = '24',
  plateSrc,
  accent = 'circle',
  slotMask = { top: 0.68, bottom: 1 },
  physics = 'institutional',
  startFrame = 0,
  grainSeed = 7,
  brand,
  accentColor,
  headlineSize = 150,
  zIndex = 18,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const direction = palette.direction;
  const isRtl = direction === 'rtl';
  const accentInk = accentColor ?? palette.accent;
  const config = resolveEditorialSpring(physics);
  const local = frame - startFrame;

  const mastIn = spring({ frame: local, fps, config });
  const plateIn = spring({ frame: local - 8, fps, config });
  const headIn = spring({ frame: local - 16, fps, config });
  const accentDraw = interpolate(local, [26, 62], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Directional mask reveal: RTL wipes in from the right edge, LTR from the left.
  const hidden = (1 - Math.min(1, headIn)) * 100;
  const revealInset = isRtl ? `0 0 0 ${hidden}%` : `0 ${hidden}% 0 0`;
  const bandTop = Math.min(1, Math.max(0, slotMask.top)) * 100;
  const bandBottom = (1 - Math.min(1, Math.max(0, slotMask.bottom))) * 100;

  const headlineStyle: React.CSSProperties = {
    position: 'absolute',
    top: HEADLINE_TOP,
    left: 56,
    right: 56,
    textAlign: 'center',
    fontFamily: fonts.cairoDisplay,
    fontWeight: 900,
    fontSize: headlineSize,
    lineHeight: 1.12,
    color: SOVEREIGN_NAVY,
    letterSpacing: fonts.letterSpacing,
    transform: `translateY(${((1 - headIn) * 36).toFixed(2)}px)`,
  };

  const normalizedPlate = plateSrc ? normalizeEditorialMediaPath(plateSrc) : undefined;

  return (
    <AbsoluteFill
      dir={direction}
      data-editorial-stage="monochrome-collage"
      style={{ zIndex, background: ARCHIVAL_PAPER, overflow: 'hidden' }}
    >
      {/* Deterministic paper grain (fixed integer seed) */}
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, mixBlendMode: 'multiply', opacity: 0.32 }}>
        <filter id={`archival-grain-${grainSeed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={3} seed={grainSeed} stitchTiles="stitch" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.36  0 0 0 0 0.31  0 0 0 0 0.22  0 0 0 0.55 0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#archival-grain-${grainSeed})`} />
      </svg>

      {/* Masthead + issue line */}
      <div style={{ position: 'absolute', top: 96, left: 72, right: 72, opacity: mastIn, transform: `translateY(${((1 - mastIn) * -24).toFixed(2)}px)` }}>
        <div style={{ height: 3, background: SOVEREIGN_NAVY }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 0 14px' }}>
          <span style={{ fontFamily: fonts.heading, fontWeight: 800, fontSize: 76, color: SOVEREIGN_NAVY, letterSpacing: fonts.letterSpacing }}>
            <BidiText text={masthead} direction={direction} />
          </span>
          <span style={{ fontFamily: fonts.body, fontSize: 28, color: hexToRgba(SOVEREIGN_NAVY, 0.72), letterSpacing: fonts.letterSpacing }}>
            <BidiText text={issueLine} direction={direction} />
          </span>
        </div>
        <div style={{ height: 1, background: SOVEREIGN_NAVY }} />
      </div>

      {/* EXACTLY ONE geometric accent primitive (sits beneath ink layers) */}
      <ArchivalAccent shape={accent} color={accentInk} draw={accentDraw} mirror={isRtl} />

      {/* Slot-Mask layer 1: full headline BEHIND the plate */}
      <div data-slot-mask="behind" style={{ ...headlineStyle, clipPath: `inset(${revealInset})` }}>
        <BidiText text={headline} direction={direction} />
      </div>

      {/* High-contrast B&W cutout plate */}
      <div
        style={{
          position: 'absolute',
          left: PLATE.left,
          width: PLATE.width,
          top: PLATE.top,
          height: PLATE.height,
          transform: `translateY(${((1 - plateIn) * 120).toFixed(2)}px)`,
          opacity: Math.min(1, plateIn * 1.4),
          filter: 'grayscale(1) contrast(1.35)',
        }}
      >
        {normalizedPlate ? (
          <Img src={staticFile(normalizedPlate)} style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'bottom center' }} />
        ) : (
          <FallbackPlate />
        )}
      </div>

      {/* Slot-Mask layer 2: identical headline IN FRONT, clipped to a horizontal band */}
      <div
        data-slot-mask="front"
        style={{
          ...headlineStyle,
          clipPath: `inset(${bandTop}% ${isRtl ? 0 : hidden}% ${bandBottom}% ${isRtl ? hidden : 0}%)`,
          // Paper keyline keeps navy ink legible where it crosses the black plate.
          WebkitTextStroke: `6px ${ARCHIVAL_PAPER}`,
          paintOrder: 'stroke fill',
        }}
      >
        <BidiText text={headline} direction={direction} />
      </div>

      {deck ? (
        <div style={{ position: 'absolute', top: 288, [isRtl ? 'right' : 'left']: 72, width: 600, fontFamily: fonts.body, fontSize: 30, lineHeight: 1.6, color: hexToRgba(SOVEREIGN_NAVY, 0.8), letterSpacing: fonts.letterSpacing, opacity: mastIn }}>
          <BidiText text={deck} direction={direction} />
        </div>
      ) : null}

      {/* Folio */}
      <div style={{ position: 'absolute', bottom: 72, left: 72, right: 72, display: 'flex', alignItems: 'center', gap: 18, opacity: mastIn }}>
        <div style={{ flex: 1, height: 1, background: SOVEREIGN_NAVY }} />
        <bdi dir="ltr" style={{ fontFamily: fonts.mono, fontSize: 24, color: SOVEREIGN_NAVY, letterSpacing: '0px' }}>{`— ${folio} —`}</bdi>
        <div style={{ flex: 1, height: 1, background: SOVEREIGN_NAVY }} />
      </div>
    </AbsoluteFill>
  );
};
