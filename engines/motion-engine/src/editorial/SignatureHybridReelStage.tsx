import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  interpolateColors,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { ARABIC_TYPOGRAPHY_LOCK, BidiText } from '../text-helpers.js';
import type {
  HorizonAlignmentDiagramConfig,
  ResolvedMotionBrand,
  SignatureCaptionPhrase,
  SignatureChapterSpec,
  SignatureCoverSceneData,
  SignatureCurtainTransition,
  SignatureHookMiniDiagramConfig,
  SignatureHybridReelSceneData,
  SignatureLegalEmblem,
  StatutoryCountdownDiagramConfig,
} from '../types.js';

export type SignatureSurfaceMode = 'dark' | 'paper';

export const SHUTTER_WIPE_FRAMES = 11;
export const SHUTTER_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const INSTITUTIONAL_SPRING = {
  stiffness: 205,
  damping: 26,
  mass: 0.9,
} as const;

/**
 * Converts a target playback level in dBFS relative to ensure-tactile-foley.mjs's -3.0 dBFS reference peak.
 */
export function foleyDbGain(targetDb = -19, referencePeakDb = -3.0): number {
  return Number(Math.pow(10, (targetDb - referencePeakDb) / 20).toFixed(4));
}

function normalizeMediaPath(src: string): string {
  return src.replace(/^\.?\/?\.cache\/media\//, '');
}

function resolveSurfaceTokens(brand: ResolvedMotionBrand, surface: SignatureSurfaceMode) {
  const isPaper = surface === 'paper';
  const brassDark = '#C5A059';
  const brassBright = '#E5C168';
  const brassHighlight = '#F5D78E';
  const brassAntique = '#8C6D2F';
  const consultancyBlue = brand.palette.accent || '#0277B5';
  const consultancyDeepBlue = brand.palette.lightAccent || '#0369A1';

  if (isPaper) {
    return {
      isPaper: true,
      bgStyle: {
        background: 'linear-gradient(135deg, #F6F3EB 0%, #F3EFE6 56%, #E8E1D3 100%)',
      } as React.CSSProperties,
      solidBg: '#F3EFE6',
      ink: '#0F2442',
      muted: '#475569',
      accent: consultancyBlue,
      deepAccent: consultancyDeepBlue,
      brass: brassAntique,
      frameStroke: '#D5CDBD',
      ruleStroke: '#CFC6B4',
      hairline: 'rgba(15, 36, 66, 0.20)',
      strongRule: 'rgba(2, 119, 181, 0.52)',
      spineTab: consultancyBlue,
      dotColor: 'rgba(15, 36, 66, 0.075)',
      logoUri: brand.logoOnLightDataUri || brand.logoDataUri,
      shutterEdge: consultancyBlue,
    };
  }

  return {
    isPaper: false,
    bgStyle: {
      backgroundColor: '#0A1628',
    } as React.CSSProperties,
    solidBg: '#0A1628',
    ink: '#F8FAFC',
    muted: '#CBD5E1',
    accent: brassDark,
    deepAccent: brassHighlight,
    brass: brassBright,
    frameStroke: 'rgba(229, 193, 104, 0.23)',
    ruleStroke: 'rgba(229, 193, 104, 0.23)',
    hairline: 'rgba(229, 193, 104, 0.28)',
    strongRule: 'rgba(197, 160, 89, 0.56)',
    spineTab: brassDark,
    dotColor: 'rgba(255, 255, 255, 0.068)',
    logoUri: brand.logoOnDarkDataUri || brand.logoDataUri,
    shutterEdge: brassDark,
  };
}

const IconWhatsappHairline: React.FC<{ color: string; size?: number; strokeWidth?: number }> = ({
  color,
  size = 19,
  strokeWidth = 1.5,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
    aria-hidden="true"
  >
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    <path d="M9.6 8.9c.2-.35.4-.4.7-.4h.45c.2 0 .4.1.5.38l.68 1.55c.1.2.08.4-.08.58l-.48.58c-.1.18-.1.32 0 .5.42.72 1.08 1.38 1.88 1.78.2.1.32.08.48-.08l.58-.68c.18-.18.38-.2.58-.1l1.55.76c.28.12.38.3.38.5v.48c0 .48-.38.96-.96 1.15-.68.2-1.76.1-3.12-.58-1.45-.78-2.62-2.04-3.3-3.5-.48-1.06-.48-2.02 0-2.72.06-.08.1-.14.16-.2z" />
  </svg>
);

const IconMeridianGlobeHairline: React.FC<{
  color: string;
  size?: number;
  strokeWidth?: number;
}> = ({ color, size = 19, strokeWidth = 1.5 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <path d="M2.6 12h18.8" />
    <path d="M12 2.5a14.5 14.5 0 0 1 0 19 14.5 14.5 0 0 1 0-19" />
  </svg>
);

const IconHairlineCheck: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 24,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2.1}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
    aria-hidden="true"
  >
    <path d="M4.5 12.5l5 5L19.5 7" />
  </svg>
);

const IconHairlineCross: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 22,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2.0}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
    aria-hidden="true"
  >
    <path d="M6.5 6.5l11 11" />
    <path d="M17.5 6.5l-11 11" />
  </svg>
);

/**
 * Unboxed 1.5px-stroke Vernier Caliper & Precision Attorney Seal SVG (ported from flagship `studio-os`).
 */
export const IconCaliperAttorneySeal: React.FC<{
  color: string;
  accentColor: string;
  surfaceFill: string;
  size?: number;
  caliperProgress?: number;
}> = ({ color, accentColor, surfaceFill, size = 68, caliperProgress = 1 }) => {
  const jawSlideX = 24 + (1 - Math.max(0, Math.min(1, caliperProgress))) * 8;
  const ticks = [16, 20, 24, 28, 32, 36, 40, 44];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'block', flexShrink: 0 }}
      aria-hidden="true"
    >
      <circle
        cx="30"
        cy="30"
        r="25"
        stroke={color}
        strokeOpacity="0.42"
        strokeDasharray="3.2 3.2"
      />
      <circle cx="30" cy="30" r="21" />
      <line x1="12" y1="25" x2="48" y2="25" strokeWidth={1.7} />
      <line
        x1="12"
        y1="29.5"
        x2="46"
        y2="29.5"
        stroke={accentColor}
        strokeWidth={1.2}
        strokeOpacity="0.85"
      />
      {ticks.map((tx, idx) => (
        <line
          key={tx}
          x1={tx}
          y1={idx % 2 === 0 ? 21.5 : 22.8}
          x2={tx}
          y2={25}
          stroke={idx % 2 === 0 ? accentColor : color}
          strokeWidth={idx % 2 === 0 ? 1.4 : 1.05}
        />
      ))}
      <path d="M16 17v18.5l4.2-4.2V25" strokeWidth={1.65} />
      <g transform={`translate(${(jawSlideX - 24).toFixed(2)}, 0)`}>
        <path d="M35 19v16.5l-4.2-4.2V25" stroke={color} strokeWidth={1.65} />
        <rect
          x="29.5"
          y="23"
          width="7.5"
          height="6.5"
          rx="1"
          fill={surfaceFill}
          stroke={accentColor}
          strokeWidth={1.35}
        />
        <line x1="33.25" y1="20.5" x2="33.25" y2="23" stroke={color} strokeWidth={1.3} />
      </g>
      <path d="M22 41.5h16" stroke={accentColor} strokeWidth={1.3} strokeOpacity="0.82" />
      <circle cx="30" cy="41.5" r="2" fill={color} stroke="none" />
    </svg>
  );
};

/**
 * Unboxed 1.5px-stroke Sovereign Legal Shield & Scales Crest SVG.
 */
export const IconSovereignLegalShield: React.FC<{
  color: string;
  accentColor: string;
  size?: number;
  drawProgress?: number;
}> = ({ color, accentColor, size = 68, drawProgress = 1 }) => {
  const dashOffset = (1 - Math.max(0, Math.min(1, drawProgress))) * 140;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'block', flexShrink: 0 }}
      aria-hidden="true"
    >
      <circle cx="30" cy="30" r="25" stroke={color} strokeOpacity="0.38" strokeDasharray="3 3.4" />
      <path
        d="M30 11 L45 17 V29.5 C45 39.2 38.6 46.2 30 49.5 C21.4 46.2 15 39.2 15 29.5 V17 Z"
        strokeDasharray={140}
        strokeDashoffset={dashOffset}
        strokeWidth={1.65}
      />
      <line x1="30" y1="19" x2="30" y2="41" stroke={accentColor} strokeWidth={1.5} />
      <line x1="21" y1="24.5" x2="39" y2="24.5" stroke={accentColor} strokeWidth={1.45} />
      <path d="M21 24.5 L18 31.5 H24 Z" stroke={color} strokeWidth={1.3} />
      <path d="M39 24.5 L36 31.5 H42 Z" stroke={color} strokeWidth={1.3} />
      <line x1="25" y1="41" x2="35" y2="41" stroke={color} strokeWidth={1.5} />
    </svg>
  );
};

/**
 * Primitive 1 — `CalibrationArc24`: Continuous `01 / 24` .. `24 / 24` precision calibration arc.
 * Sweeps smoothly across all 24 reel sub-beats (never static per-chapter jumps).
 */
export const CalibrationArc24: React.FC<{
  activeTick: number;
  surface: SignatureSurfaceMode;
  latinFont: string;
}> = ({ activeTick, surface, latinFont }) => {
  const isPaper = surface === 'paper';
  const cx = 10;
  const cy = 326;
  const rBase = 152;
  const rGuide = 148;
  const startDeg = -45;
  const sweepDeg = 90;
  const totalTicks = 24;

  const baseTickStroke = isPaper ? 'rgba(15, 36, 66, 0.14)' : 'rgba(255, 255, 255, 0.16)';
  const passedTickStroke = isPaper ? 'rgba(2, 119, 181, 0.40)' : 'rgba(56, 189, 248, 0.40)';
  const guideStroke = isPaper ? 'rgba(15, 36, 66, 0.08)' : 'rgba(229, 193, 104, 0.15)';
  const activeStroke = isPaper ? '#0277B5' : '#38BDF8';
  const activeDotFill = isPaper ? '#8C6D2F' : '#F5D78E';
  const readoutColor = isPaper ? '#64748B' : '#94A3B8';
  const activeReadoutColor = isPaper ? '#0277B5' : '#F5D78E';

  const a0 = (startDeg * Math.PI) / 180;
  const a1 = ((startDeg + sweepDeg) * Math.PI) / 180;
  const gx0 = (cx + rGuide * Math.cos(a0)).toFixed(2);
  const gy0 = (cy + rGuide * Math.sin(a0)).toFixed(2);
  const gx1 = (cx + rGuide * Math.cos(a1)).toFixed(2);
  const gy1 = (cy + rGuide * Math.sin(a1)).toFixed(2);

  const clampedTick = Math.min(24, Math.max(1, Math.round(activeTick)));
  const tickNodes: React.ReactNode[] = [];
  for (let i = 1; i <= totalTicks; i++) {
    const deg = startDeg + ((i - 1) / (totalTicks - 1)) * sweepDeg;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    if (i === clampedTick) {
      const x1 = cx + (rBase - 2) * cos;
      const y1 = cy + (rBase - 2) * sin;
      const x2 = cx + (rBase + 10.5) * cos;
      const y2 = cy + (rBase + 10.5) * sin;
      const dx = cx + (rBase + 15.5) * cos;
      const dy = cy + (rBase + 15.5) * sin;
      tickNodes.push(
        <g key={i}>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={activeStroke}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <circle cx={dx} cy={dy} r={2.5} fill={activeDotFill} />
        </g>
      );
    } else {
      const len = i % 6 === 0 ? 8.5 : 5.4;
      const x1 = cx + rBase * cos;
      const y1 = cy + rBase * sin;
      const x2 = cx + (rBase + len) * cos;
      const y2 = cy + (rBase + len) * sin;
      tickNodes.push(
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={i < clampedTick ? passedTickStroke : baseTickStroke}
          strokeWidth={i < clampedTick ? 1.35 : 1.15}
          strokeLinecap="round"
        />
      );
    }
  }

  return (
    <svg
      viewBox="0 0 1080 1920"
      width={1080}
      height={1920}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <path
        d={`M ${gx0},${gy0} A ${rGuide},${rGuide} 0 0 1 ${gx1},${gy1}`}
        fill="none"
        stroke={guideStroke}
        strokeWidth={1}
      />
      {tickNodes}
      <text
        x="74"
        y="200"
        direction="ltr"
        fontFamily={latinFont}
        fontSize="15"
        fontWeight={800}
        fill={activeReadoutColor}
        style={{ fontVariantNumeric: 'lining-nums tabular-nums', direction: 'ltr' }}
      >
        {String(clampedTick).padStart(2, '0')}
        <tspan fill={readoutColor} fontWeight={600}>
          {' / 24'}
        </tspan>
      </text>
    </svg>
  );
};

export function resolveContinuous24Tick(params: {
  globalFrame: number;
  totalFrames: number;
  fps: number;
  subBeatTimestampsSec?: number[];
}): number {
  const { globalFrame, totalFrames, fps, subBeatTimestampsSec } = params;
  if (Array.isArray(subBeatTimestampsSec) && subBeatTimestampsSec.length >= 4) {
    const currentSec = globalFrame / Math.max(1, fps);
    let reached = 1;
    for (let i = 0; i < subBeatTimestampsSec.length; i++) {
      if (currentSec + 0.02 >= subBeatTimestampsSec[i]) {
        reached = i + 1;
      }
    }
    const scaled = Math.round((reached / subBeatTimestampsSec.length) * 24);
    return Math.min(24, Math.max(1, scaled));
  }
  const clamped = Math.max(0, Math.min(Math.max(1, totalFrames - 1), globalFrame));
  return Math.min(
    24,
    Math.max(1, Math.floor((clamped / Math.max(1, totalFrames - 1)) * 24) + 1)
  );
}

const FolioPointerBadge: React.FC<{
  chapterNo: string;
  totalLabel: string;
  surface: SignatureSurfaceMode;
  latinFont: string;
}> = ({ chapterNo, totalLabel, surface, latinFont }) => {
  const isPaper = surface === 'paper';
  const stroke = isPaper ? '#0277B5' : '#F5D78E';
  const fill = isPaper ? 'rgba(2, 119, 181, 0.06)' : 'rgba(245, 215, 142, 0.08)';
  const numColor = isPaper ? '#0F2442' : '#F8FAFC';
  const totalColor = isPaper ? '#475569' : '#94A3B8';
  const pathD =
    'M 7.2,2 H 30.8 A 5.2,5.2 0 0 1 36,7.2 V 36 L 30.2,30.2 H 7.2 A 5.2,5.2 0 0 1 2,25 V 7.2 A 5.2,5.2 0 0 1 7.2,2 Z';

  return (
    <div
      dir="ltr"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        direction: 'ltr',
      }}
    >
      <svg
        width={38}
        height={38}
        viewBox="0 0 38 38"
        style={{ display: 'block', flexShrink: 0 }}
        aria-hidden="true"
      >
        <path d={pathD} fill={fill} stroke={stroke} strokeWidth={1.5} strokeLinejoin="round" />
        <text
          x="19"
          y="21"
          textAnchor="middle"
          fill={numColor}
          fontFamily={latinFont}
          fontSize={chapterNo.length >= 3 ? '12.5' : '14.5'}
          fontWeight={800}
          style={{ fontVariantNumeric: 'lining-nums tabular-nums' }}
        >
          {chapterNo}
        </text>
      </svg>
      <span
        style={{
          fontFamily: latinFont,
          fontSize: 18,
          fontWeight: 700,
          color: totalColor,
          fontVariantNumeric: 'lining-nums tabular-nums',
        }}
      >
        {totalLabel}
      </span>
    </div>
  );
};

interface HighlightedWordToken {
  text: string;
  accent: boolean;
}

function tokenizeHeadlineWithHighlight(
  headline: string,
  highlightText?: string
): HighlightedWordToken[] {
  const cleanHeadline = headline.trim();
  if (!cleanHeadline) return [];
  const needle = (highlightText || '').trim();
  const matchStart = needle ? cleanHeadline.indexOf(needle) : -1;
  const matchEnd = matchStart >= 0 ? matchStart + needle.length : -1;

  const tokens: HighlightedWordToken[] = [];
  const wordRe = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = wordRe.exec(cleanHeadline)) !== null) {
    const wStart = m.index;
    const wEnd = wStart + m[0].length;
    const overlaps = matchStart >= 0 && wStart < matchEnd && wEnd > matchStart;
    tokens.push({ text: m[0], accent: overlaps });
  }
  return tokens;
}

/**
 * Primitive 2 — `SeamlessEditorialPlate`:
 * Full-canvas `inset: 35px` chamfer-clipped `9:16` editorial still-life backdrop whose top and bottom
 * edges melt seamlessly into `#0A1628` (`dark`) or `#F3EFE6` (`paper`) via multi-stop CSS `mask-image`
 * + directional upper/lower scrims. Strictly ZERO rectangular border boxes, ZERO L-corner brackets.
 */
export const SeamlessEditorialPlate: React.FC<{
  src: string;
  surface: SignatureSurfaceMode;
  globalFrame: number;
  startFrame: number;
  endFrame: number;
  objectPosition?: string;
  panYOffset?: number;
  upperMeltStopPct?: number;
  lowerSolidStopPct?: number;
  lowerFadeStopPct?: number;
  warmDuskGlow?: boolean;
  staticStill?: boolean;
}> = ({
  src,
  surface,
  globalFrame,
  startFrame,
  endFrame,
  objectPosition = 'center 58%',
  panYOffset = 0,
  upperMeltStopPct = 43,
  lowerSolidStopPct = 13,
  lowerFadeStopPct = 26,
  warmDuskGlow = false,
  staticStill = false,
}) => {
  const safeEnd = Math.max(startFrame + 1, endFrame);
  const minScaleForOffset = 1.025 + Math.abs(panYOffset) / 860;
  const scaleFrom = Math.max(1.025, minScaleForOffset);
  const scaleTo = scaleFrom + 0.065;

  const scale = staticStill
    ? scaleFrom + 0.015
    : interpolate(globalFrame, [startFrame, safeEnd], [scaleFrom, scaleTo], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
  const driftY = staticStill
    ? panYOffset
    : panYOffset +
      interpolate(globalFrame, [startFrame, safeEnd], [13, -13], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
  const driftX = staticStill
    ? 0
    : interpolate(globalFrame, [startFrame, safeEnd], [-5, 5], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

  const isPaper = surface === 'paper';
  const solidHex = isPaper ? '#F3EFE6' : '#0A1628';
  const softRgba86 = isPaper ? 'rgba(243, 239, 230, 0.88)' : 'rgba(10, 22, 40, 0.86)';
  const softRgba0 = isPaper ? 'rgba(243, 239, 230, 0)' : 'rgba(10, 22, 40, 0)';
  const lowerSolid = isPaper ? 'rgba(243, 239, 230, 0.98)' : 'rgba(10, 22, 40, 0.97)';
  const lowerMid = isPaper ? 'rgba(243, 239, 230, 0.82)' : 'rgba(10, 22, 40, 0.80)';

  const maskTopZero = Math.max(0, upperMeltStopPct - 3);
  const maskTopMid = Math.min(92, upperMeltStopPct + 6);
  const maskTopFull = Math.min(96, upperMeltStopPct + 16);
  const maskBotFull = Math.max(maskTopFull + 2, 100 - lowerFadeStopPct);
  const maskBotMid = Math.max(maskBotFull, 100 - Math.max(3, lowerSolidStopPct - 3));
  const cssAlphaMask = `linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0) ${maskTopZero}%, rgba(0,0,0,0.48) ${maskTopMid}%, rgba(0,0,0,1) ${maskTopFull}%, rgba(0,0,0,1) ${maskBotFull}%, rgba(0,0,0,0.24) ${maskBotMid}%, rgba(0,0,0,0) 100%)`;

  return (
    <div
      style={{
        position: 'absolute',
        left: 35,
        right: 35,
        top: 35,
        bottom: 35,
        overflow: 'hidden',
        clipPath: 'polygon(0 0, 100% 0, 100% 100%, 26px 100%, 0 calc(100% - 26px))',
        zIndex: 6,
        pointerEvents: 'none',
      }}
      aria-hidden="true"
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          WebkitMaskImage: cssAlphaMask,
          maskImage: cssAlphaMask,
        }}
      >
        <Img
          src={staticFile(normalizeMediaPath(src))}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition,
            filter: 'blur(0px)',
            transform: `translate3d(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`,
            transformOrigin: '50% 62%',
          }}
        />
      </div>

      {warmDuskGlow ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(ellipse 72% 42% at 50% 64%, rgba(229, 193, 104, 0.14) 0%, rgba(229, 193, 104, 0) 70%)',
            mixBlendMode: isPaper ? 'multiply' : 'screen',
          }}
        />
      ) : null}

      {/* Upper directional scrim dissolving seamlessly into chapter surface */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(180deg, ${solidHex} 0%, ${solidHex} ${upperMeltStopPct}%, ${softRgba86} ${
            upperMeltStopPct + 8
          }%, ${softRgba0} ${upperMeltStopPct + 17}%)`,
        }}
      />

      {/* Quiet lower scrim behind HighlightedCaptionOverlay (bottom: 226px) & Print Footer (bottom: 132px) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(0deg, ${lowerSolid} 0%, ${lowerMid} ${lowerSolidStopPct}%, ${softRgba0} ${lowerFadeStopPct}%)`,
        }}
      />
    </div>
  );
};

/**
 * Primitive 3 — `CenteredEditorialHeader`:
 * Symmetrically center-aligned upper-third editorial typography (`IBM Plex Sans Arabic`, `letterSpacing: "0px"`)
 * clearing `CalibrationArc24` (`left: 152, right: 152`) with 1 decisive keyword accented in Brass (`#C5A059`)
 * on dark chapters or Consultancy Blue (`#0277B5`) on warm cotton paper chapters.
 */
export const CenteredEditorialHeader: React.FC<{
  eyebrow?: string;
  headline: string;
  highlightText?: string;
  subheadline?: string;
  top?: number;
  fontSize?: number;
  localFrame: number;
  fps: number;
  surface: SignatureSurfaceMode;
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
  emblem?: React.ReactNode;
  staticStill?: boolean;
}> = ({
  eyebrow,
  headline,
  highlightText,
  subheadline,
  top = 190,
  fontSize,
  localFrame,
  fps,
  surface,
  brand,
  headingFont,
  latinFont,
  emblem,
  staticStill = false,
}) => {
  const tokens = resolveSurfaceTokens(brand, surface);
  const resolvedFontSize =
    fontSize ?? (headline.length > 58 ? 48 : headline.length > 44 ? 52 : 56);
  const words = tokenizeHeadlineWithHighlight(headline, highlightText);

  const kickerP = staticStill
    ? 1
    : spring({
        frame: Math.max(0, localFrame - 2),
        fps,
        config: INSTITUTIONAL_SPRING,
      });
  const ruleGrow = staticStill
    ? 1
    : interpolate(localFrame, [3, 24], [0, 1], {
        easing: SHUTTER_EASING,
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
  const subP = staticStill
    ? 1
    : spring({
        frame: Math.max(0, localFrame - 18),
        fps,
        config: INSTITUTIONAL_SPRING,
      });

  const keywordColor = tokens.isPaper ? tokens.accent : '#E5C168';

  return (
    <div
      dir={brand.direction}
      style={{
        position: 'absolute',
        top,
        left: 148,
        right: 148,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
      }}
    >
      {emblem ? (
        <div
          style={{
            marginBottom: 10,
            opacity: kickerP,
            transform: `scale(${interpolate(kickerP, [0, 1], [0.92, 1]).toFixed(4)})`,
          }}
        >
          {emblem}
        </div>
      ) : null}

      {eyebrow ? (
        <div
          style={{
            ...ARABIC_TYPOGRAPHY_LOCK,
            fontSize: 22.5,
            fontWeight: 600,
            color: tokens.isPaper ? tokens.brass : '#C5A059',
            marginBottom: 10,
            opacity: kickerP,
            transform: `translateY(${interpolate(kickerP, [0, 1], [10, 0]).toFixed(2)}px)`,
          }}
        >
          <BidiText
            text={eyebrow}
            direction={brand.direction}
            latinFont={latinFont}
            latinWeight={800}
          />
        </div>
      ) : null}

      {/* Centered 1.5px Architectural Accent Hairline */}
      <div
        style={{
          width: 92,
          height: 1.5,
          backgroundColor: tokens.isPaper ? tokens.accent : '#C5A059',
          marginBottom: 14,
          transform: `scaleX(${ruleGrow.toFixed(3)})`,
          transformOrigin: 'center center',
        }}
      />

      <h1
        style={{
          ...ARABIC_TYPOGRAPHY_LOCK,
          fontFamily: headingFont,
          margin: 0,
          fontSize: resolvedFontSize,
          fontWeight: 700,
          lineHeight: 1.22,
          color: tokens.ink,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'baseline',
          columnGap: '0.24em',
          rowGap: '0.08em',
          textShadow: tokens.isPaper ? 'none' : '0 2px 18px rgba(6, 14, 26, 0.72)',
        }}
      >
        {words.map((word, idx) => {
          const wp = staticStill
            ? 1
            : spring({
                frame: Math.max(0, localFrame - (5 + idx * 2)),
                fps,
                config: INSTITUTIONAL_SPRING,
              });
          const wordInk = word.accent ? keywordColor : tokens.ink;
          return (
            <span
              key={`${idx}-${word.text}`}
              style={{
                ...ARABIC_TYPOGRAPHY_LOCK,
                display: 'inline-block',
                color: wordInk,
                opacity: interpolate(wp, [0, 0.45, 1], [0, 1, 1], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                }),
                transform: `translateY(${interpolate(wp, [0, 1], [13, 0]).toFixed(2)}px)`,
              }}
            >
              <BidiText
                text={word.text}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
                latinColor={wordInk}
              />
            </span>
          );
        })}
      </h1>

      {subheadline ? (
        <p
          style={{
            ...ARABIC_TYPOGRAPHY_LOCK,
            margin: '14px 0 0 0',
            maxWidth: 740,
            fontSize: 26,
            fontWeight: 500,
            lineHeight: 1.44,
            color: tokens.muted,
            opacity: subP,
            transform: `translateY(${interpolate(subP, [0, 1], [10, 0]).toFixed(2)}px)`,
          }}
        >
          <BidiText
            text={subheadline}
            direction={brand.direction}
            latinFont={latinFont}
            latinWeight={700}
          />
        </p>
      ) : null}
    </div>
  );
};

/**
 * Primitive 4 — `HighlightedCaptionOverlay`:
 * Brisk single-line 4–6 word unboxed caption strip locked at `bottom: 226px` with dynamic focal
 * keyword accenting (`#F5D78E` / `#C5A059` on dark, `#0277B5` on warm paper). Zero pill, zero box.
 */
export const HighlightedCaptionOverlay: React.FC<{
  globalFrame: number;
  fps: number;
  surface: SignatureSurfaceMode;
  phrases: SignatureCaptionPhrase[];
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
}> = ({ globalFrame, fps, surface, phrases, brand, headingFont, latinFont }) => {
  const currentSec = globalFrame / fps;
  const activePhrase =
    phrases.find((p) => currentSec >= p.startSec - 0.04 && currentSec <= p.endSec + 0.06) ??
    null;
  if (!activePhrase || activePhrase.words.length === 0) return null;

  const isPaper = surface === 'paper';
  const upcomingInk = isPaper ? 'rgba(15, 36, 66, 0.66)' : 'rgba(248, 250, 252, 0.72)';
  const spokenInk = isPaper ? '#0F2442' : '#F8FAFC';
  const focalAccent = isPaper ? '#0277B5' : '#F5D78E';

  const phraseStartFrame = Math.round(activePhrase.startSec * fps);
  const phraseEndFrame = Math.round(activePhrase.endSec * fps);
  const localFrame = Math.max(0, globalFrame - phraseStartFrame);
  const enter = spring({
    frame: localFrame,
    fps,
    config: INSTITUTIONAL_SPRING,
  });
  const fadeOut = interpolate(
    globalFrame,
    [
      Math.max(phraseStartFrame + 4, phraseEndFrame - 5),
      Math.max(phraseStartFrame + 6, phraseEndFrame + 2),
    ],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const charCount = activePhrase.words.reduce((acc, w) => acc + w.text.length, 0);
  const fontSize =
    charCount > 41 ? 30 : charCount > 34 || activePhrase.words.length >= 6 ? 33 : 37;

  return (
    <div
      dir={brand.direction}
      lang={brand.locale}
      style={{
        ...ARABIC_TYPOGRAPHY_LOCK,
        fontFamily: headingFont,
        position: 'absolute',
        left: 72,
        right: 72,
        bottom: 226,
        display: 'flex',
        flexWrap: 'nowrap',
        alignItems: 'baseline',
        justifyContent: 'center',
        columnGap: '0.26em',
        whiteSpace: 'nowrap',
        overflow: 'visible',
        fontSize,
        fontWeight: 700,
        lineHeight: 1.3,
        opacity: Math.min(interpolate(enter, [0, 0.45, 1], [0, 1, 1]), fadeOut),
        transform: `translateY(${interpolate(enter, [0, 1], [8, 0]).toFixed(2)}px)`,
        textShadow: isPaper ? 'none' : '0 2px 18px rgba(4, 10, 20, 0.94)',
        zIndex: 32,
        pointerEvents: 'none',
      }}
    >
      {activePhrase.words.map((w, idx) => {
        const isFocal = Boolean(w.accent);
        const ramp = interpolate(
          currentSec,
          [w.startSec - 0.05, w.startSec + 0.03, w.endSec + 0.08, w.endSec + 0.28],
          [0, 1, 1, isFocal ? 1 : 0.45],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );
        const color = isFocal
          ? interpolateColors(ramp, [0, 0.35, 1], [upcomingInk, focalAccent, focalAccent])
          : interpolateColors(ramp, [0, 0.45, 1], [upcomingInk, spokenInk, focalAccent]);
        const liftY = interpolate(
          currentSec,
          [w.startSec - 0.04, w.startSec + 0.06, w.endSec + 0.14],
          [0, -2.0, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );

        return (
          <span
            key={`${activePhrase.id}-${idx}`}
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              display: 'inline-block',
              color,
              transform: `translateY(${liftY.toFixed(2)}px)`,
            }}
          >
            <BidiText
              text={w.text}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={800}
              latinColor={color}
            />
          </span>
        );
      })}
    </div>
  );
};

/**
 * Chapter 01 Beat 03-04 — Unboxed 1.5px Mid-Screen Mini-Diagram (`top: 454..694px`, clear above lower sculpture).
 */
const HookMiniDiagramOverlay: React.FC<{
  config: SignatureHookMiniDiagramConfig;
  revealProgress: number;
  drawProgress: number;
  surface: SignatureSurfaceMode;
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
}> = ({
  config,
  revealProgress,
  drawProgress,
  surface,
  brand,
  headingFont,
  latinFont,
}) => {
  const isPaper = surface === 'paper';
  const ink = isPaper ? '#0F2442' : '#F8FAFC';
  const muted = isPaper ? '#475569' : '#CBD5E1';
  const brass = isPaper ? '#8C6D2F' : '#F5D78E';
  const sapphire = isPaper ? '#0277B5' : '#38BDF8';
  const hairline = isPaper ? 'rgba(15, 36, 66, 0.22)' : 'rgba(229, 193, 104, 0.30)';

  const xRight = 856;
  const xMid = 462;
  const xLeft = 68;
  const span = xRight - xLeft;

  return (
    <div
      dir={brand.direction}
      style={{
        position: 'absolute',
        top: 456,
        left: 78,
        right: 78,
        opacity: interpolate(revealProgress, [0, 0.4, 1], [0, 1, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        }),
        transform: `translateY(${interpolate(revealProgress, [0, 1], [16, 0]).toFixed(2)}px)`,
      }}
    >
      {/* Top 1px Architectural Boundary Hairline */}
      <div
        style={{
          height: 1,
          width: `${(drawProgress * 100).toFixed(1)}%`,
          backgroundColor: hairline,
          marginInlineStart: 0,
          marginInlineEnd: 'auto',
          marginBottom: 18,
        }}
      />

      {config.kind === 'state-bridge' ? (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1.15fr',
              alignItems: 'baseline',
              columnGap: 14,
              textAlign: 'center',
              marginBottom: 10,
            }}
          >
            <div style={{ ...ARABIC_TYPOGRAPHY_LOCK, fontSize: 23, fontWeight: 600, color: ink }}>
              <BidiText
                text={config.originLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
                latinColor={sapphire}
              />
            </div>
            <div style={{ ...ARABIC_TYPOGRAPHY_LOCK, fontSize: 23, fontWeight: 700, color: sapphire }}>
              <BidiText
                text={config.midLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
                latinColor={sapphire}
              />
            </div>
            <div style={{ ...ARABIC_TYPOGRAPHY_LOCK, fontSize: 24, fontWeight: 700, color: brass }}>
              <BidiText
                text={config.terminalLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
                latinColor={brass}
              />
            </div>
          </div>

          <svg
            viewBox="0 0 924 72"
            width={924}
            height={72}
            direction="ltr"
            style={{ display: 'block', overflow: 'visible', direction: 'ltr' }}
            aria-hidden="true"
          >
            <line x1={xLeft} y1={32} x2={xRight} y2={32} stroke={hairline} strokeWidth={1.5} />
            <line
              x1={xRight}
              y1={32}
              x2={xRight - span * drawProgress}
              y2={32}
              stroke={drawProgress > 0.72 ? brass : sapphire}
              strokeWidth={2.8}
            />
            <circle cx={xRight} cy={32} r={6} fill={isPaper ? '#F3EFE6' : '#0A1628'} stroke={sapphire} strokeWidth={2} />
            <circle
              cx={xMid}
              cy={32}
              r={7}
              fill={isPaper ? '#F3EFE6' : '#0A1628'}
              stroke={drawProgress >= 0.48 ? sapphire : hairline}
              strokeWidth={2}
            />
            <circle
              cx={xLeft}
              cy={32}
              r={10}
              fill={isPaper ? '#F3EFE6' : '#0A1628'}
              stroke={drawProgress >= 0.9 ? brass : hairline}
              strokeWidth={2.2}
            />
            {drawProgress >= 0.9 ? <circle cx={xLeft} cy={32} r={4} fill={brass} /> : null}
            {config.datumTag ? (
              <text
                x={xMid}
                y={64}
                textAnchor="middle"
                fontFamily={latinFont}
                fontSize="15.5"
                fontWeight={800}
                fill={brass}
                letterSpacing="1.2px"
                style={{ fontVariantNumeric: 'lining-nums tabular-nums', direction: 'ltr' }}
              >
                {config.datumTag}
              </text>
            ) : null}
          </svg>
        </>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              marginBottom: 10,
            }}
          >
            <span style={{ ...ARABIC_TYPOGRAPHY_LOCK, fontSize: 24, fontWeight: 600, color: ink }}>
              <BidiText
                text={config.originLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
              />
            </span>
            <span style={{ ...ARABIC_TYPOGRAPHY_LOCK, fontSize: 25, fontWeight: 700, color: brass }}>
              <BidiText
                text={config.terminalLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
                latinColor={brass}
              />
            </span>
          </div>

          <svg
            viewBox="0 0 924 84"
            width={924}
            height={84}
            direction="ltr"
            style={{ display: 'block', overflow: 'visible', direction: 'ltr' }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="sig_hook_thresh" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#0277B5" />
                <stop offset="68%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#F5D78E" />
              </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const tx = xRight - t * span;
              const isGate = t === 0.75 || t === 1;
              return (
                <line
                  key={t}
                  x1={tx}
                  y1={isGate ? 14 : 24}
                  x2={tx}
                  y2={isGate ? 56 : 46}
                  stroke={t === 1 ? brass : hairline}
                  strokeWidth={t === 1 ? 2.3 : 1.2}
                />
              );
            })}
            <line x1={xLeft} y1={35} x2={xRight} y2={35} stroke={hairline} strokeWidth={1.6} />
            <rect
              x={xRight - span * 0.76 * drawProgress}
              y={29}
              width={span * 0.76 * drawProgress}
              height={12}
              fill="url(#sig_hook_thresh)"
            />
            {/* Shortfall dashed deficit zone between 0.76 cap and 1.00 required threshold */}
            {drawProgress > 0.72 ? (
              <g opacity={interpolate(drawProgress, [0.72, 1], [0, 1])}>
                <rect
                  x={xLeft}
                  y={27}
                  width={span * 0.24}
                  height={16}
                  fill="none"
                  stroke={brass}
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <text
                  x={xLeft + span * 0.12}
                  y={74}
                  textAnchor="middle"
                  fontFamily={headingFont}
                  fontSize="19"
                  fontWeight={700}
                  fill={brass}
                >
                  {config.midLabel}
                </text>
              </g>
            ) : null}
            {config.datumTag ? (
              <text
                x={xRight}
                y={73}
                textAnchor="end"
                fontFamily={latinFont}
                fontSize="15"
                fontWeight={800}
                fill={sapphire}
                letterSpacing="1.1px"
                style={{ fontVariantNumeric: 'lining-nums tabular-nums', direction: 'ltr' }}
              >
                {config.datumTag}
              </text>
            ) : null}
          </svg>
        </>
      )}

      {config.caption ? (
        <div
          style={{
            ...ARABIC_TYPOGRAPHY_LOCK,
            marginTop: 10,
            paddingTop: 10,
            borderTop: `1px solid ${hairline}`,
            fontSize: 23.5,
            fontWeight: 500,
            color: muted,
            textAlign: 'center',
          }}
        >
          <BidiText
            text={config.caption}
            direction={brand.direction}
            latinFont={latinFont}
            latinWeight={700}
          />
        </div>
      ) : null}
    </div>
  );
};

function resolveChapterBeatFrames(
  chapter: SignatureChapterSpec,
  startFrame: number,
  durationInFrames: number,
  fps: number,
  defaultRatios: number[]
): number[] {
  if (Array.isArray(chapter.beatTimesSec) && chapter.beatTimesSec.length > 0) {
    return defaultRatios.map((fallbackRatio, idx) => {
      const tSec = chapter.beatTimesSec?.[idx];
      if (typeof tSec === 'number' && Number.isFinite(tSec)) {
        return Math.max(0, Math.round(tSec * fps) - startFrame);
      }
      return Math.round(durationInFrames * fallbackRatio);
    });
  }
  return defaultRatios.map((r) => Math.round(durationInFrames * r));
}

/**
 * Chapter 02 Variant A — Progressive 4-Beat Swiss 5-Day Statutory Countdown Timeline SVG (`top: 382..836px`
 * on `#F3EFE6` Warm Cotton Paper, strictly above the melted warm-travertine sculpture at `y = 890..1620px`).
 */
const StatutoryCountdownDiagram: React.FC<{
  chapter: SignatureChapterSpec;
  config: StatutoryCountdownDiagramConfig;
  startFrame: number;
  localFrame: number;
  durationInFrames: number;
  fps: number;
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
}> = ({
  chapter,
  config,
  startFrame,
  localFrame,
  durationInFrames,
  fps,
  brand,
  headingFont,
  latinFont,
}) => {
  const totalDays = Math.max(3, Math.min(7, config.totalDays ?? 5));
  const dayPrefix = config.dayPrefix || 'اليوم';
  const navy = '#0F2442';
  const sapphire = '#0277B5';
  const brass = '#7A5C1E';
  const brassFill = 'rgba(197, 160, 89, 0.20)';
  const hairline = 'rgba(15, 36, 66, 0.18)';

  // 4 progressive voice-synced beats: Beat 1 (Arrival), Beat 2 (5-Day Sweep), Beat 3 (Day 5 Deemed Lock), Beat 4 (Consequence Strip)
  const [b1F, b2F, b3F, b4F] = resolveChapterBeatFrames(
    chapter,
    startFrame,
    durationInFrames,
    fps,
    [0.03, 0.23, 0.52, 0.74]
  );

  const beat1P = spring({ frame: Math.max(0, localFrame - b1F), fps, config: INSTITUTIONAL_SPRING });
  const sweepSpan = Math.max(28, b3F - b2F);
  const progress =
    localFrame < b2F
      ? 0
      : interpolate(localFrame, [b2F, b2F + sweepSpan], [0, 1], {
          easing: SHUTTER_EASING,
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
  const beat3P =
    localFrame < b3F - 4
      ? 0
      : spring({ frame: Math.max(0, localFrame - b3F), fps, config: INSTITUTIONAL_SPRING });
  const beat4P =
    localFrame < b4F - 2
      ? 0
      : spring({ frame: Math.max(0, localFrame - b4F), fps, config: INSTITUTIONAL_SPRING });
  const beat4Wipe =
    localFrame < b4F
      ? 0
      : interpolate(localFrame, [b4F, b4F + 22], [0, 1], {
          easing: SHUTTER_EASING,
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });

  const xStart = 838;
  const xEnd = 106;
  const caliperX = interpolate(progress, [0, 1], [xStart, xEnd]);
  const activeDayIdx = Math.min(totalDays - 1, Math.floor(progress * totalDays * 0.999));
  const clockSweepDeg =
    localFrame >= b4F
      ? interpolate(localFrame, [b4F, durationInFrames], [0, 250], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 0;

  return (
    <div
      style={{
        position: 'absolute',
        top: 382,
        left: 68,
        right: 68,
        height: 454,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Beat 1 — Arrival / Sealed Inbox Status Strip */}
      <div
        dir={brand.direction}
        style={{
          borderTop: `1.5px solid ${navy}`,
          borderBottom: `1px solid ${hairline}`,
          padding: '13px 4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          opacity: beat1P,
          transform: `translateY(${interpolate(beat1P, [0, 1], [10, 0]).toFixed(2)}px)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <svg width={44} height={34} viewBox="0 0 52 40" fill="none" aria-hidden="true">
            <rect x="2" y="4" width="48" height="32" stroke={navy} strokeWidth="1.5" />
            <path d="M2 5L26 23L50 5" stroke={navy} strokeWidth="1.5" />
            <circle cx="26" cy="22" r="5.5" fill="#F3EFE6" stroke={brass} strokeWidth="1.6" />
            <circle cx="26" cy="22" r="2" fill={brass} />
          </svg>
          <span
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              fontFamily: headingFont,
              fontSize: 25,
              fontWeight: 700,
              color: navy,
            }}
          >
            <BidiText
              text={config.sealStatusLabel}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={800}
              latinColor={sapphire}
            />
          </span>
        </div>

        <span
          style={{
            fontFamily: latinFont,
            fontSize: 20,
            fontWeight: 800,
            color: progress >= 0.94 ? brass : sapphire,
            direction: 'ltr',
            fontVariantNumeric: 'lining-nums tabular-nums',
          }}
        >
          {String(activeDayIdx + 1).padStart(2, '0')} / {String(totalDays).padStart(2, '0')}
        </span>
      </div>

      {/* Beat 2 & Beat 3 — 5-Day Swiss Caliper Countdown Axis + Deemed-Receipt Verdict */}
      <div style={{ position: 'relative', width: 944, height: 222 }}>
        <svg
          viewBox="0 0 944 176"
          width={944}
          height={176}
          style={{ display: 'block', overflow: 'visible', direction: 'ltr' }}
        >
          {Array.from({ length: 41 }).map((_, idx) => {
            const x = xEnd + ((xStart - xEnd) * idx) / 40;
            const major = idx % 10 === 0;
            return (
              <line
                key={idx}
                x1={x}
                y1={major ? 72 : 80}
                x2={x}
                y2={major ? 108 : 100}
                stroke={navy}
                strokeOpacity={major ? 0.42 : 0.16}
                strokeWidth={major ? 1.4 : 1}
              />
            );
          })}

          <line x1={xEnd} y1={90} x2={xStart} y2={90} stroke={navy} strokeOpacity={0.25} strokeWidth={1.5} />
          <line
            x1={xStart}
            y1={90}
            x2={caliperX}
            y2={90}
            stroke={progress >= 0.94 ? brass : sapphire}
            strokeWidth={3.2}
          />

          {Array.from({ length: totalDays }).map((_, i) => {
            const ratio = i / (totalDays - 1);
            const cx = xStart - (xStart - xEnd) * ratio;
            const reached = progress >= ratio - 0.02;
            const isTerminal = i === totalDays - 1;
            const numStr = String(i + 1).padStart(2, '0');
            const nodeStroke = isTerminal && reached ? brass : reached ? sapphire : navy;

            return (
              <g key={i}>
                <circle
                  cx={cx}
                  cy={90}
                  r={isTerminal ? 17 : 12}
                  fill={reached && isTerminal ? brassFill : '#F3EFE6'}
                  stroke={nodeStroke}
                  strokeWidth={isTerminal ? 2.2 : 1.6}
                />
                {reached ? (
                  <circle cx={cx} cy={90} r={isTerminal ? 6 : 4.2} fill={nodeStroke} />
                ) : null}

                <text
                  x={cx}
                  y={42}
                  textAnchor="middle"
                  fontFamily={latinFont}
                  fontSize={isTerminal ? '28' : '24'}
                  fontWeight={800}
                  fill={reached ? (isTerminal ? brass : navy) : 'rgba(15,36,66,0.42)'}
                  style={{ fontVariantNumeric: 'lining-nums tabular-nums', direction: 'ltr' }}
                >
                  {numStr}
                </text>

                <text
                  x={cx}
                  y={144}
                  textAnchor="middle"
                  fontFamily={headingFont}
                  fontSize={isTerminal ? '20' : '18.5'}
                  fontWeight={isTerminal ? 700 : 600}
                  fill={reached ? navy : 'rgba(15,36,66,0.50)'}
                >
                  {dayPrefix}
                </text>
              </g>
            );
          })}

          {localFrame >= b2F - 2 ? (
            <g transform={`translate(${caliperX.toFixed(2)}, 90)`}>
              <line x1={0} y1={-30} x2={0} y2={30} stroke={brass} strokeWidth={1.8} />
              <path d="M -8 -32 H 8 L 0 -21 Z" fill={brass} />
              <path d="M -8 32 H 8 L 0 21 Z" fill={brass} />
            </g>
          ) : null}
        </svg>

        {/* Beat 3 — Day 05 Deemed-Receipt Legal Verdict */}
        {beat3P > 0.01 ? (
          <div
            dir={brand.direction}
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              fontFamily: headingFont,
              marginTop: 2,
              fontSize: 27,
              fontWeight: 700,
              color: brass,
              textAlign: 'center',
              opacity: beat3P,
              transform: `translateY(${interpolate(beat3P, [0, 1], [10, 0]).toFixed(2)}px)`,
            }}
          >
            <BidiText
              text={config.terminalTag}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={800}
              latinColor={brass}
            />
          </div>
        ) : null}
      </div>

      {/* Beat 4 — 1.5px-Ruled Objection Expiry Consequence Strip */}
      <div
        dir={brand.direction}
        style={{
          borderTop: `1.5px solid rgba(2, 119, 181, 0.55)`,
          borderBottom: `1.5px solid rgba(122, 92, 30, 0.55)`,
          padding: '15px 6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 18,
          opacity: beat4P,
          clipPath: `inset(0 0 0 ${((1 - beat4Wipe) * 100).toFixed(2)}%)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <IconHairlineCross color={sapphire} size={26} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span
              style={{
                ...ARABIC_TYPOGRAPHY_LOCK,
                fontFamily: headingFont,
                fontSize: 26,
                fontWeight: 700,
                color: navy,
                lineHeight: 1.28,
              }}
            >
              <BidiText
                text={config.clockActiveLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
                latinColor={sapphire}
              />
            </span>
            {config.footnote ? (
              <span
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  fontFamily: headingFont,
                  fontSize: 21,
                  fontWeight: 500,
                  color: '#475569',
                }}
              >
                <BidiText
                  text={config.footnote}
                  direction={brand.direction}
                  latinFont={latinFont}
                  latinWeight={700}
                />
              </span>
            ) : null}
          </div>
        </div>

        <svg width={58} height={58} viewBox="0 0 104 104" fill="none" aria-hidden="true">
          <circle cx="52" cy="52" r="45" stroke={navy} strokeWidth="2.2" />
          <circle cx="52" cy="52" r="37" stroke={brass} strokeWidth="1.6" strokeDasharray="4 6" />
          <line x1="52" y1="52" x2="52" y2="26" stroke={navy} strokeWidth="2.6" strokeLinecap="round" />
          <g transform={`rotate(${clockSweepDeg.toFixed(1)} 52 52)`}>
            <line x1="52" y1="56" x2="52" y2="16" stroke={brass} strokeWidth="2.6" strokeLinecap="round" />
          </g>
          <circle cx="52" cy="52" r="4" fill={brass} />
        </svg>
      </div>
    </div>
  );
};

/**
 * Chapter 02 Variant B — Progressive 4-Beat Swiss Passport Horizon Alignment Bar SVG (`top: 382..838px`
 * on `#F3EFE6` Warm Cotton Paper, strictly above the melted family sapphire-crystal sculpture).
 */
const HorizonAlignmentDiagram: React.FC<{
  chapter: SignatureChapterSpec;
  config: HorizonAlignmentDiagramConfig;
  startFrame: number;
  localFrame: number;
  durationInFrames: number;
  fps: number;
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
}> = ({
  chapter,
  config,
  startFrame,
  localFrame,
  durationInFrames,
  fps,
  brand,
  headingFont,
  latinFont,
}) => {
  const navy = '#0F2442';
  const sapphire = '#0277B5';
  const brass = '#8C6D2F';
  const warningCrimson = '#9E1B24';
  const hairline = 'rgba(15, 36, 66, 0.18)';

  // 4 progressive voice-synced beats: Beat 1 (+60d Datum Rule), Beat 2 (Track 1 Compliant), Beat 3 (Track 2 Shortfall), Beat 4 (Truncation Strip)
  const [b1F, b2F, b3F, b4F] = resolveChapterBeatFrames(
    chapter,
    startFrame,
    durationInFrames,
    fps,
    [0.03, 0.27, 0.54, 0.76]
  );

  const datumP = spring({ frame: Math.max(0, localFrame - b1F), fps, config: INSTITUTIONAL_SPRING });
  const trackTriggerFrames = [b2F, b3F];
  const beat4P =
    localFrame < b4F - 2
      ? 0
      : spring({ frame: Math.max(0, localFrame - b4F), fps, config: INSTITUTIONAL_SPRING });
  const beat4Wipe =
    localFrame < b4F
      ? 0
      : interpolate(localFrame, [b4F, b4F + 22], [0, 1], {
          easing: SHUTTER_EASING,
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });

  const barRightX = 916;
  const maxSpanPx = 840;
  const requiredBasePx = Math.round(maxSpanPx * 0.72);
  const requiredBufferPx = Math.round(maxSpanPx * 0.2);
  const datumX = barRightX - requiredBasePx - requiredBufferPx;

  return (
    <div
      style={{
        position: 'absolute',
        top: 382,
        left: 68,
        right: 68,
        height: 454,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Beat 1 — Top Statutory Datum Legend */}
      <div
        dir={brand.direction}
        style={{
          borderTop: `1.5px solid ${navy}`,
          borderBottom: `1px solid ${hairline}`,
          padding: '12px 4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 21.5,
          fontWeight: 600,
          color: navy,
          opacity: datumP,
          transform: `translateY(${interpolate(datumP, [0, 1], [10, 0]).toFixed(2)}px)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span style={{ width: 18, height: 9, backgroundColor: sapphire, display: 'inline-block' }} />
            <span>
              <BidiText text={config.baseSegmentLabel} direction={brand.direction} latinFont={latinFont} />
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span style={{ width: 18, height: 9, backgroundColor: brass, display: 'inline-block' }} />
            <span style={{ color: brass, fontWeight: 700 }}>
              <BidiText
                text={config.bufferSegmentLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
                latinColor={brass}
              />
            </span>
          </div>
        </div>

        <span style={{ color: brass, fontWeight: 700 }}>
          <BidiText
            text={config.datumLabel}
            direction={brand.direction}
            latinFont={latinFont}
            latinWeight={800}
            latinColor={brass}
          />
        </span>
      </div>

      {/* Beat 2 & Beat 3 — Progressive Dual Family Passport Alignment Tracks */}
      <div
        style={{
          position: 'relative',
          width: 944,
          height: 300,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-around',
        }}
      >
        <svg
          viewBox="0 0 944 300"
          width={944}
          height={300}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', direction: 'ltr' }}
          aria-hidden="true"
        >
          <line
            x1={barRightX - requiredBasePx}
            y1={8}
            x2={barRightX - requiredBasePx}
            y2={292}
            stroke={navy}
            strokeOpacity={0.22}
            strokeWidth={1.3}
            strokeDasharray="5 5"
          />
          <g opacity={datumP}>
            <line
              x1={datumX}
              y1={4}
              x2={datumX}
              y2={294}
              stroke={brass}
              strokeWidth={2.2}
              strokeDasharray="7 5"
            />
            <path d={`M ${datumX - 8} 4 H ${datumX + 8} L ${datumX} 17 Z`} fill={brass} />
          </g>
        </svg>

        {config.tracks.slice(0, 2).map((track, idx) => {
          const trigF = trackTriggerFrames[idx] ?? b2F;
          const visible = localFrame >= trigF - 2;
          const rowSpring = visible
            ? spring({
                frame: Math.max(0, localFrame - trigF),
                fps,
                config: INSTITUTIONAL_SPRING,
              })
            : 0;
          const baseW = Math.max(
            24,
            Math.round(requiredBasePx * Math.min(1.05, track.baseRatio) * rowSpring)
          );
          const bufW = Math.max(
            0,
            Math.round(requiredBufferPx * Math.min(1.25, track.bufferRatio) * rowSpring)
          );
          const baseX = barRightX - baseW;
          const bufX = baseX - bufW;
          const isCompliant = track.status === 'compliant';
          const statusColor = isCompliant ? brass : warningCrimson;

          return (
            <div
              key={idx}
              dir={brand.direction}
              style={{
                position: 'relative',
                zIndex: 2,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '2px 28px',
                opacity: rowSpring,
                transform: `translateY(${interpolate(rowSpring, [0, 1], [12, 0]).toFixed(2)}px)`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span
                  style={{
                    ...ARABIC_TYPOGRAPHY_LOCK,
                    fontFamily: headingFont,
                    fontSize: 25,
                    fontWeight: 700,
                    color: navy,
                  }}
                >
                  <BidiText
                    text={track.label}
                    direction={brand.direction}
                    latinFont={latinFont}
                    latinWeight={800}
                  />
                </span>
                <div
                  style={{
                    ...ARABIC_TYPOGRAPHY_LOCK,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 22.5,
                    fontWeight: 700,
                    color: statusColor,
                  }}
                >
                  {isCompliant ? (
                    <IconHairlineCheck color={brass} size={20} />
                  ) : (
                    <IconHairlineCross color={warningCrimson} size={19} />
                  )}
                  <span>
                    <BidiText
                      text={track.verdictTag}
                      direction={brand.direction}
                      latinFont={latinFont}
                      latinWeight={800}
                      latinColor={statusColor}
                    />
                  </span>
                </div>
              </div>

              <svg
                viewBox="0 0 944 46"
                width={944}
                height={46}
                style={{ display: 'block', marginInlineStart: -28, direction: 'ltr', overflow: 'visible' }}
              >
                <line x1={28} y1={23} x2={barRightX} y2={23} stroke={navy} strokeOpacity={0.15} strokeWidth={1.4} />
                <rect
                  x={datumX}
                  y={6}
                  width={barRightX - datumX}
                  height={34}
                  fill="#F3EFE6"
                  fillOpacity={0.55}
                  stroke={navy}
                  strokeOpacity={0.2}
                  strokeWidth={1.1}
                />
                <rect
                  x={baseX}
                  y={6}
                  width={baseW}
                  height={34}
                  fill={isCompliant ? sapphire : 'rgba(15, 36, 66, 0.82)'}
                />
                {bufW > 0 ? <rect x={bufX} y={6} width={bufW} height={34} fill={brass} /> : null}
                {!isCompliant && rowSpring > 0.65 ? (
                  <rect
                    x={datumX}
                    y={6}
                    width={Math.max(12, bufX - datumX)}
                    height={34}
                    fill="rgba(158, 27, 36, 0.11)"
                    stroke={warningCrimson}
                    strokeWidth={1.6}
                    strokeDasharray="4 4"
                    opacity={interpolate(rowSpring, [0.65, 1], [0, 1])}
                  />
                ) : null}
              </svg>
            </div>
          );
        })}
      </div>

      {/* Beat 4 — Bottom 1.5px-Ruled Truncation Consequence Band */}
      {config.footnote ? (
        <div
          dir={brand.direction}
          style={{
            borderTop: `1.5px solid rgba(2, 119, 181, 0.55)`,
            borderBottom: `1.5px solid rgba(140, 109, 47, 0.55)`,
            padding: '14px 6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            opacity: beat4P,
            clipPath: `inset(0 0 0 ${((1 - beat4Wipe) * 100).toFixed(2)}%)`,
          }}
        >
          <IconHairlineCross color={warningCrimson} size={23} />
          <span
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              fontFamily: headingFont,
              fontSize: 25,
              fontWeight: 700,
              color: navy,
              lineHeight: 1.32,
              textAlign: 'center',
            }}
          >
            <BidiText
              text={config.footnote}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={800}
              latinColor={sapphire}
            />
          </span>
        </div>
      ) : null}
    </div>
  );
};

/**
 * Primitive 5 — `ClimaxClosingChapter` (`04 / 04`):
 * Full photographic dark or warm-paper closing stage over `SeamlessEditorialPlate`, featuring centered
 * linear legal emblem (`IconCaliperAttorneySeal` / `IconSovereignLegalShield`), centered keyword-accented
 * headline, `1.5px`-ruled 3-pillar `/` summary bar, and progressive `1.05x` optical-push contact reveal.
 * Permanently replaces any bald white logo-only end card.
 */
export const ClimaxClosingChapter: React.FC<{
  chapter: SignatureChapterSpec;
  startFrame: number;
  localFrame: number;
  durationInFrames: number;
  fps: number;
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
  domain: string;
  phone: string;
}> = ({
  chapter,
  startFrame,
  localFrame,
  durationInFrames,
  fps,
  brand,
  headingFont,
  latinFont,
  domain,
  phone,
}) => {
  const tokens = resolveSurfaceTokens(brand, chapter.surface);
  const [b1F, b2F, b3F] = resolveChapterBeatFrames(
    chapter,
    startFrame,
    durationInFrames,
    fps,
    [0.02, 0.31, 0.57]
  );

  const emblemP = spring({
    frame: Math.max(0, localFrame - b1F),
    fps,
    config: INSTITUTIONAL_SPRING,
  });
  const stripVisible = localFrame >= b2F - 2;
  const stripP = stripVisible
    ? spring({ frame: Math.max(0, localFrame - b2F), fps, config: INSTITUTIONAL_SPRING })
    : 0;
  const stripWipe = stripVisible
    ? interpolate(localFrame, [b2F, b2F + 22], [0, 1], {
        easing: SHUTTER_EASING,
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  const ctaVisible = localFrame >= b3F - 2;
  const ctaP = ctaVisible
    ? spring({ frame: Math.max(0, localFrame - b3F), fps, config: INSTITUTIONAL_SPRING })
    : 0;
  const ctaScale = interpolate(ctaP, [0, 1], [0.97, 1.05]);

  const emblemKind: SignatureLegalEmblem = chapter.legalEmblem || 'caliper-seal';
  const emblemPrimary = tokens.isPaper ? tokens.accent : '#F5D78E';
  const emblemSecondary = tokens.isPaper ? tokens.brass : '#38BDF8';
  const emblemNode =
    emblemKind === 'sovereign-shield' ? (
      <IconSovereignLegalShield
        color={emblemPrimary}
        accentColor={emblemSecondary}
        size={66}
        drawProgress={emblemP}
      />
    ) : (
      <IconCaliperAttorneySeal
        color={emblemPrimary}
        accentColor={emblemSecondary}
        surfaceFill={tokens.solidBg}
        size={66}
        caliperProgress={emblemP}
      />
    );

  const summaryItems =
    chapter.monocleStrip && chapter.monocleStrip.length >= 2 ? chapter.monocleStrip : null;
  const ctaHeading = chapter.ctaPrompt || chapter.authorityLine || '';

  return (
    <>
      {/* Beat 1 — Centered Legal Emblem + Centered Eyebrow + Keyword-Accented Closing Headline */}
      <CenteredEditorialHeader
        eyebrow={chapter.eyebrow}
        headline={chapter.headline}
        highlightText={chapter.highlightText}
        subheadline={chapter.subheadline}
        top={180}
        fontSize={chapter.headline.length > 48 ? 48 : 52}
        localFrame={localFrame}
        fps={fps}
        surface={chapter.surface}
        brand={brand}
        headingFont={headingFont}
        latinFont={latinFont}
        emblem={emblemNode}
      />

      {/* Beat 2 — 1.5px-Ruled 3-Pillar Slash Summary Bar (`top: 506px`) */}
      {summaryItems && stripVisible ? (
        <div
          dir={brand.direction}
          style={{
            position: 'absolute',
            top: 508,
            left: 74,
            right: 74,
            borderTop: `1.5px solid ${tokens.strongRule}`,
            borderBottom: `1.5px solid ${
              tokens.isPaper ? 'rgba(140, 109, 47, 0.52)' : 'rgba(229, 193, 104, 0.48)'
            }`,
            padding: '15px 6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 24,
            fontWeight: 700,
            color: tokens.ink,
            opacity: stripP,
            clipPath: `inset(0 0 0 ${((1 - stripWipe) * 100).toFixed(2)}%)`,
          }}
        >
          {summaryItems.map((entry, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 ? (
                <span style={{ color: tokens.brass, fontFamily: latinFont, fontWeight: 500 }}>
                  /
                </span>
              ) : null}
              <span
                style={{
                  color:
                    idx === summaryItems.length - 1
                      ? tokens.isPaper
                        ? tokens.accent
                        : '#F5D78E'
                      : tokens.ink,
                }}
              >
                <BidiText
                  text={entry}
                  direction={brand.direction}
                  latinFont={latinFont}
                  latinWeight={800}
                />
              </span>
            </React.Fragment>
          ))}
        </div>
      ) : null}

      {/* Beat 3 — Progressive 1.05x Optical-Push Unboxed Contact Lockup (`top: 604px`, clear above lower plate) */}
      {ctaVisible ? (
        <div
          dir={brand.direction}
          style={{
            position: 'absolute',
            top: summaryItems ? 604 : 526,
            left: 72,
            right: 72,
            padding: '14px 0',
            background: tokens.isPaper
              ? 'radial-gradient(ellipse 74% 68% at 50% 52%, rgba(243, 239, 230, 0.84) 0%, rgba(243, 239, 230, 0) 100%)'
              : 'radial-gradient(ellipse 74% 68% at 50% 52%, rgba(10, 22, 40, 0.78) 0%, rgba(10, 22, 40, 0) 100%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            opacity: interpolate(ctaP, [0, 0.45, 1], [0, 1, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            }),
            transform: `translateY(${interpolate(ctaP, [0, 1], [14, 0]).toFixed(2)}px) scale(${ctaScale.toFixed(4)})`,
            transformOrigin: '50% 50%',
            zIndex: 25,
          }}
        >
          <div
            style={{
              width: 210,
              height: 1.25,
              backgroundColor: tokens.isPaper ? tokens.brass : 'rgba(245, 215, 142, 0.62)',
            }}
          />

          {ctaHeading ? (
            <div
              style={{
                ...ARABIC_TYPOGRAPHY_LOCK,
                fontSize: 28.5,
                fontWeight: 700,
                color: tokens.ink,
                textAlign: 'center',
                textShadow: tokens.isPaper ? 'none' : '0 2px 18px rgba(4, 10, 20, 0.94)',
              }}
            >
              <BidiText
                text={ctaHeading}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
              />
            </div>
          ) : null}

          <div
            dir="ltr"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 18,
              direction: 'ltr',
              fontSize: 31,
              fontWeight: 800,
              color: tokens.isPaper ? tokens.ink : '#F5D78E',
              textShadow: tokens.isPaper ? 'none' : '0 2px 20px rgba(4, 10, 20, 0.96)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <IconMeridianGlobeHairline
                color={tokens.isPaper ? tokens.brass : '#F5D78E'}
                size={25}
                strokeWidth={1.65}
              />
              <bdi
                dir="ltr"
                style={{
                  fontFamily: latinFont,
                  fontWeight: 800,
                  color: tokens.isPaper ? tokens.accent : '#F5D78E',
                  letterSpacing: '0px',
                  fontVariantNumeric: 'lining-nums tabular-nums',
                }}
              >
                {domain}
              </bdi>
            </div>

            {phone ? (
              <>
                <span style={{ color: tokens.brass, fontSize: 25 }}>•</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <IconWhatsappHairline
                    color={tokens.isPaper ? tokens.accent : '#F5D78E'}
                    size={25}
                    strokeWidth={1.65}
                  />
                  <bdi
                    dir="ltr"
                    style={{
                      fontFamily: latinFont,
                      fontWeight: 800,
                      color: tokens.isPaper ? tokens.ink : '#F5D78E',
                      letterSpacing: '0px',
                      fontVariantNumeric: 'lining-nums tabular-nums',
                    }}
                  >
                    {phone}
                  </bdi>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
};

/**
 * Primitive 6 — `CurtainShutterWipe`:
 * Physical `11-frame` horizontal (`RTL`) or vertical (`top-to-bottom`) full-frame paper/ink curtain wipe
 * led by a `1.5px` crisp accent rule (`#C5A059` Brass / `#0277B5` Consultancy Blue).
 */
export const CurtainShutterWipe: React.FC<{
  mode?: SignatureCurtainTransition;
  progress: number;
  direction: ResolvedMotionBrand['direction'];
  shutterEdgeColor: string;
  outgoingNode: React.ReactNode;
  incomingNode: React.ReactNode;
}> = ({
  mode = 'shutter',
  progress,
  direction,
  shutterEdgeColor,
  outgoingNode,
  incomingNode,
}) => {
  if (mode === 'optical-defocus') {
    const active = progress < 0.5 ? outgoingNode : incomingNode;
    const blurPx =
      progress < 0.5
        ? interpolate(progress, [0, 0.5], [0, 9])
        : interpolate(progress, [0.5, 1], [9, 0]);
    return <AbsoluteFill style={{ filter: `blur(${blurPx.toFixed(2)}px)` }}>{active}</AbsoluteFill>;
  }

  const wipePct = progress * 100;
  const outScale = interpolate(progress, [0, 1], [1, 1.034]);
  const inScale = interpolate(progress, [0, 1], [1.026, 1]);
  const isVertical = mode === 'curtain-vertical';
  const ruleTopPx = 34 + 1852 * progress;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${outScale.toFixed(4)})` }}>
        {outgoingNode}
      </AbsoluteFill>

      <AbsoluteFill
        style={{
          clipPath: isVertical
            ? `inset(0 0 ${(100 - wipePct).toFixed(2)}% 0)`
            : direction === 'rtl'
              ? `inset(0 0 0 ${(100 - wipePct).toFixed(2)}%)`
              : `inset(0 ${(100 - wipePct).toFixed(2)}% 0 0)`,
        }}
      >
        <AbsoluteFill style={{ transform: `scale(${inScale.toFixed(4)})` }}>
          {incomingNode}
        </AbsoluteFill>
      </AbsoluteFill>

      {isVertical ? (
        <div
          style={{
            position: 'absolute',
            left: 34,
            right: 34,
            top: `${ruleTopPx.toFixed(2)}px`,
            height: 1.75,
            backgroundColor: '#C5A059',
            boxShadow: '0 0 20px rgba(197, 160, 89, 0.52)',
            zIndex: 60,
            pointerEvents: 'none',
          }}
        />
      ) : (
        <div
          style={{
            position: 'absolute',
            top: 34,
            bottom: 34,
            ...(direction === 'rtl'
              ? { right: `${wipePct.toFixed(2)}%` }
              : { left: `${wipePct.toFixed(2)}%` }),
            width: 1.75,
            backgroundColor: shutterEdgeColor,
            boxShadow: '0 0 20px rgba(10, 22, 40, 0.42)',
            zIndex: 60,
            pointerEvents: 'none',
          }}
        />
      )}
    </AbsoluteFill>
  );
};

function defaultUpperMeltForChapter(kind: SignatureChapterSpec['kind']): number {
  switch (kind) {
    case 'hook-plate':
      return 41;
    case 'swiss-diagram':
      return 48;
    case 'protocol-plate':
      return 48;
    case 'closing-folio':
      return 45;
  }
}

/**
 * Renders the outer `Signature Hybrid` print frame + single chapter surface with `SeamlessEditorialPlate`.
 */
const SignatureChapterCanvas: React.FC<{
  chapter: SignatureChapterSpec;
  totalChaptersLabel: string;
  globalFrame: number;
  totalFrames: number;
  fps: number;
  brand: ResolvedMotionBrand;
  wordPhrases: SignatureCaptionPhrase[];
  subBeatTimestampsSec?: number[];
  uid: string;
  isStaticCover?: boolean;
}> = ({
  chapter,
  totalChaptersLabel,
  globalFrame,
  totalFrames,
  fps,
  brand,
  wordPhrases,
  subBeatTimestampsSec,
  uid,
  isStaticCover = false,
}) => {
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const latinFont = buildFontStack(brand.latinFont || 'Plus Jakarta Sans', 'latin', 'heading');
  const tokens = resolveSurfaceTokens(brand, chapter.surface);

  const startFrame = Math.round(chapter.startSec * fps);
  const endFrame = Math.max(startFrame + 30, Math.round(chapter.endSec * fps));
  const localFrame = isStaticCover ? 48 : Math.max(0, globalFrame - startFrame);
  const durationInFrames = Math.max(30, endFrame - startFrame);

  const activeTick = isStaticCover
    ? chapter.tickIndex ?? 24
    : resolveContinuous24Tick({
        globalFrame,
        totalFrames,
        fps,
        subBeatTimestampsSec,
      });

  const domain =
    chapter.handleOrUrl || brand.contact?.domain || `${brand.brandId}.com`;
  const phone = chapter.phoneOrSecondary || brand.contact?.whatsapp || '';

  // Chapter 01 mid-hook mini-diagram progression
  const miniCfg = chapter.miniDiagram;
  const miniTriggerFrame = miniCfg
    ? typeof miniCfg.revealAtSec === 'number'
      ? Math.max(12, Math.round(miniCfg.revealAtSec * fps) - startFrame)
      : Math.round(durationInFrames * (miniCfg.revealAtRatio ?? 0.37))
    : durationInFrames + 999;
  const miniVisible = !isStaticCover && Boolean(miniCfg) && localFrame >= miniTriggerFrame - 2;
  const miniSpring = miniVisible
    ? spring({
        frame: Math.max(0, localFrame - miniTriggerFrame),
        fps,
        config: INSTITUTIONAL_SPRING,
      })
    : 0;
  const miniDraw = miniVisible
    ? interpolate(localFrame, [miniTriggerFrame + 2, miniTriggerFrame + 38], [0, 1], {
        easing: SHUTTER_EASING,
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;
  const hookHeaderTop =
    chapter.kind === 'hook-plate' && miniCfg && !isStaticCover
      ? interpolate(miniSpring, [0, 1], [216, 184])
      : 192;

  // Chapter 03 progressive 3-step trigger frames (spread across the full ~9-11s chapter)
  const protocolTriggers =
    chapter.kind === 'protocol-plate'
      ? resolveChapterBeatFrames(chapter, startFrame, durationInFrames, fps, [0.05, 0.34, 0.64])
      : [];

  return (
    <AbsoluteFill
      dir={brand.direction}
      lang={brand.locale}
      style={{
        ...tokens.bgStyle,
        ...ARABIC_TYPOGRAPHY_LOCK,
        fontFamily: headingFont,
        color: tokens.ink,
        overflow: 'hidden',
      }}
    >
      {/* Seamless Melted 9:16 Editorial Still-Life Plate across ALL 4 chapters (ZERO border boxes!) */}
      {chapter.plate ? (
        <SeamlessEditorialPlate
          src={chapter.plate}
          surface={chapter.surface}
          globalFrame={globalFrame}
          startFrame={startFrame}
          endFrame={endFrame}
          objectPosition={chapter.objectPosition || 'center 58%'}
          panYOffset={chapter.panYOffset ?? 0}
          upperMeltStopPct={
            chapter.upperMeltStopPct ?? defaultUpperMeltForChapter(chapter.kind)
          }
          lowerSolidStopPct={chapter.lowerSolidStopPct ?? 13}
          lowerFadeStopPct={chapter.lowerFadeStopPct ?? 26}
          warmDuskGlow={chapter.warmDuskGlow ?? false}
          staticStill={isStaticCover}
        />
      ) : null}

      {/* Perimeter-masked 32px architectural micro-dots (0% behind center copy) */}
      <svg
        viewBox="0 0 1080 1920"
        width={1080}
        height={1920}
        style={{ position: 'absolute', inset: 0, zIndex: 10, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <defs>
          <pattern id={`sig_dots_${uid}`} width="32" height="32" patternUnits="userSpaceOnUse">
            <circle cx="16" cy="16" r="1.15" fill={tokens.dotColor} />
          </pattern>
          <radialGradient id={`sig_rg_${uid}`} cx="50%" cy="46%" r="54%">
            <stop offset="0%" stopColor="#000000" />
            <stop offset="68%" stopColor="#000000" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </radialGradient>
          <mask id={`sig_mask_${uid}`}>
            <rect width="1080" height="1920" fill={`url(#sig_rg_${uid})`} />
          </mask>
        </defs>
        <rect
          x="35"
          y="35"
          width="1010"
          height="1850"
          fill={`url(#sig_dots_${uid})`}
          mask={`url(#sig_mask_${uid})`}
        />
      </svg>

      {/* Upper-left Dynamic 24-Tick Calibration Arc (continuous 01 / 24 -> 24 / 24) */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 18, pointerEvents: 'none' }}>
        <CalibrationArc24
          activeTick={activeTick}
          surface={chapter.surface}
          latinFont={latinFont}
        />
      </div>

      {/* Persistent Single Clean Masthead above 1px rule at top: 164px (ZERO duplicate brand text) */}
      <header
        dir={brand.direction}
        style={{
          position: 'absolute',
          top: 40,
          left: 74,
          right: 74,
          height: 124,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${tokens.ruleStroke}`,
          boxSizing: 'border-box',
          zIndex: 24,
          pointerEvents: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <img
            src={tokens.logoUri}
            alt={brand.officialName}
            style={{
              height: brand.logoIsFullLockup ? 98 : 54,
              width: 'auto',
              display: 'block',
              objectFit: 'contain',
            }}
          />
          {!brand.logoIsFullLockup ? (
            <span
              style={{
                ...ARABIC_TYPOGRAPHY_LOCK,
                fontFamily: headingFont,
                fontSize: 27,
                fontWeight: 700,
                color: tokens.ink,
              }}
            >
              <BidiText
                text={brand.officialName}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={700}
              />
            </span>
          ) : null}
        </div>

        <div
          style={{
            ...ARABIC_TYPOGRAPHY_LOCK,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 21,
            fontWeight: 600,
            color: tokens.muted,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              backgroundColor: tokens.spineTab,
              display: 'inline-block',
              flexShrink: 0,
            }}
          />
          <span>
            <BidiText
              text={chapter.runningHead}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={700}
            />
          </span>
        </div>
      </header>

      {/* ====================================================================
       * CHAPTER BODY BY KIND (Centered Editorial Typography + Progressive Sub-Beats)
       * ==================================================================== */}
      <AbsoluteFill style={{ zIndex: 15 }}>
        {chapter.kind === 'hook-plate' ? (
          <>
            <CenteredEditorialHeader
              eyebrow={chapter.eyebrow}
              headline={chapter.headline}
              highlightText={chapter.highlightText}
              subheadline={miniVisible ? undefined : chapter.subheadline}
              top={hookHeaderTop}
              fontSize={chapter.headline.length > 52 ? 52 : 58}
              localFrame={localFrame}
              fps={fps}
              surface={chapter.surface}
              brand={brand}
              headingFont={headingFont}
              latinFont={latinFont}
              staticStill={isStaticCover}
            />

            {/* Sub-beat 03-04 — Progressive Mid-Screen Architectural Mini-Diagram */}
            {miniCfg && miniVisible ? (
              <HookMiniDiagramOverlay
                config={miniCfg}
                revealProgress={miniSpring}
                drawProgress={miniDraw}
                surface={chapter.surface}
                brand={brand}
                headingFont={headingFont}
                latinFont={latinFont}
              />
            ) : null}

            {/* Cover-poster Monocle Summary Strip */}
            {isStaticCover && chapter.monocleStrip && chapter.monocleStrip.length >= 2 ? (
              <div
                dir={brand.direction}
                style={{
                  position: 'absolute',
                  top: 536,
                  left: 74,
                  right: 74,
                  borderTop: `1.5px solid ${tokens.strongRule}`,
                  borderBottom: `1.5px solid ${tokens.hairline}`,
                  padding: '15px 6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 23.5,
                  fontWeight: 700,
                  color: tokens.ink,
                }}
              >
                {chapter.monocleStrip.map((entry, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 ? (
                      <span style={{ color: tokens.brass, fontFamily: latinFont }}>/</span>
                    ) : null}
                    <span
                      style={{
                        color:
                          idx === (chapter.monocleStrip?.length ?? 0) - 1
                            ? '#F5D78E'
                            : tokens.ink,
                      }}
                    >
                      <BidiText
                        text={entry}
                        direction={brand.direction}
                        latinFont={latinFont}
                        latinWeight={800}
                      />
                    </span>
                  </React.Fragment>
                ))}
              </div>
            ) : null}

            {isStaticCover && chapter.authorityLine ? (
              <div
                dir={brand.direction}
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  position: 'absolute',
                  left: 74,
                  right: 74,
                  bottom: 204,
                  fontSize: 24,
                  fontWeight: 600,
                  color: tokens.muted,
                  textAlign: 'center',
                }}
              >
                <BidiText
                  text={chapter.authorityLine}
                  direction={brand.direction}
                  latinFont={latinFont}
                  latinWeight={700}
                />
              </div>
            ) : null}
          </>
        ) : null}

        {chapter.kind === 'swiss-diagram' ? (
          <>
            <CenteredEditorialHeader
              eyebrow={chapter.eyebrow}
              headline={chapter.headline}
              highlightText={chapter.highlightText}
              top={184}
              fontSize={chapter.headline.length > 50 ? 48 : 52}
              localFrame={localFrame}
              fps={fps}
              surface={chapter.surface}
              brand={brand}
              headingFont={headingFont}
              latinFont={latinFont}
            />

            {chapter.diagram?.kind === 'statutory-countdown' ? (
              <StatutoryCountdownDiagram
                chapter={chapter}
                config={chapter.diagram}
                startFrame={startFrame}
                localFrame={localFrame}
                durationInFrames={durationInFrames}
                fps={fps}
                brand={brand}
                headingFont={headingFont}
                latinFont={latinFont}
              />
            ) : null}

            {chapter.diagram?.kind === 'horizon-alignment' ? (
              <HorizonAlignmentDiagram
                chapter={chapter}
                config={chapter.diagram}
                startFrame={startFrame}
                localFrame={localFrame}
                durationInFrames={durationInFrames}
                fps={fps}
                brand={brand}
                headingFont={headingFont}
                latinFont={latinFont}
              />
            ) : null}
          </>
        ) : null}

        {chapter.kind === 'protocol-plate' ? (
          <>
            <CenteredEditorialHeader
              eyebrow={chapter.eyebrow}
              headline={chapter.headline}
              highlightText={chapter.highlightText}
              top={184}
              fontSize={chapter.headline.length > 50 ? 48 : 52}
              localFrame={localFrame}
              fps={fps}
              surface={chapter.surface}
              brand={brand}
              headingFont={headingFont}
              latinFont={latinFont}
            />

            {/* Progressive One-by-One 1.5px-Hairline Executive Protocol (`top: 386..824px`, above dark plate) */}
            <div
              dir={brand.direction}
              style={{
                position: 'absolute',
                top: 388,
                left: 74,
                right: 74,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {(chapter.protocolItems ?? []).slice(0, 3).map((row, rIdx) => {
                const trigF = protocolTriggers[rIdx] ?? rIdx * 90;
                const nextTrigF = protocolTriggers[rIdx + 1] ?? durationInFrames + 60;
                const isVisible = localFrame >= trigF - 2;
                if (!isVisible) return null;

                const rowP = spring({
                  frame: Math.max(0, localFrame - trigF),
                  fps,
                  config: INSTITUTIONAL_SPRING,
                });
                const ruleDraw = interpolate(localFrame, [trigF, trigF + 20], [0, 1], {
                  easing: SHUTTER_EASING,
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                const isCurrentActive = localFrame >= trigF && localFrame < nextTrigF;
                const isCheck = row.verdict === 'check';
                const numColor = isCurrentActive ? '#F5D78E' : tokens.brass;

                return (
                  <div
                    key={rIdx}
                    style={{
                      position: 'relative',
                      padding: '20px 6px',
                      borderTop: rIdx === 0 ? `1.5px solid ${tokens.strongRule}` : undefined,
                      opacity: rowP,
                      transform: `translateY(${interpolate(rowP, [0, 1], [14, 0]).toFixed(2)}px)`,
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '52px 32px 1fr',
                        alignItems: 'center',
                        columnGap: 16,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: latinFont,
                          fontSize: 24,
                          fontWeight: 800,
                          color: numColor,
                          direction: 'ltr',
                          fontVariantNumeric: 'lining-nums tabular-nums',
                        }}
                      >
                        {String(rIdx + 1).padStart(2, '0')}
                      </span>

                      {isCheck ? (
                        <IconHairlineCheck
                          color={isCurrentActive ? '#F5D78E' : '#C5A059'}
                          size={25}
                        />
                      ) : (
                        <IconHairlineCross color="#F87171" size={23} />
                      )}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span
                          style={{
                            ...ARABIC_TYPOGRAPHY_LOCK,
                            fontSize: 28.5,
                            fontWeight: 700,
                            lineHeight: 1.34,
                            color: isCheck ? tokens.ink : tokens.muted,
                          }}
                        >
                          <BidiText
                            text={row.text}
                            direction={brand.direction}
                            latinFont={latinFont}
                            latinWeight={800}
                            latinColor={isCurrentActive ? '#F5D78E' : tokens.ink}
                          />
                        </span>
                        {row.detail ? (
                          <span
                            style={{
                              ...ARABIC_TYPOGRAPHY_LOCK,
                              fontSize: 22,
                              fontWeight: 500,
                              lineHeight: 1.38,
                              color: tokens.muted,
                            }}
                          >
                            <BidiText
                              text={row.detail}
                              direction={brand.direction}
                              latinFont={latinFont}
                              latinWeight={700}
                            />
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Animated RTL bottom hairline rule */}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        right: 0,
                        height: 1.2,
                        width: `${(ruleDraw * 100).toFixed(1)}%`,
                        backgroundColor: isCurrentActive ? tokens.strongRule : tokens.hairline,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

        {chapter.kind === 'closing-folio' ? (
          <ClimaxClosingChapter
            chapter={chapter}
            startFrame={startFrame}
            localFrame={localFrame}
            durationInFrames={durationInFrames}
            fps={fps}
            brand={brand}
            headingFont={headingFont}
            latinFont={latinFont}
            domain={domain}
            phone={phone}
          />
        ) : null}
      </AbsoluteFill>

      {/* Single-Line Word-Synced Highlighted Captions at bottom: 226px across ALL 4 chapters */}
      {!isStaticCover && wordPhrases.length > 0 ? (
        <HighlightedCaptionOverlay
          globalFrame={globalFrame}
          fps={fps}
          surface={chapter.surface}
          phrases={wordPhrases}
          brand={brand}
          headingFont={headingFont}
          latinFont={latinFont}
        />
      ) : null}

      {/* Persistent Quiet Print Footer at bottom: 132px */}
      <footer
        dir={brand.direction}
        style={{
          position: 'absolute',
          left: 74,
          right: 74,
          bottom: 132,
          paddingTop: 18,
          borderTop: `1px solid ${tokens.ruleStroke}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 24,
          pointerEvents: 'none',
        }}
      >
        <div
          dir="ltr"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            color: tokens.ink,
            fontSize: 20.5,
            fontWeight: 700,
            direction: 'ltr',
          }}
        >
          {phone ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <IconWhatsappHairline
                  color={tokens.isPaper ? tokens.accent : '#F5D78E'}
                  size={19}
                />
                <bdi
                  dir="ltr"
                  style={{
                    fontFamily: latinFont,
                    fontWeight: 700,
                    fontVariantNumeric: 'lining-nums tabular-nums',
                  }}
                >
                  {phone}
                </bdi>
              </div>
              <span style={{ color: tokens.brass, fontSize: 18 }}>•</span>
            </>
          ) : null}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconMeridianGlobeHairline
              color={tokens.isPaper ? tokens.brass : '#F5D78E'}
              size={19}
            />
            <bdi
              dir="ltr"
              style={{
                fontFamily: latinFont,
                fontWeight: 700,
                fontVariantNumeric: 'lining-nums tabular-nums',
              }}
            >
              {domain}
            </bdi>
          </div>
        </div>

        <FolioPointerBadge
          chapterNo={chapter.chapterNumber}
          totalLabel={totalChaptersLabel}
          surface={chapter.surface}
          latinFont={latinFont}
        />
      </footer>

      {/* Outer Printed Editorial Frame: inset 34px, 1px border, 26px 45° chamfered bottom-left corner */}
      <svg
        viewBox="0 0 1080 1920"
        width={1080}
        height={1920}
        style={{ position: 'absolute', inset: 0, zIndex: 28, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <path
          d="M 34 34 H 1046 V 1886 H 60 L 34 1860 Z"
          fill="none"
          stroke={tokens.frameStroke}
          strokeWidth={1.1}
        />
        <rect x={1044.25} y={232} width={3.5} height={114} rx={1} fill={tokens.spineTab} />
      </svg>

      {/* Subtle 2.4% tactile cotton/slate print grain */}
      <svg
        viewBox="0 0 1080 1920"
        width={1080}
        height={1920}
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.024,
          mixBlendMode: tokens.isPaper ? 'multiply' : 'overlay',
          pointerEvents: 'none',
          zIndex: 29,
        }}
        aria-hidden="true"
      >
        <defs>
          <filter id={`sig_grain_f_${uid}`} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.78"
              numOctaves={2}
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <pattern
            id={`sig_grain_p_${uid}`}
            width="180"
            height="180"
            patternUnits="userSpaceOnUse"
          >
            <rect width="180" height="180" filter={`url(#sig_grain_f_${uid})`} />
          </pattern>
        </defs>
        <rect width="1080" height="1920" fill={`url(#sig_grain_p_${uid})`} />
      </svg>
    </AbsoluteFill>
  );
};

/**
 * Built-in Tactile Desk Foley Bed (`-19dB` relative to -3dBFS peak cues in `.cache/media/sfx/`),
 * precisely synced to chapter curtain wipes and every progressive sub-beat reveal.
 */
const SignatureTactileFoleyLayer: React.FC<{
  chapters: SignatureChapterSpec[];
  fps: number;
  totalFrames: number;
  foleyDb?: number;
}> = ({ chapters, fps, totalFrames, foleyDb = -19 }) => {
  const pageTurnFrames: number[] = [];
  const tickFrames: number[] = [];
  const sealFrames: number[] = [];

  chapters.forEach((ch, idx) => {
    const startF = Math.round(ch.startSec * fps);
    const endF = Math.round(ch.endSec * fps);
    const spanF = Math.max(30, endF - startF);

    if (idx > 0) {
      pageTurnFrames.push(Math.max(0, startF - Math.floor(SHUTTER_WIPE_FRAMES / 2)));
    }
    if (ch.kind === 'hook-plate' && ch.miniDiagram) {
      const miniF =
        typeof ch.miniDiagram.revealAtSec === 'number'
          ? Math.round(ch.miniDiagram.revealAtSec * fps)
          : startF + Math.round(spanF * (ch.miniDiagram.revealAtRatio ?? 0.37));
      tickFrames.push(miniF);
    } else if (ch.kind === 'swiss-diagram') {
      const [b1, b2, b3, b4] = resolveChapterBeatFrames(
        ch,
        startF,
        spanF,
        fps,
        [0.03, 0.25, 0.53, 0.75]
      );
      tickFrames.push(startF + b1);
      tickFrames.push(startF + b2);
      sealFrames.push(startF + b3);
      sealFrames.push(startF + b4);
    } else if (ch.kind === 'protocol-plate') {
      const [p1, p2, p3] = resolveChapterBeatFrames(
        ch,
        startF,
        spanF,
        fps,
        [0.05, 0.34, 0.64]
      );
      tickFrames.push(startF + p1);
      tickFrames.push(startF + p2);
      sealFrames.push(startF + p3);
    } else if (ch.kind === 'closing-folio') {
      const [c1, c2, c3] = resolveChapterBeatFrames(
        ch,
        startF,
        spanF,
        fps,
        [0.02, 0.31, 0.57]
      );
      sealFrames.push(startF + c1 + 10);
      tickFrames.push(startF + c2);
      sealFrames.push(startF + c3);
    }
  });

  const clampValid = (frames: number[]) =>
    Array.from(new Set(frames.filter((f) => f >= 0 && f < totalFrames - 8))).sort((a, b) => a - b);

  const pageVol = foleyDbGain(foleyDb);
  const tickVol = foleyDbGain(foleyDb - 0.5);
  const sealVol = foleyDbGain(foleyDb);

  return (
    <>
      {clampValid(pageTurnFrames).map((fromF) => (
        <Sequence key={`pt-${fromF}`} from={fromF} durationInFrames={20}>
          <Audio src={staticFile('sfx/cotton_page_turn.wav')} volume={pageVol} />
        </Sequence>
      ))}
      {clampValid(tickFrames).map((fromF) => (
        <Sequence key={`tk-${fromF}`} from={fromF} durationInFrames={12}>
          <Audio src={staticFile('sfx/swiss_escapement_tick.wav')} volume={tickVol} />
        </Sequence>
      ))}
      {clampValid(sealFrames).map((fromF) => (
        <Sequence key={`sl-${fromF}`} from={fromF} durationInFrames={26}>
          <Audio src={staticFile('sfx/brass_legal_seal.wav')} volume={sealVol} />
        </Sequence>
      ))}
    </>
  );
};

/**
 * Token-driven Golden-Benchmark `SignatureHybridReelStage` (`1080x1920 @ 60fps`).
 * Mounts 4 seamless gradient-melted `9:16` plates across all 4 alternating `#0A1628` / `#F3EFE6` chapters,
 * drives continuous `01/24..24/24` sub-beat choreography, and transitions via physical curtain shutter wipes.
 */
export const SignatureHybridReelStage: React.FC<{
  scene: SignatureHybridReelSceneData;
  brand: ResolvedMotionBrand;
}> = ({ scene, brand }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const rawChapters = scene.chapters ?? [];
  const sharedHandle = rawChapters.find((c) => c.handleOrUrl)?.handleOrUrl;
  const sharedPhone = rawChapters.find((c) => c.phoneOrSecondary)?.phoneOrSecondary;
  const chapters = rawChapters.map((c) => ({
    ...c,
    handleOrUrl: c.handleOrUrl || sharedHandle,
    phoneOrSecondary: c.phoneOrSecondary || sharedPhone,
  }));
  const totalChaptersLabel =
    scene.totalChaptersLabel || `/ ${String(Math.max(1, chapters.length)).padStart(2, '0')}`;
  const phrases = scene.wordPhrases ?? [];

  if (chapters.length === 0) {
    return <AbsoluteFill style={{ backgroundColor: '#0A1628' }} />;
  }

  const foleyEnabled = scene.foley?.enabled !== false;
  const foleyLayer = foleyEnabled ? (
    <SignatureTactileFoleyLayer
      chapters={chapters}
      fps={fps}
      totalFrames={durationInFrames}
      foleyDb={scene.foley?.foleyDb ?? -19}
    />
  ) : null;

  for (let i = 1; i < chapters.length; i++) {
    const incoming = chapters[i];
    const outgoing = chapters[i - 1];
    const boundaryFrame = Math.round(incoming.startSec * fps);
    const half = Math.floor(SHUTTER_WIPE_FRAMES / 2);
    const transStart = boundaryFrame - half;
    const transEnd = transStart + SHUTTER_WIPE_FRAMES;

    if (frame >= transStart && frame < transEnd) {
      const t = interpolate(frame, [transStart, transEnd], [0, 1], {
        easing: SHUTTER_EASING,
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      const incomingTokens = resolveSurfaceTokens(brand, incoming.surface);

      return (
        <AbsoluteFill>
          {foleyLayer}
          <CurtainShutterWipe
            mode={incoming.transition || 'shutter'}
            progress={t}
            direction={brand.direction}
            shutterEdgeColor={incomingTokens.shutterEdge}
            outgoingNode={
              <SignatureChapterCanvas
                chapter={outgoing}
                totalChaptersLabel={totalChaptersLabel}
                globalFrame={frame}
                totalFrames={durationInFrames}
                fps={fps}
                brand={brand}
                wordPhrases={phrases}
                subBeatTimestampsSec={scene.subBeatTimestampsSec}
                uid={`${scene.id}_${outgoing.id}`}
              />
            }
            incomingNode={
              <SignatureChapterCanvas
                chapter={incoming}
                totalChaptersLabel={totalChaptersLabel}
                globalFrame={frame}
                totalFrames={durationInFrames}
                fps={fps}
                brand={brand}
                wordPhrases={phrases}
                subBeatTimestampsSec={scene.subBeatTimestampsSec}
                uid={`${scene.id}_${incoming.id}`}
              />
            }
          />
        </AbsoluteFill>
      );
    }
  }

  const currentSec = frame / fps;
  const activeChapter =
    chapters.find((c, idx) =>
      idx === chapters.length - 1
        ? currentSec >= c.startSec
        : currentSec >= c.startSec && currentSec < chapters[idx + 1].startSec
    ) ?? chapters[chapters.length - 1];

  return (
    <AbsoluteFill>
      {foleyLayer}
      <SignatureChapterCanvas
        chapter={activeChapter}
        totalChaptersLabel={totalChaptersLabel}
        globalFrame={frame}
        totalFrames={durationInFrames}
        fps={fps}
        brand={brand}
        wordPhrases={phrases}
        subBeatTimestampsSec={scene.subBeatTimestampsSec}
        uid={`${scene.id}_${activeChapter.id}`}
      />
    </AbsoluteFill>
  );
};

/**
 * Built-in `9:16` Editorial Cover Poster (`1080x1920`) matching Golden-Benchmark `SignatureHybridReelStage`.
 */
export const SignatureCoverPoster: React.FC<{
  scene: SignatureCoverSceneData;
  brand: ResolvedMotionBrand;
}> = ({ scene, brand }) => {
  const coverChapter: SignatureChapterSpec = {
    id: scene.id,
    chapterNumber: scene.reelCode || '01',
    surface: scene.surface || 'dark',
    kind: 'hook-plate',
    startSec: 0,
    endSec: 1,
    tickIndex: 24,
    runningHead: scene.runningHead,
    eyebrow: scene.eyebrow,
    headline: scene.headline,
    highlightText: scene.highlightText,
    monocleStrip: scene.monocleStrip,
    plate: scene.plate,
    objectPosition: scene.objectPosition || 'center 58%',
    panYOffset: scene.panYOffset,
    upperMeltStopPct: scene.upperMeltStopPct ?? 39,
    lowerSolidStopPct: scene.lowerSolidStopPct ?? 14,
    lowerFadeStopPct: scene.lowerFadeStopPct ?? 27,
    warmDuskGlow: scene.warmDuskGlow,
    authorityLine: scene.authorityLine,
    handleOrUrl: scene.handleOrUrl,
    phoneOrSecondary: scene.phoneOrSecondary,
  };

  return (
    <SignatureChapterCanvas
      chapter={coverChapter}
      totalChaptersLabel={scene.seriesLabel || '/ 2026'}
      globalFrame={0}
      totalFrames={60}
      fps={60}
      brand={brand}
      wordPhrases={[]}
      uid={`cover_${scene.id}`}
      isStaticCover
    />
  );
};
