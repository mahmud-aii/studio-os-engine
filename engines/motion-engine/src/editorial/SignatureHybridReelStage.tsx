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
  SignatureHybridReelSceneData,
  StatutoryCountdownDiagramConfig,
} from '../types.js';

export type SignatureSurfaceMode = 'dark' | 'paper';

const SHUTTER_WIPE_FRAMES = 10;
const SHUTTER_EASING = Easing.bezier(0.22, 1, 0.36, 1);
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
  const brassAntique = '#8C6D2F';
  const divLightAccent = brand.palette.lightAccent || '#0369A1';
  const divDarkAccent = brand.palette.accent || '#0277B5';

  if (isPaper) {
    return {
      isPaper: true,
      bgStyle: {
        background: 'linear-gradient(135deg, #F6F3EB 0%, #F3EFE6 56%, #EAE3D5 100%)',
      } as React.CSSProperties,
      solidBg: '#F3EFE6',
      ink: '#0F2442',
      muted: '#475569',
      accent: divLightAccent,
      brass: brassAntique,
      frameStroke: '#D5CDBD',
      ruleStroke: '#CFC6B4',
      hairline: 'rgba(15, 36, 66, 0.16)',
      spineTab: divLightAccent,
      dotColor: 'rgba(15, 36, 66, 0.075)',
      logoUri: brand.logoOnLightDataUri || brand.logoDataUri,
      shutterEdge: divDarkAccent,
    };
  }

  return {
    isPaper: false,
    bgStyle: {
      background: 'linear-gradient(180deg, #0A1628 0%, #0C1B31 62%, #0A1628 100%)',
    } as React.CSSProperties,
    solidBg: '#0A1628',
    ink: '#F8FAFC',
    muted: '#CBD5E1',
    accent: '#F5D78E',
    brass: brassBright,
    frameStroke: 'rgba(229, 193, 104, 0.24)',
    ruleStroke: 'rgba(229, 193, 104, 0.24)',
    hairline: 'rgba(229, 193, 104, 0.26)',
    spineTab: brassDark,
    dotColor: 'rgba(255, 255, 255, 0.065)',
    logoUri: brand.logoOnDarkDataUri || brand.logoDataUri,
    shutterEdge: brassDark,
  };
}

const IconWhatsappHairline: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 19,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
    aria-hidden="true"
  >
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    <path d="M9.6 8.9c.2-.35.4-.4.7-.4h.45c.2 0 .4.1.5.38l.68 1.55c.1.2.08.4-.08.58l-.48.58c-.1.18-.1.32 0 .5.42.72 1.08 1.38 1.88 1.78.2.1.32.08.48-.08l.58-.68c.18-.18.38-.2.58-.1l1.55.76c.28.12.38.3.38.5v.48c0 .48-.38.96-.96 1.15-.68.2-1.76.1-3.12-.58-1.45-.78-2.62-2.04-3.3-3.5-.48-1.06-.48-2.02 0-2.72.06-.08.1-.14.16-.2z" />
  </svg>
);

const IconMeridianGlobeHairline: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 19,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={1.5}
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
    strokeWidth={1.9}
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
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
    aria-hidden="true"
  >
    <path d="M6.5 6.5l11 11" />
    <path d="M17.5 6.5l-11 11" />
  </svg>
);

const Calibration24TickArc: React.FC<{
  activeTick: number;
  surface: SignatureSurfaceMode;
  latinFont: string;
}> = ({ activeTick, surface, latinFont }) => {
  const isPaper = surface === 'paper';
  const cx = 8;
  const cy = 312;
  const rBase = 136;
  const startDeg = -44;
  const sweepDeg = 88;
  const totalTicks = 24;

  const baseTickStroke = isPaper ? 'rgba(15, 36, 66, 0.14)' : 'rgba(255, 255, 255, 0.16)';
  const passedTickStroke = isPaper ? 'rgba(3, 105, 161, 0.38)' : 'rgba(56, 189, 248, 0.38)';
  const guideStroke = isPaper ? 'rgba(15, 36, 66, 0.08)' : 'rgba(229, 193, 104, 0.15)';
  const activeStroke = isPaper ? '#0369A1' : '#38BDF8';
  const activeDotFill = isPaper ? '#8C6D2F' : '#F5D78E';
  const readoutColor = isPaper ? '#64748B' : '#94A3B8';
  const activeReadoutColor = isPaper ? '#0369A1' : '#F5D78E';

  const a0 = (startDeg * Math.PI) / 180;
  const a1 = ((startDeg + sweepDeg) * Math.PI) / 180;
  const rGuide = 132;
  const gx0 = (cx + rGuide * Math.cos(a0)).toFixed(2);
  const gy0 = (cy + rGuide * Math.sin(a0)).toFixed(2);
  const gx1 = (cx + rGuide * Math.cos(a1)).toFixed(2);
  const gy1 = (cy + rGuide * Math.sin(a1)).toFixed(2);

  const tickNodes: React.ReactNode[] = [];
  for (let i = 1; i <= totalTicks; i++) {
    const deg = startDeg + ((i - 1) / (totalTicks - 1)) * sweepDeg;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    if (i === activeTick) {
      const x1 = cx + (rBase - 2) * cos;
      const y1 = cy + (rBase - 2) * sin;
      const x2 = cx + (rBase + 10) * cos;
      const y2 = cy + (rBase + 10) * sin;
      const dx = cx + (rBase + 15) * cos;
      const dy = cy + (rBase + 15) * sin;
      tickNodes.push(
        <g key={i}>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={activeStroke}
            strokeWidth={2.3}
            strokeLinecap="round"
          />
          <circle cx={dx} cy={dy} r={2.4} fill={activeDotFill} />
        </g>
      );
    } else {
      const len = i % 6 === 0 ? 8 : 5;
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
          stroke={i < activeTick ? passedTickStroke : baseTickStroke}
          strokeWidth={i < activeTick ? 1.3 : 1.1}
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
        x="68"
        y="198"
        direction="ltr"
        fontFamily={latinFont}
        fontSize="14.5"
        fontWeight={800}
        fill={activeReadoutColor}
        style={{ fontVariantNumeric: 'lining-nums tabular-nums', direction: 'ltr' }}
      >
        {String(activeTick).padStart(2, '0')}
        <tspan fill={readoutColor} fontWeight={600}>
          {' / 24'}
        </tspan>
      </text>
    </svg>
  );
};

const FolioPointerBadge: React.FC<{
  chapterNo: string;
  totalLabel: string;
  surface: SignatureSurfaceMode;
  latinFont: string;
}> = ({ chapterNo, totalLabel, surface, latinFont }) => {
  const isPaper = surface === 'paper';
  const stroke = isPaper ? '#0369A1' : '#F5D78E';
  const fill = isPaper ? 'rgba(3, 105, 161, 0.06)' : 'rgba(245, 215, 142, 0.08)';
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

function renderHeadlineWithHighlight(params: {
  headline: string;
  highlightText?: string;
  direction: ResolvedMotionBrand['direction'];
  inkColor: string;
  accentColor: string;
  latinFont: string;
}): React.ReactNode {
  const { headline, highlightText, direction, inkColor, accentColor, latinFont } = params;
  if (!highlightText || !highlightText.trim()) {
    return (
      <BidiText
        text={headline}
        direction={direction}
        latinFont={latinFont}
        latinWeight={800}
      />
    );
  }
  const needle = highlightText.trim();
  const idx = headline.indexOf(needle);
  if (idx === -1) {
    return (
      <BidiText
        text={headline}
        direction={direction}
        latinFont={latinFont}
        latinWeight={800}
      />
    );
  }
  const before = headline.slice(0, idx);
  const match = headline.slice(idx, idx + needle.length);
  const after = headline.slice(idx + needle.length);

  return (
    <>
      {before ? (
        <BidiText text={before} direction={direction} latinFont={latinFont} latinWeight={800} />
      ) : null}
      <span style={{ color: accentColor }}>
        <BidiText
          text={match}
          direction={direction}
          latinFont={latinFont}
          latinWeight={800}
          latinColor={accentColor}
        />
      </span>
      {after ? (
        <BidiText text={after} direction={direction} latinFont={latinFont} latinWeight={800} />
      ) : null}
    </>
  );
}

/**
 * Un-occluded Editorial Print Photograph Plate (`blur(0px)` + continuous 60fps parallax `1.02 -> 1.09`).
 * Zero overlapping text cards or boxes ever touch the photograph.
 */
const EditorialPrintPlate: React.FC<{
  src: string;
  top: number;
  height: number;
  globalFrame: number;
  startFrame: number;
  endFrame: number;
  borderStroke: string;
  objectPosition?: string;
  staticStill?: boolean;
}> = ({
  src,
  top,
  height,
  globalFrame,
  startFrame,
  endFrame,
  borderStroke,
  objectPosition = 'center 56%',
  staticStill = false,
}) => {
  const safeEnd = Math.max(startFrame + 1, endFrame);
  const scale = staticStill
    ? 1.03
    : interpolate(globalFrame, [startFrame, safeEnd], [1.02, 1.09], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
  const driftY = staticStill
    ? 0
    : interpolate(globalFrame, [startFrame, safeEnd], [10, -10], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
  const driftX = staticStill
    ? 0
    : interpolate(globalFrame, [startFrame, safeEnd], [-4, 4], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

  return (
    <div
      style={{
        position: 'absolute',
        top,
        left: 68,
        right: 68,
        height,
        border: `1px solid ${borderStroke}`,
        overflow: 'hidden',
        backgroundColor: '#081220',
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
          transformOrigin: '50% 58%',
        }}
      />
      {/* Corner 8px architectural registration ticks inside plate */}
      <svg
        viewBox="0 0 944 826"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <path
          d="M 14 28 V 14 H 28 M 916 14 H 930 V 28 M 14 798 V 812 H 28 M 916 812 H 930 V 798"
          fill="none"
          stroke="rgba(245, 215, 142, 0.45)"
          strokeWidth={1.2}
        />
      </svg>
    </div>
  );
};

/**
 * Word-Synced Single-Line Unboxed Caption Strip at `bottom: 226px`.
 */
const WordSyncedCaptionStrip: React.FC<{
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
  const upcomingInk = isPaper ? 'rgba(15, 36, 66, 0.68)' : 'rgba(243, 239, 230, 0.72)';
  const spokenInk = isPaper ? '#0F2442' : '#F3EFE6';
  const activeAccent = isPaper ? '#0369A1' : '#F5D78E';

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
    [Math.max(phraseStartFrame + 4, phraseEndFrame - 5), Math.max(phraseStartFrame + 6, phraseEndFrame + 2)],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const charCount = activePhrase.words.reduce((acc, w) => acc + w.text.length, 0);
  const fontSize =
    charCount > 40 ? 29 : charCount > 33 || activePhrase.words.length >= 6 ? 32 : 36;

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
        columnGap: '0.25em',
        whiteSpace: 'nowrap',
        overflow: 'visible',
        fontSize,
        fontWeight: 700,
        lineHeight: 1.3,
        opacity: Math.min(interpolate(enter, [0, 0.5, 1], [0, 1, 1]), fadeOut),
        transform: `translateY(${interpolate(enter, [0, 1], [8, 0]).toFixed(2)}px)`,
        textShadow: isPaper ? 'none' : '0 2px 16px rgba(6, 14, 26, 0.92)',
        zIndex: 32,
        pointerEvents: 'none',
      }}
    >
      {activePhrase.words.map((w, idx) => {
        const ramp = interpolate(
          currentSec,
          [w.startSec - 0.04, w.startSec + 0.03, w.endSec + 0.06, w.endSec + 0.25],
          [0, 1, 1, w.accent ? 0.95 : 0.5],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );
        const color = interpolateColors(
          ramp,
          [0, 0.5, 1],
          [upcomingInk, spokenInk, activeAccent]
        );
        return (
          <span
            key={`${activePhrase.id}-${idx}`}
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              display: 'inline-block',
              color,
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
 * Chapter 2 Variant A — Swiss Architectural 5-Day Statutory Countdown Timeline SVG (`#F3EFE6` Warm Cotton Paper).
 */
const StatutoryCountdownDiagram: React.FC<{
  config: StatutoryCountdownDiagramConfig;
  localFrame: number;
  durationInFrames: number;
  fps: number;
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
}> = ({ config, localFrame, durationInFrames, fps, brand, headingFont, latinFont }) => {
  const totalDays = Math.max(3, Math.min(7, config.totalDays ?? 5));
  const dayPrefix = config.dayPrefix || 'اليوم';
  const navy = '#0F2442';
  const sapphire = brand.palette.lightAccent || '#0369A1';
  const brass = '#7A5C1E';
  const brassFill = 'rgba(197, 160, 89, 0.18)';
  const hairline = 'rgba(15, 36, 66, 0.18)';

  // Caliper sweeps smoothly across stations 0 -> (totalDays - 1) over first 44% of chapter, then holds on Day 05
  const sweepEnd = Math.max(36, Math.round(durationInFrames * 0.44));
  const progress = interpolate(localFrame, [8, sweepEnd], [0, 1], {
    easing: SHUTTER_EASING,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // RTL timeline: Day 01 on right (x=834), Day 05 on left (x=110)
  const xStart = 834;
  const xEnd = 110;
  const caliperX = interpolate(progress, [0, 1], [xStart, xEnd]);
  const activeDayIdx = Math.min(totalDays - 1, Math.floor(progress * totalDays * 0.999));
  const lockSpring = spring({
    frame: Math.max(0, localFrame - Math.round(sweepEnd * 0.85)),
    fps,
    config: INSTITUTIONAL_SPRING,
  });
  const clockSweepDeg =
    progress >= 0.82
      ? interpolate(localFrame, [Math.round(sweepEnd * 0.82), durationInFrames], [0, 260], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 0;

  return (
    <div
      style={{
        position: 'absolute',
        top: 472,
        left: 68,
        right: 68,
        height: 1110,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Top Unopened Inbox Seal Specimen Strip */}
      <div
        dir={brand.direction}
        style={{
          borderTop: `1.5px solid ${navy}`,
          borderBottom: `1px solid ${hairline}`,
          padding: '22px 4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          {/* Naked 1.5px Unopened Wax-Sealed Envelope Vector */}
          <svg width={52} height={40} viewBox="0 0 52 40" fill="none" aria-hidden="true">
            <rect x="2" y="4" width="48" height="32" stroke={navy} strokeWidth="1.5" />
            <path d="M2 5L26 23L50 5" stroke={navy} strokeWidth="1.5" />
            <circle cx="26" cy="22" r="5.5" fill="#F3EFE6" stroke={brass} strokeWidth="1.6" />
            <circle cx="26" cy="22" r="2" fill={brass} />
          </svg>
          <span
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              fontFamily: headingFont,
              fontSize: 27,
              fontWeight: 700,
              color: navy,
            }}
          >
            <BidiText
              text={config.sealStatusLabel}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={800}
            />
          </span>
        </div>

        <span
          style={{
            fontFamily: latinFont,
            fontSize: 21,
            fontWeight: 800,
            color: brass,
            direction: 'ltr',
            fontVariantNumeric: 'lining-nums tabular-nums',
          }}
        >
          {String(activeDayIdx + 1).padStart(2, '0')} / {String(totalDays).padStart(2, '0')}
        </span>
      </div>

      {/* Main 5-Day Swiss Caliper Countdown Axis SVG + Callout */}
      <div style={{ position: 'relative', width: 944, height: 430 }}>
        <svg
          viewBox="0 0 944 330"
          width={944}
          height={330}
          style={{ display: 'block', overflow: 'visible', direction: 'ltr' }}
        >
          {/* Architectural millimeter grid ruler ticks */}
          {Array.from({ length: 41 }).map((_, idx) => {
            const x = xEnd + ((xStart - xEnd) * idx) / 40;
            const major = idx % 10 === 0;
            return (
              <line
                key={idx}
                x1={x}
                y1={major ? 148 : 158}
                x2={x}
                y2={major ? 192 : 182}
                stroke={navy}
                strokeOpacity={major ? 0.42 : 0.18}
                strokeWidth={major ? 1.4 : 1}
              />
            );
          })}

          {/* Base Axis Hairline */}
          <line x1={xEnd} y1={170} x2={xStart} y2={170} stroke={navy} strokeOpacity={0.26} strokeWidth={1.5} />

          {/* Active Animated Progress Beam (RTL right -> left) */}
          <line
            x1={xStart}
            y1={170}
            x2={caliperX}
            y2={170}
            stroke={progress >= 0.94 ? brass : sapphire}
            strokeWidth={3.2}
          />

          {/* 5 Day Stations (RTL: 01 at right -> 05 at left) */}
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
                  cy={170}
                  r={isTerminal ? 19 : 13}
                  fill={reached ? (isTerminal ? brassFill : '#F3EFE6') : '#F3EFE6'}
                  stroke={nodeStroke}
                  strokeWidth={isTerminal ? 2.2 : 1.6}
                />
                {reached ? (
                  <circle cx={cx} cy={170} r={isTerminal ? 6.5 : 4.5} fill={nodeStroke} />
                ) : null}

                <text
                  x={cx}
                  y={104}
                  textAnchor="middle"
                  fontFamily={latinFont}
                  fontSize={isTerminal ? '32' : '27'}
                  fontWeight={800}
                  fill={reached ? (isTerminal ? brass : navy) : 'rgba(15,36,66,0.45)'}
                  style={{ fontVariantNumeric: 'lining-nums tabular-nums', direction: 'ltr' }}
                >
                  {numStr}
                </text>

                <text
                  x={cx}
                  y={246}
                  textAnchor="middle"
                  fontFamily={headingFont}
                  fontSize={isTerminal ? '22' : '20'}
                  fontWeight={isTerminal ? 700 : 600}
                  fill={reached ? navy : 'rgba(15,36,66,0.52)'}
                >
                  {dayPrefix}
                </text>
              </g>
            );
          })}

          {/* Ticking Brass Vernier Caliper Cursor (strictly framed between y=104 numerals and y=246 labels) */}
          <g transform={`translate(${caliperX.toFixed(2)}, 170)`}>
            <line x1={0} y1={-40} x2={0} y2={40} stroke={brass} strokeWidth={1.8} />
            <path d="M -9 -42 H 9 L 0 -29 Z" fill={brass} />
            <path d="M -9 42 H 9 L 0 29 Z" fill={brass} />
          </g>

          {/* Architectural Leader from Station 05 down to Terminal Callout */}
          <g opacity={interpolate(lockSpring, [0, 1], [0.2, 1])}>
            <line x1={xEnd} y1={264} x2={xEnd} y2={316} stroke={brass} strokeWidth={1.6} />
            <line x1={xEnd} y1={316} x2={xStart} y2={316} stroke={brass} strokeWidth={1.4} />
          </g>
        </svg>

        <div
          dir={brand.direction}
          style={{
            ...ARABIC_TYPOGRAPHY_LOCK,
            fontFamily: headingFont,
            marginTop: 8,
            fontSize: 31,
            fontWeight: 700,
            color: brass,
            textAlign: 'center',
            opacity: interpolate(lockSpring, [0, 1], [0.2, 1]),
            transform: `translateY(${interpolate(lockSpring, [0, 1], [12, 0]).toFixed(2)}px)`,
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
      </div>

      {/* Lower Horological Objection Clock & Statutory Consequence Band */}
      <div
        dir={brand.direction}
        style={{
          borderTop: `1.5px solid ${navy}`,
          borderBottom: `1.5px solid ${navy}`,
          padding: '30px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 28,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
          {/* Animated 1.5px Swiss Horological Objection Clock */}
          <svg width={104} height={104} viewBox="0 0 104 104" fill="none" aria-hidden="true">
            <circle cx="52" cy="52" r="46" stroke={navy} strokeWidth="1.5" />
            <circle
              cx="52"
              cy="52"
              r="39"
              stroke={brass}
              strokeWidth="1.2"
              strokeDasharray="3 5"
            />
            {Array.from({ length: 12 }).map((_, k) => {
              const a = (k * 30 * Math.PI) / 180;
              return (
                <line
                  key={k}
                  x1={52 + 39 * Math.cos(a)}
                  y1={52 + 39 * Math.sin(a)}
                  x2={52 + 45 * Math.cos(a)}
                  y2={52 + 45 * Math.sin(a)}
                  stroke={navy}
                  strokeWidth={k % 3 === 0 ? 1.8 : 1.1}
                />
              );
            })}
            <line x1="52" y1="52" x2="52" y2="25" stroke={navy} strokeWidth="2" strokeLinecap="round" />
            <g transform={`rotate(${clockSweepDeg.toFixed(1)} 52 52)`}>
              <line
                x1="52"
                y1="56"
                x2="52"
                y2="16"
                stroke={brass}
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
            <circle cx="52" cy="52" r="3.5" fill={brass} />
          </svg>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span
              style={{
                ...ARABIC_TYPOGRAPHY_LOCK,
                fontFamily: headingFont,
                fontSize: 32,
                fontWeight: 700,
                color: navy,
                lineHeight: 1.3,
              }}
            >
              <BidiText
                text={config.clockActiveLabel}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={800}
              />
            </span>
            {config.footnote ? (
              <span
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  fontFamily: headingFont,
                  fontSize: 24,
                  fontWeight: 500,
                  color: '#475569',
                  lineHeight: 1.4,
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
      </div>
    </div>
  );
};

/**
 * Chapter 2 Variant B — Swiss Architectural Passport Horizon Alignment Bar SVG (`#F3EFE6` Warm Cotton Paper).
 */
const HorizonAlignmentDiagram: React.FC<{
  config: HorizonAlignmentDiagramConfig;
  localFrame: number;
  durationInFrames: number;
  fps: number;
  brand: ResolvedMotionBrand;
  headingFont: string;
  latinFont: string;
}> = ({ config, localFrame, fps, brand, headingFont, latinFont }) => {
  const navy = '#0F2442';
  const sapphire = brand.palette.lightAccent || '#0369A1';
  const brass = '#8C6D2F';
  const warningCrimson = '#9E1B24';
  const hairline = 'rgba(15, 36, 66, 0.18)';

  const datumSpring = spring({
    frame: Math.max(0, localFrame - 8),
    fps,
    config: INSTITUTIONAL_SPRING,
  });

  // Bars grow from right (x=916) leftward toward x=28 in RTL
  const barRightX = 916;
  const maxSpanPx = 840;
  const requiredBasePx = Math.round(maxSpanPx * 0.72); // 605px
  const requiredBufferPx = Math.round(maxSpanPx * 0.2); // 168px (+60d)
  const datumX = barRightX - requiredBasePx - requiredBufferPx; // 143px

  return (
    <div
      style={{
        position: 'absolute',
        top: 468,
        left: 68,
        right: 68,
        height: 1114,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Top Legend / Statutory Datum Key */}
      <div
        dir={brand.direction}
        style={{
          borderTop: `1.5px solid ${navy}`,
          borderBottom: `1px solid ${hairline}`,
          padding: '20px 4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 23,
          fontWeight: 600,
          color: navy,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 22, height: 10, backgroundColor: sapphire, display: 'inline-block' }} />
            <span>
              <BidiText text={config.baseSegmentLabel} direction={brand.direction} latinFont={latinFont} />
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 22, height: 10, backgroundColor: brass, display: 'inline-block' }} />
            <span style={{ color: brass, fontWeight: 700 }}>
              <BidiText text={config.bufferSegmentLabel} direction={brand.direction} latinFont={latinFont} />
            </span>
          </div>
        </div>

        <span style={{ color: brass, fontWeight: 700 }}>
          <BidiText text={config.datumLabel} direction={brand.direction} latinFont={latinFont} />
        </span>
      </div>

      {/* Main Swiss Alignment Bars + Vertical Brass Datum Line */}
      <div style={{ position: 'relative', width: 944, height: 676, display: 'flex', flexDirection: 'column', justifyContent: 'space-around' }}>
        {/* Full-Height Vertical Datum & Base Reference Lines */}
        <svg
          viewBox="0 0 944 676"
          width={944}
          height={676}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', direction: 'ltr' }}
          aria-hidden="true"
        >
          <line
            x1={barRightX - requiredBasePx}
            y1={16}
            x2={barRightX - requiredBasePx}
            y2={660}
            stroke={navy}
            strokeOpacity={0.22}
            strokeWidth={1.3}
            strokeDasharray="5 6"
          />
          <g opacity={datumSpring}>
            <line
              x1={datumX}
              y1={8}
              x2={datumX}
              y2={666}
              stroke={brass}
              strokeWidth={2.2}
              strokeDasharray="7 5"
            />
            <path d={`M ${datumX - 9} 8 H ${datumX + 9} L ${datumX} 23 Z`} fill={brass} />
          </g>
        </svg>

        {config.tracks.slice(0, 2).map((track, idx) => {
          const rowSpring = spring({
            frame: Math.max(0, localFrame - (16 + idx * 24)),
            fps,
            config: INSTITUTIONAL_SPRING,
          });
          const baseW = Math.max(40, Math.round(requiredBasePx * Math.min(1.05, track.baseRatio) * rowSpring));
          const bufW = Math.max(0, Math.round(requiredBufferPx * Math.min(1.25, track.bufferRatio) * rowSpring));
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
                gap: 14,
                padding: '10px 28px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span
                  style={{
                    ...ARABIC_TYPOGRAPHY_LOCK,
                    fontFamily: headingFont,
                    fontSize: 31,
                    fontWeight: 700,
                    color: navy,
                  }}
                >
                  <BidiText text={track.label} direction={brand.direction} latinFont={latinFont} latinWeight={800} />
                </span>
                {track.sublabel ? (
                  <span
                    style={{
                      ...ARABIC_TYPOGRAPHY_LOCK,
                      fontFamily: headingFont,
                      fontSize: 23,
                      fontWeight: 600,
                      color: '#475569',
                    }}
                  >
                    <BidiText text={track.sublabel} direction={brand.direction} latinFont={latinFont} latinWeight={700} />
                  </span>
                ) : null}
              </div>

              <svg
                viewBox="0 0 944 82"
                width={944}
                height={82}
                style={{ display: 'block', marginInlineStart: -28, direction: 'ltr', overflow: 'visible' }}
              >
                <line x1={28} y1={34} x2={barRightX} y2={34} stroke={navy} strokeOpacity={0.16} strokeWidth={1.5} />
                <rect
                  x={datumX}
                  y={8}
                  width={barRightX - datumX}
                  height={52}
                  fill="#F3EFE6"
                  fillOpacity={0.5}
                  stroke={navy}
                  strokeOpacity={0.2}
                  strokeWidth={1.2}
                />
                <rect
                  x={baseX}
                  y={8}
                  width={baseW}
                  height={52}
                  fill={isCompliant ? sapphire : 'rgba(15, 36, 66, 0.8)'}
                />
                {bufW > 0 ? <rect x={bufX} y={8} width={bufW} height={52} fill={brass} /> : null}
                {!isCompliant && rowSpring > 0.65 ? (
                  <g opacity={interpolate(rowSpring, [0.65, 1], [0, 1])}>
                    <rect
                      x={datumX}
                      y={8}
                      width={Math.max(12, bufX - datumX)}
                      height={52}
                      fill="rgba(158, 27, 36, 0.10)"
                      stroke={warningCrimson}
                      strokeWidth={1.6}
                      strokeDasharray="4 4"
                    />
                    <path
                      d={`M ${datumX} 68 V 80 H ${bufX} V 68`}
                      fill="none"
                      stroke={warningCrimson}
                      strokeWidth={1.6}
                    />
                  </g>
                ) : null}
              </svg>

              <div
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 26,
                  fontWeight: 700,
                  color: statusColor,
                }}
              >
                {isCompliant ? (
                  <IconHairlineCheck color={brass} size={23} />
                ) : (
                  <IconHairlineCross color={warningCrimson} size={21} />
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
          );
        })}
      </div>

      {/* Bottom 1.5px-Ruled Statutory Footnote Band */}
      {config.footnote ? (
        <div
          dir={brand.direction}
          style={{
            borderTop: `1.5px solid ${navy}`,
            borderBottom: `1.5px solid ${navy}`,
            padding: '24px 6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              fontFamily: headingFont,
              fontSize: 27,
              fontWeight: 700,
              color: navy,
              lineHeight: 1.4,
            }}
          >
            <BidiText
              text={config.footnote}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={800}
            />
          </span>
        </div>
      ) : null}
    </div>
  );
};

/**
 * Renders the outer `Signature Hybrid` print frame + single chapter surface.
 */
const SignatureChapterCanvas: React.FC<{
  chapter: SignatureChapterSpec;
  totalChaptersLabel: string;
  globalFrame: number;
  totalFrames: number;
  fps: number;
  brand: ResolvedMotionBrand;
  wordPhrases: SignatureCaptionPhrase[];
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
  uid,
  isStaticCover = false,
}) => {
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const latinFont = buildFontStack(brand.latinFont || 'Plus Jakarta Sans', 'latin', 'heading');
  const tokens = resolveSurfaceTokens(brand, chapter.surface);

  const startFrame = Math.round(chapter.startSec * fps);
  const endFrame = Math.max(startFrame + 30, Math.round(chapter.endSec * fps));
  const localFrame = isStaticCover ? 45 : Math.max(0, globalFrame - startFrame);
  const durationInFrames = Math.max(30, endFrame - startFrame);

  const enterSpring = isStaticCover
    ? 1
    : spring({
        frame: localFrame,
        fps,
        config: INSTITUTIONAL_SPRING,
      });

  const computedTick =
    chapter.tickIndex ??
    Math.min(
      24,
      Math.max(1, Math.round(((globalFrame + 1) / Math.max(1, totalFrames)) * 24))
    );

  const domain =
    chapter.handleOrUrl || brand.contact?.domain || `${brand.brandId}.com`;
  const phone = chapter.phoneOrSecondary || brand.contact?.whatsapp || '';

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
      {/* Perimeter-masked 32px architectural micro-dots (0% behind center copy) */}
      <svg
        viewBox="0 0 1080 1920"
        width={1080}
        height={1920}
        style={{ position: 'absolute', inset: 0, zIndex: 4, pointerEvents: 'none' }}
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
          strokeWidth={1.15}
        />
        {/* Right vertical spine tab (3.5px x 114px) */}
        <rect x={1042.5} y={208} width={3.5} height={114} fill={tokens.spineTab} />
      </svg>

      {/* Upper-left Dynamic 24-Tick Calibration Arc */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 18, pointerEvents: 'none' }}>
        <Calibration24TickArc
          activeTick={isStaticCover ? 24 : computedTick}
          surface={chapter.surface}
          latinFont={latinFont}
        />
      </div>

      {/* Single Clean Masthead above 1px rule at top: 164px (ZERO duplicate brand text) */}
      <header
        dir={brand.direction}
        style={{
          position: 'absolute',
          top: 40,
          left: 68,
          right: 68,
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
          {chapter.kind === 'closing-folio' ? (
            <span
              style={{
                ...ARABIC_TYPOGRAPHY_LOCK,
                fontFamily: headingFont,
                fontSize: 22,
                fontWeight: 700,
                color: tokens.brass,
              }}
            >
              <BidiText
                text={chapter.eyebrow || chapter.runningHead}
                direction={brand.direction}
                latinFont={latinFont}
                latinWeight={700}
              />
            </span>
          ) : (
            <>
              <img
                src={tokens.logoUri}
                alt={brand.officialName}
                style={{
                  height: brand.logoIsFullLockup ? 100 : 54,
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
            </>
          )}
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
       * CHAPTER BODY BY KIND
       * ==================================================================== */}
      <AbsoluteFill style={{ zIndex: 14 }}>
        {chapter.kind === 'hook-plate' ? (
          <>
            {/* Upper Editorial Stage (top: 196..752px, clearing 24-Tick arc on left) */}
            <div
              dir={brand.direction}
              style={{
                position: 'absolute',
                top: 198,
                right: 68,
                left: 174,
                paddingInlineStart: 24,
                borderInlineStart: `3px solid ${tokens.brass}`,
                opacity: enterSpring,
                transform: `translateY(${interpolate(enterSpring, [0, 1], [16, 0]).toFixed(2)}px)`,
              }}
            >
              {chapter.eyebrow ? (
                <div
                  style={{
                    ...ARABIC_TYPOGRAPHY_LOCK,
                    fontSize: 24,
                    fontWeight: 600,
                    color: tokens.brass,
                    marginBottom: 14,
                  }}
                >
                  <BidiText
                    text={chapter.eyebrow}
                    direction={brand.direction}
                    latinFont={latinFont}
                    latinWeight={700}
                  />
                </div>
              ) : null}

              <h1
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  fontFamily: headingFont,
                  margin: 0,
                  fontSize: chapter.headline.length > 62 ? 54 : 58,
                  fontWeight: 700,
                  lineHeight: 1.24,
                  color: tokens.ink,
                }}
              >
                {renderHeadlineWithHighlight({
                  headline: chapter.headline,
                  highlightText: chapter.highlightText,
                  direction: brand.direction,
                  inkColor: tokens.ink,
                  accentColor: tokens.accent,
                  latinFont,
                })}
              </h1>

              {chapter.subheadline ? (
                <p
                  style={{
                    ...ARABIC_TYPOGRAPHY_LOCK,
                    margin: '18px 0 0 0',
                    fontSize: 28,
                    fontWeight: 500,
                    lineHeight: 1.48,
                    color: tokens.muted,
                  }}
                >
                  <BidiText
                    text={chapter.subheadline}
                    direction={brand.direction}
                    latinFont={latinFont}
                    latinWeight={700}
                  />
                </p>
              ) : null}
            </div>

            {/* Optional 1px-Ruled Monocle Summary Strip */}
            {chapter.monocleStrip && chapter.monocleStrip.length >= 2 ? (
              <div
                dir={brand.direction}
                style={{
                  position: 'absolute',
                  top: 678,
                  left: 68,
                  right: 68,
                  borderTop: `1px solid ${tokens.hairline}`,
                  borderBottom: `1px solid ${tokens.hairline}`,
                  padding: '15px 4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 23,
                  fontWeight: 600,
                  color: tokens.ink,
                  opacity: enterSpring,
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
                            ? tokens.accent
                            : tokens.ink,
                      }}
                    >
                      <BidiText
                        text={entry}
                        direction={brand.direction}
                        latinFont={latinFont}
                        latinWeight={700}
                      />
                    </span>
                  </React.Fragment>
                ))}
              </div>
            ) : null}

            {/* Full-Width Un-Occluded Lower-Middle Editorial Plate (top: 786..1612px) */}
            {chapter.plate ? (
              <EditorialPrintPlate
                src={chapter.plate}
                top={786}
                height={826}
                globalFrame={globalFrame}
                startFrame={startFrame}
                endFrame={endFrame}
                borderStroke={tokens.hairline}
                objectPosition={chapter.objectPosition || 'center 58%'}
                staticStill={isStaticCover}
              />
            ) : null}

            {isStaticCover && chapter.authorityLine ? (
              <div
                dir={brand.direction}
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  position: 'absolute',
                  left: 68,
                  right: 68,
                  bottom: 186,
                  fontSize: 23,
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
            <div
              dir={brand.direction}
              style={{
                position: 'absolute',
                top: 196,
                right: 68,
                left: 174,
                paddingInlineStart: 22,
                borderInlineStart: `3px solid ${tokens.spineTab}`,
                opacity: enterSpring,
                transform: `translateY(${interpolate(enterSpring, [0, 1], [14, 0]).toFixed(2)}px)`,
              }}
            >
              {chapter.eyebrow ? (
                <div
                  style={{
                    ...ARABIC_TYPOGRAPHY_LOCK,
                    fontSize: 23,
                    fontWeight: 700,
                    color: tokens.brass,
                    marginBottom: 10,
                  }}
                >
                  <BidiText
                    text={chapter.eyebrow}
                    direction={brand.direction}
                    latinFont={latinFont}
                    latinWeight={700}
                  />
                </div>
              ) : null}

              <h2
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  fontFamily: headingFont,
                  margin: 0,
                  fontSize: 50,
                  fontWeight: 700,
                  lineHeight: 1.24,
                  color: tokens.ink,
                }}
              >
                {renderHeadlineWithHighlight({
                  headline: chapter.headline,
                  highlightText: chapter.highlightText,
                  direction: brand.direction,
                  inkColor: tokens.ink,
                  accentColor: tokens.accent,
                  latinFont,
                })}
              </h2>
            </div>

            {chapter.diagram?.kind === 'statutory-countdown' ? (
              <StatutoryCountdownDiagram
                config={chapter.diagram}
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
                config={chapter.diagram}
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
            {/* Upper Rubric & Protocol Headline */}
            <div
              dir={brand.direction}
              style={{
                position: 'absolute',
                top: 196,
                right: 68,
                left: 174,
                paddingInlineStart: 22,
                borderInlineStart: `3px solid ${tokens.brass}`,
                opacity: enterSpring,
              }}
            >
              {chapter.eyebrow ? (
                <div
                  style={{
                    ...ARABIC_TYPOGRAPHY_LOCK,
                    fontSize: 22,
                    fontWeight: 600,
                    color: tokens.brass,
                    marginBottom: 8,
                  }}
                >
                  <BidiText
                    text={chapter.eyebrow}
                    direction={brand.direction}
                    latinFont={latinFont}
                    latinWeight={700}
                  />
                </div>
              ) : null}
              <h2
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  fontFamily: headingFont,
                  margin: 0,
                  fontSize: 48,
                  fontWeight: 700,
                  lineHeight: 1.24,
                  color: tokens.ink,
                }}
              >
                {renderHeadlineWithHighlight({
                  headline: chapter.headline,
                  highlightText: chapter.highlightText,
                  direction: brand.direction,
                  inkColor: tokens.ink,
                  accentColor: tokens.accent,
                  latinFont,
                })}
              </h2>
            </div>

            {/* Unboxed Sequential 1px-Hairline Executive Protocol Rows (top: 392..834px) */}
            <div
              dir={brand.direction}
              style={{
                position: 'absolute',
                top: 392,
                left: 68,
                right: 68,
                borderTop: `1px solid ${tokens.hairline}`,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {(chapter.protocolItems ?? []).slice(0, 3).map((row, rIdx) => {
                const rowP = spring({
                  frame: Math.max(0, localFrame - (10 + rIdx * 16)),
                  fps,
                  config: INSTITUTIONAL_SPRING,
                });
                const isCheck = row.verdict === 'check';
                return (
                  <div
                    key={rIdx}
                    style={{
                      borderBottom: `1px solid ${tokens.hairline}`,
                      padding: '24px 6px',
                      display: 'grid',
                      gridTemplateColumns: '52px 34px 1fr',
                      alignItems: 'center',
                      columnGap: 16,
                      opacity: rowP,
                      transform: `translateY(${interpolate(rowP, [0, 1], [14, 0]).toFixed(2)}px)`,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: latinFont,
                        fontSize: 22,
                        fontWeight: 800,
                        color: tokens.brass,
                        direction: 'ltr',
                        fontVariantNumeric: 'lining-nums tabular-nums',
                      }}
                    >
                      {String(rIdx + 1).padStart(2, '0')}
                    </span>

                    {isCheck ? (
                      <IconHairlineCheck color={tokens.accent} size={26} />
                    ) : (
                      <IconHairlineCross color="#F87171" size={24} />
                    )}

                    <span
                      style={{
                        ...ARABIC_TYPOGRAPHY_LOCK,
                        fontSize: 30,
                        fontWeight: 600,
                        lineHeight: 1.38,
                        color: isCheck ? tokens.ink : tokens.muted,
                      }}
                    >
                      <BidiText
                        text={row.text}
                        direction={brand.direction}
                        latinFont={latinFont}
                        latinWeight={700}
                      />
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Second Distinct Lower Architectural Plate (top: 766..1612px) */}
            {chapter.plate ? (
              <EditorialPrintPlate
                src={chapter.plate}
                top={766}
                height={846}
                globalFrame={globalFrame}
                startFrame={startFrame}
                endFrame={endFrame}
                borderStroke={tokens.hairline}
                objectPosition={chapter.objectPosition || 'center 58%'}
              />
            ) : null}
          </>
        ) : null}

        {chapter.kind === 'closing-folio' ? (
          <div
            dir={brand.direction}
            style={{
              position: 'absolute',
              top: 300,
              left: 84,
              right: 84,
              bottom: 270,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: 38,
              opacity: enterSpring,
              transform: `translateY(${interpolate(enterSpring, [0, 1], [18, 0]).toFixed(2)}px)`,
            }}
          >
            {/* Single Clean SVG Lockup ONLY — ZERO duplicate plain-text brand/division echo */}
            <img
              src={tokens.logoUri}
              alt={brand.officialName}
              style={{
                height: brand.logoIsFullLockup ? 162 : 104,
                width: 'auto',
                display: 'block',
                objectFit: 'contain',
              }}
            />

            {/* Crisp 1px Antique-Brass Architectural Rule with Central Registration Diamond */}
            <svg width={220} height={16} viewBox="0 0 220 16" fill="none" aria-hidden="true">
              <line x1="0" y1="8" x2="96" y2="8" stroke={tokens.brass} strokeWidth="1.2" />
              <path d="M 110 2 L 116 8 L 110 14 L 104 8 Z" stroke={tokens.brass} strokeWidth="1.3" />
              <line x1="124" y1="8" x2="220" y2="8" stroke={tokens.brass} strokeWidth="1.2" />
            </svg>

            <h2
              style={{
                ...ARABIC_TYPOGRAPHY_LOCK,
                fontFamily: headingFont,
                margin: 0,
                maxWidth: 840,
                fontSize: 52,
                fontWeight: 700,
                lineHeight: 1.32,
                color: tokens.ink,
              }}
            >
              {renderHeadlineWithHighlight({
                headline: chapter.headline,
                highlightText: chapter.highlightText,
                direction: brand.direction,
                inkColor: tokens.ink,
                accentColor: tokens.accent,
                latinFont,
              })}
            </h2>

            {chapter.authorityLine || chapter.subheadline ? (
              <div
                style={{
                  ...ARABIC_TYPOGRAPHY_LOCK,
                  fontSize: 30,
                  fontWeight: 600,
                  color: tokens.accent,
                  lineHeight: 1.45,
                }}
              >
                <BidiText
                  text={chapter.authorityLine || chapter.subheadline || ''}
                  direction={brand.direction}
                  latinFont={latinFont}
                  latinWeight={700}
                />
              </div>
            ) : null}

            {/* Unboxed 1px-Ruled Print Contact Specimen Row in Plus Jakarta Sans (clean oval zeros) */}
            <div
              dir="ltr"
              style={{
                marginTop: 14,
                width: '100%',
                maxWidth: 780,
                borderTop: `1.5px solid ${tokens.ink}`,
                borderBottom: `1.5px solid ${tokens.ink}`,
                padding: '24px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 28,
                direction: 'ltr',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <IconMeridianGlobeHairline color={tokens.brass} size={22} />
                <bdi
                  dir="ltr"
                  style={{
                    fontFamily: latinFont,
                    fontSize: 28,
                    fontWeight: 800,
                    color: tokens.ink,
                    letterSpacing: '0px',
                    fontVariantNumeric: 'lining-nums tabular-nums',
                  }}
                >
                  {domain}
                </bdi>
              </div>

              {phone ? (
                <>
                  <span style={{ color: tokens.brass, fontSize: 22 }}>•</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <IconWhatsappHairline color={tokens.accent} size={22} />
                    <bdi
                      dir="ltr"
                      style={{
                        fontFamily: latinFont,
                        fontSize: 28,
                        fontWeight: 800,
                        color: tokens.ink,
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
      </AbsoluteFill>

      {/* Single-Line Word-Synced Captions at bottom: 226px (omitted on closing-folio to prevent authority echo) */}
      {!isStaticCover && chapter.kind !== 'closing-folio' && wordPhrases.length > 0 ? (
        <WordSyncedCaptionStrip
          globalFrame={globalFrame}
          fps={fps}
          surface={chapter.surface}
          phrases={wordPhrases}
          brand={brand}
          headingFont={headingFont}
          latinFont={latinFont}
        />
      ) : null}

      {/* Quiet Print Footer at bottom: 132px */}
      <footer
        dir={brand.direction}
        style={{
          position: 'absolute',
          left: 68,
          right: 68,
          bottom: 132,
          paddingTop: 16,
          borderTop: `1px solid ${tokens.ruleStroke}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 24,
          pointerEvents: 'none',
        }}
      >
        {chapter.kind === 'closing-folio' ? (
          <div
            style={{
              ...ARABIC_TYPOGRAPHY_LOCK,
              fontSize: 19,
              fontWeight: 600,
              color: tokens.muted,
            }}
          >
            <BidiText
              text={chapter.subheadline || chapter.runningHead}
              direction={brand.direction}
              latinFont={latinFont}
              latinWeight={700}
            />
          </div>
        ) : (
          <div
            dir="ltr"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              color: tokens.ink,
              fontSize: 20,
              fontWeight: 700,
              direction: 'ltr',
            }}
          >
            {phone ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <IconWhatsappHairline
                    color={tokens.isPaper ? tokens.accent : '#F5D78E'}
                    size={18}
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
              <IconMeridianGlobeHairline color={tokens.brass} size={18} />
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
        )}

        <FolioPointerBadge
          chapterNo={chapter.chapterNumber}
          totalLabel={totalChaptersLabel}
          surface={chapter.surface}
          latinFont={latinFont}
        />
      </footer>
    </AbsoluteFill>
  );
};

/**
 * Built-in Tactile Desk Foley Bed (`-19dB` relative to -3dBFS peak cues in `.cache/media/sfx/`).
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
    if (ch.kind === 'swiss-diagram') {
      tickFrames.push(startF + Math.round(spanF * 0.2));
      tickFrames.push(startF + Math.round(spanF * 0.42));
      sealFrames.push(startF + Math.round(spanF * 0.64));
    } else if (ch.kind === 'protocol-plate') {
      tickFrames.push(startF + 14);
      tickFrames.push(startF + 32);
    } else if (ch.kind === 'closing-folio') {
      sealFrames.push(startF + 14);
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
        <Sequence key={`pt-${fromF}`} from={fromF} durationInFrames={18}>
          <Audio src={staticFile('sfx/cotton_page_turn.wav')} volume={pageVol} />
        </Sequence>
      ))}
      {clampValid(tickFrames).map((fromF) => (
        <Sequence key={`tk-${fromF}`} from={fromF} durationInFrames={10}>
          <Audio src={staticFile('sfx/swiss_escapement_tick.wav')} volume={tickVol} />
        </Sequence>
      ))}
      {clampValid(sealFrames).map((fromF) => (
        <Sequence key={`sl-${fromF}`} from={fromF} durationInFrames={24}>
          <Audio src={staticFile('sfx/brass_legal_seal.wav')} volume={sealVol} />
        </Sequence>
      ))}
    </>
  );
};

/**
 * Token-driven `SignatureHybridReelStage` (`1080x1920 @ 60fps`).
 * Alternates `#0A1628` Dark Sovereign Ink and `#F3EFE6` Warm Cotton Paper via `10-frame` horizontal shutter wipes.
 */
export const SignatureHybridReelStage: React.FC<{
  scene: SignatureHybridReelSceneData;
  brand: ResolvedMotionBrand;
}> = ({ scene, brand }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const chapters = scene.chapters ?? [];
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

  // Check if current frame sits inside a 10-frame chapter transition window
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

      if (incoming.transition === 'optical-defocus') {
        const active = t < 0.5 ? outgoing : incoming;
        const blurPx = t < 0.5 ? interpolate(t, [0, 0.5], [0, 9]) : interpolate(t, [0.5, 1], [9, 0]);
        return (
          <AbsoluteFill>
            {foleyLayer}
            <AbsoluteFill style={{ filter: `blur(${blurPx.toFixed(2)}px)` }}>
              <SignatureChapterCanvas
                chapter={active}
                totalChaptersLabel={totalChaptersLabel}
                globalFrame={frame}
                totalFrames={durationInFrames}
                fps={fps}
                brand={brand}
                wordPhrases={phrases}
                uid={`${scene.id}_${active.id}`}
              />
            </AbsoluteFill>
          </AbsoluteFill>
        );
      }

      const wipePct = t * 100;
      const incomingTokens = resolveSurfaceTokens(brand, incoming.surface);
      const outScale = interpolate(t, [0, 1], [1, 1.022]);
      const inScale = interpolate(t, [0, 1], [1.022, 1]);

      return (
        <AbsoluteFill>
          {foleyLayer}
          <AbsoluteFill style={{ transform: `scale(${outScale.toFixed(4)})` }}>
            <SignatureChapterCanvas
              chapter={outgoing}
              totalChaptersLabel={totalChaptersLabel}
              globalFrame={frame}
              totalFrames={durationInFrames}
              fps={fps}
              brand={brand}
              wordPhrases={phrases}
              uid={`${scene.id}_${outgoing.id}`}
            />
          </AbsoluteFill>

          <AbsoluteFill
            style={{
              clipPath:
                brand.direction === 'rtl'
                  ? `inset(0 0 0 ${(100 - wipePct).toFixed(2)}%)`
                  : `inset(0 ${(100 - wipePct).toFixed(2)}% 0 0)`,
            }}
          >
            <AbsoluteFill style={{ transform: `scale(${inScale.toFixed(4)})` }}>
              <SignatureChapterCanvas
                chapter={incoming}
                totalChaptersLabel={totalChaptersLabel}
                globalFrame={frame}
                totalFrames={durationInFrames}
                fps={fps}
                brand={brand}
                wordPhrases={phrases}
                uid={`${scene.id}_${incoming.id}`}
              />
            </AbsoluteFill>
          </AbsoluteFill>

          {/* 2.5px Brass / Sapphire Architectural Shutter Edge */}
          <div
            style={{
              position: 'absolute',
              top: 34,
              bottom: 34,
              ...(brand.direction === 'rtl'
                ? { right: `${wipePct.toFixed(2)}%` }
                : { left: `${wipePct.toFixed(2)}%` }),
              width: 2.5,
              backgroundColor: incomingTokens.shutterEdge,
              boxShadow: '0 0 20px rgba(10, 22, 40, 0.42)',
              zIndex: 60,
              pointerEvents: 'none',
            }}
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
        uid={`${scene.id}_${activeChapter.id}`}
      />
    </AbsoluteFill>
  );
};

/**
 * Built-in `9:16` Editorial Cover Poster (`1080x1920`) matching `SignatureHybridReelStage`.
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
