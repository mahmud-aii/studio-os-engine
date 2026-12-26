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
 * CoDirector3DMonitorStage (قالب شاشة المخرج)
 * 1400px-perspective tilted studio monitor with 4 synchronized BTS panes
 * (brief/audio → wireframe/timeline → QA gate → final preview). A deterministic
 * camera push-in resolves Pane 4 to a 100% full-bleed 1080x1920 canvas.
 */

export type CoDirectorMonitorVariant = 'executive-dossier' | 'tech-pipeline';

export interface CoDirector3DMonitorStageProps {
  variant?: CoDirectorMonitorVariant;
  /** Defaults: executive-dossier → institutional, tech-pipeline → apple-ui. */
  physics?: EditorialPhysicsTier;
  startFrame?: number;
  /** Frame at which the camera push-in into Pane 4 begins. */
  pushInStartFrame?: number;
  pushInDurationInFrames?: number;
  stageTitle?: string;
  stageKicker?: string;
  paneLabels?: [string, string, string, string];
  qaItems?: [string, string, string, string];
  /** Rendered inside Pane 4 at native 1080x1920, then resolved full-bleed. */
  finalPane?: React.ReactNode;
  finalBackground?: string;
  /** Fixed integer seed for waveform / timeline clip widths. */
  seed?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

const CANVAS_W = 1080;
const CANVAS_H = 1920;
const SCREEN_W = 900;
const SCREEN_H = 1300;
const SCREEN_LEFT = (CANVAS_W - SCREEN_W) / 2;
const SCREEN_TOP = 250;
const BEZEL = 22;
const GRID_PAD = 24;
const GRID_GAP = 18;
const PANE_W = (SCREEN_W - GRID_PAD * 2 - GRID_GAP) / 2;
const PANE_H = (SCREEN_H - GRID_PAD * 2 - GRID_GAP) / 2;
const PANE_HEADER_H = 52;
const COVER_SCALE = Math.max(CANVAS_W / PANE_W, CANVAS_H / PANE_H);
const FINAL_CONTENT_SCALE = 1 / COVER_SCALE;

const DEFAULT_LABELS: [string, string, string, string] = [
  'الموجز الخام والصوت',
  'الهيكل والخط الزمني',
  'بوابة الجودة والامتثال',
  'المعاينة النهائية',
];

const DEFAULT_QA: [string, string, string, string] = [
  'letterSpacing 0px',
  'RTL / LTR',
  'Contrast AA',
  'Safe margins 72px',
];

interface MonitorTheme {
  stageBg: string;
  bezel: string;
  screen: string;
  pane: string;
  ink: string;
  muted: string;
  rule: string;
  glow: number;
}

function resolveMonitorTheme(variant: CoDirectorMonitorVariant): MonitorTheme {
  if (variant === 'tech-pipeline') {
    return {
      stageBg: '#0A0E14',
      bezel: '#1A212B',
      screen: '#05080C',
      pane: '#0F1620',
      ink: '#E8EEF5',
      muted: 'rgba(232, 238, 245, 0.46)',
      rule: 'rgba(232, 238, 245, 0.12)',
      glow: 0.32,
    };
  }
  return {
    stageBg: ARCHIVAL_PAPER,
    bezel: SOVEREIGN_NAVY,
    screen: '#E4DCC8',
    pane: ARCHIVAL_PAPER,
    ink: SOVEREIGN_NAVY,
    muted: hexToRgba(SOVEREIGN_NAVY, 0.5),
    rule: hexToRgba(SOVEREIGN_NAVY, 0.16),
    glow: 0,
  };
}

function paneOrigin(index: number, direction: Direction): { x: number; y: number } {
  const row = Math.floor(index / 2);
  const inlineCol = index % 2;
  const startX = GRID_PAD;
  const endX = GRID_PAD + PANE_W + GRID_GAP;
  const x = direction === 'rtl' ? (inlineCol === 0 ? endX : startX) : inlineCol === 0 ? startX : endX;
  return { x, y: GRID_PAD + row * (PANE_H + GRID_GAP) };
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const PaneHeader: React.FC<{
  index: number;
  label: string;
  theme: MonitorTheme;
  fonts: EditorialResolvedFonts;
  direction: Direction;
  accent: string;
}> = ({ index, label, theme, fonts, direction, accent }) => (
  <div
    dir={direction}
    style={{
      height: PANE_HEADER_H,
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      padding: '0 20px',
      borderBottom: `1px solid ${theme.rule}`,
    }}
  >
    <bdi
      dir="ltr"
      style={{ fontFamily: fonts.mono, fontSize: 18, fontWeight: 700, color: accent, letterSpacing: '0px' }}
    >
      {`0${index + 1}`}
    </bdi>
    <span
      style={{
        fontFamily: fonts.heading,
        fontSize: 21,
        fontWeight: 700,
        color: theme.ink,
        letterSpacing: fonts.letterSpacing,
        whiteSpace: 'nowrap',
      }}
    >
      <BidiText text={label} direction={direction} />
    </span>
  </div>
);

export const CoDirector3DMonitorStage: React.FC<CoDirector3DMonitorStageProps> = ({
  variant = 'executive-dossier',
  physics,
  startFrame = 0,
  pushInStartFrame = 150,
  pushInDurationInFrames = 54,
  stageTitle = 'غرفة المخرج',
  stageKicker = 'Co-Director · Session 04',
  paneLabels = DEFAULT_LABELS,
  qaItems = DEFAULT_QA,
  finalPane,
  finalBackground = ARCHIVAL_PAPER,
  seed = 24,
  brand,
  accentColor,
  zIndex = 20,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const direction = palette.direction;
  const accent = accentColor ?? palette.accent;
  const theme = resolveMonitorTheme(variant);
  const tier: EditorialPhysicsTier =
    physics ?? (variant === 'executive-dossier' ? 'institutional' : 'apple-ui');
  const config = resolveEditorialSpring(tier);
  const dirSign = direction === 'rtl' ? -1 : 1;

  const local = frame - startFrame;
  const enter = spring({ frame: local, fps, config });
  const push = spring({
    frame: frame - pushInStartFrame,
    fps,
    config,
    durationInFrames: Math.max(1, pushInDurationInFrames),
  });
  const syncSpan = Math.max(1, pushInStartFrame - startFrame);
  const sync = clamp01(local / syncSpan);

  const finalNode = (
    <div
      style={{
        width: CANVAS_W,
        height: CANVAS_H,
        position: 'relative',
        overflow: 'hidden',
        background: finalBackground,
      }}
    >
      {finalPane ?? (
        <DefaultFinalPreview fonts={fonts} direction={direction} accent={accent} />
      )}
    </div>
  );

  // Settled: hand off to a flat, natively rasterized full-bleed layer (geometry-identical).
  if (frame >= pushInStartFrame + pushInDurationInFrames) {
    return (
      <AbsoluteFill data-editorial-stage="co-director-monitor" style={{ zIndex }}>
        {finalNode}
      </AbsoluteFill>
    );
  }

  const pane4 = paneOrigin(3, direction);
  const pane4Cx = SCREEN_LEFT + pane4.x + PANE_W / 2;
  const pane4Cy = SCREEN_TOP + pane4.y + PANE_H / 2;
  const camScale = lerp(1, COVER_SCALE, push);
  const camTx = lerp(pane4Cx, CANVAS_W / 2, push) - camScale * pane4Cx;
  const camTy = lerp(pane4Cy, CANVAS_H / 2, push) - camScale * pane4Cy;

  const tiltY = dirSign * -12 * (1 - push);
  const tiltX = 7 * (1 - push);
  const entranceX = (1 - enter) * 180 * (direction === 'rtl' ? 1 : -1);
  const entranceOpacity = interpolate(enter, [0, 0.6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const chromeFade = interpolate(push, [0, 0.35], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const rand = createSeededRandom(seed);
  const waveEnvelope = Array.from({ length: 28 }, () => 0.35 + rand() * 0.65);
  const briefWidths = Array.from({ length: 5 }, () => 0.48 + rand() * 0.5);
  const trackClips = Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => 0.12 + rand() * 0.16)
  );

  const innerW = PANE_W - 40;
  const innerH = PANE_H - PANE_HEADER_H - 40;

  const renderPaneBody = (index: number): React.ReactNode => {
    if (index === 0) {
      const barW = innerW / waveEnvelope.length;
      const activeBars = Math.floor(sync * waveEnvelope.length);
      return (
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {briefWidths.map((w, i) => (
            <div
              key={`brief-${i}`}
              style={{
                height: 12,
                width: innerW * w,
                alignSelf: direction === 'rtl' ? 'flex-end' : 'flex-start',
                background: i === 0 ? theme.ink : theme.rule,
                borderRadius: 2,
              }}
            />
          ))}
          <svg width={innerW} height={innerH * 0.42} style={{ marginTop: 18 }}>
            {waveEnvelope.map((env, i) => {
              const pulse = Math.abs(Math.sin(i * 0.9 + local * 0.12));
              const h = Math.max(6, innerH * 0.42 * env * (0.3 + pulse * 0.7));
              const visualIndex = direction === 'rtl' ? waveEnvelope.length - 1 - i : i;
              return (
                <rect
                  key={`bar-${i}`}
                  x={visualIndex * barW + barW * 0.2}
                  y={(innerH * 0.42 - h) / 2}
                  width={barW * 0.6}
                  height={h}
                  rx={2}
                  fill={i < activeBars ? accent : theme.muted}
                />
              );
            })}
          </svg>
        </div>
      );
    }

    if (index === 1) {
      const trackTop = innerH * 0.52;
      const playheadX = direction === 'rtl' ? innerW * (1 - sync) : innerW * sync;
      return (
        <svg width={innerW} height={innerH} style={{ margin: 20 }}>
          <rect x={0} y={0} width={innerW} height={innerH * 0.44} fill="none" stroke={theme.muted} strokeDasharray="8 8" strokeWidth={2} />
          <rect x={innerW * 0.08} y={innerH * 0.06} width={innerW * 0.84} height={innerH * 0.1} fill="none" stroke={theme.muted} strokeWidth={2} />
          <rect x={innerW * 0.08} y={innerH * 0.2} width={innerW * 0.52} height={innerH * 0.18} fill="none" stroke={theme.muted} strokeWidth={2} />
          {trackClips.map((clips, row) => {
            let cursor = 0;
            return clips.map((w, c) => {
              const start = cursor;
              cursor += w + 0.04;
              const xStart = direction === 'rtl' ? innerW * (1 - start - w) : innerW * start;
              return (
                <rect
                  key={`clip-${row}-${c}`}
                  x={xStart}
                  y={trackTop + row * 64}
                  width={innerW * w}
                  height={44}
                  rx={4}
                  fill={row === 1 ? hexToRgba(accent, 0.75) : theme.rule}
                  stroke={theme.muted}
                  strokeWidth={1}
                />
              );
            });
          })}
          <line x1={playheadX} x2={playheadX} y1={trackTop - 18} y2={trackTop + 3 * 64} stroke={accent} strokeWidth={3} />
        </svg>
      );
    }

    if (index === 2) {
      const sealOn = spring({ frame: local - syncSpan * 0.74, fps, config });
      return (
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }} dir={direction}>
          {qaItems.map((item, i) => {
            const tick = spring({ frame: local - syncSpan * ((i + 1) / 6.4), fps, config });
            return (
              <div key={`qa-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 14, borderBottom: `1px solid ${theme.rule}`, paddingBottom: 14 }}>
                <svg width={30} height={30}>
                  <rect x={1} y={1} width={28} height={28} fill="none" stroke={theme.muted} strokeWidth={2} />
                  <path d="M7 15 L13 21 L23 9" fill="none" stroke={accent} strokeWidth={3.5} strokeLinecap="round" strokeDasharray={30} strokeDashoffset={30 * (1 - clamp01(tick))} />
                </svg>
                <span style={{ fontFamily: fonts.body, fontSize: 20, color: theme.ink, letterSpacing: fonts.letterSpacing }}>
                  <BidiText text={item} direction={direction} />
                </span>
              </div>
            );
          })}
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
            <svg width={150} height={150} style={{ transform: `scale(${0.6 + sealOn * 0.4}) rotate(${-8 * dirSign}deg)`, opacity: clamp01(sealOn) }}>
              <circle cx={75} cy={75} r={66} fill="none" stroke={accent} strokeWidth={4} />
              <circle cx={75} cy={75} r={54} fill="none" stroke={accent} strokeWidth={1.5} />
              <text x={75} y={86} textAnchor="middle" fontFamily={fonts.heading} fontSize={32} fontWeight={800} fill={accent} style={{ letterSpacing: '0px' }}>
                {direction === 'rtl' ? 'معتمد' : 'PASSED'}
              </text>
            </svg>
          </div>
        </div>
      );
    }

    return null;
  };

  const paneEnter = (index: number): number =>
    spring({ frame: local - 10 - index * 8, fps, config });

  return (
    <AbsoluteFill
      data-editorial-stage="co-director-monitor"
      style={{ zIndex, overflow: 'hidden', background: theme.stageBg }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '0 0',
          transform: `translate(${camTx.toFixed(3)}px, ${camTy.toFixed(3)}px) scale(${camScale.toFixed(5)})`,
        }}
      >
        <div
          dir={direction}
          style={{
            position: 'absolute',
            top: 96,
            left: 72,
            right: 72,
            opacity: entranceOpacity * chromeFade,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <bdi dir="ltr" style={{ fontFamily: fonts.mono, fontSize: 20, color: theme.muted, letterSpacing: '0px', alignSelf: 'flex-start' }}>
            {stageKicker}
          </bdi>
          <div style={{ fontFamily: fonts.heading, fontSize: 64, fontWeight: 800, color: theme.ink, letterSpacing: fonts.letterSpacing, lineHeight: 1.2 }}>
            <BidiText text={stageTitle} direction={direction} />
          </div>
        </div>

        <div
          style={{
            position: 'absolute',
            inset: 0,
            perspective: '1400px',
            perspectiveOrigin: `${pane4Cx}px ${SCREEN_TOP + SCREEN_H / 2}px`,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: SCREEN_LEFT - BEZEL,
              top: SCREEN_TOP - BEZEL,
              width: SCREEN_W + BEZEL * 2,
              height: SCREEN_H + BEZEL * 2,
              opacity: entranceOpacity,
              transform: `translateX(${entranceX.toFixed(2)}px) rotateX(${tiltX.toFixed(3)}deg) rotateY(${tiltY.toFixed(3)}deg)`,
              transformOrigin: '50% 50%',
            }}
          >
            {/* Stand (fades with chrome) */}
            <div style={{ position: 'absolute', left: '50%', top: SCREEN_H + BEZEL * 2, width: 120, height: 110, marginLeft: -60, background: theme.bezel, opacity: chromeFade, clipPath: 'polygon(30% 0, 70% 0, 82% 100%, 18% 100%)' }} />
            <div style={{ position: 'absolute', left: '50%', top: SCREEN_H + BEZEL * 2 + 104, width: 360, height: 14, marginLeft: -180, borderRadius: 7, background: theme.bezel, opacity: chromeFade }} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: interpolate(push, [0, 1], [26, 0]),
                background: theme.bezel,
                boxShadow:
                  variant === 'tech-pipeline'
                    ? `0 60px 140px rgba(0,0,0,0.6), 0 0 90px ${hexToRgba(accent, theme.glow * chromeFade)}`
                    : `0 50px 110px ${hexToRgba(SOVEREIGN_NAVY, 0.28 * chromeFade)}`,
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: BEZEL,
                top: BEZEL,
                width: SCREEN_W,
                height: SCREEN_H,
                background: theme.screen,
                overflow: 'hidden',
              }}
            >
              {[0, 1, 2, 3].map((index) => {
                const { x, y } = paneOrigin(index, direction);
                const e = paneEnter(index);
                const isFinal = index === 3;
                return (
                  <div
                    key={`pane-${index}`}
                    style={{
                      position: 'absolute',
                      left: x,
                      top: y,
                      width: PANE_W,
                      height: PANE_H,
                      background: isFinal ? finalBackground : theme.pane,
                      border: isFinal ? 'none' : `1px solid ${theme.rule}`,
                      borderRadius: isFinal ? interpolate(push, [0, 1], [10, 0]) : 10,
                      overflow: 'hidden',
                      opacity: clamp01(e),
                      transform: `translateY(${((1 - e) * 40).toFixed(2)}px)`,
                    }}
                  >
                    {isFinal ? (
                      <>
                        <div
                          style={{
                            position: 'absolute',
                            left: (PANE_W - CANVAS_W * FINAL_CONTENT_SCALE) / 2,
                            top: 0,
                            width: CANVAS_W,
                            height: CANVAS_H,
                            transformOrigin: '0 0',
                            transform: `scale(${FINAL_CONTENT_SCALE.toFixed(6)})`,
                          }}
                        >
                          {finalNode}
                        </div>
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, background: hexToRgba(theme.pane, 0.92), opacity: chromeFade }}>
                          <PaneHeader index={index} label={paneLabels[index]} theme={theme} fonts={fonts} direction={direction} accent={accent} />
                        </div>
                      </>
                    ) : (
                      <>
                        <PaneHeader index={index} label={paneLabels[index]} theme={theme} fonts={fonts} direction={direction} accent={accent} />
                        {renderPaneBody(index)}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const DefaultFinalPreview: React.FC<{
  fonts: EditorialResolvedFonts;
  direction: Direction;
  accent: string;
}> = ({ fonts, direction, accent }) => (
  <AbsoluteFill
    dir={direction}
    style={{
      background: ARCHIVAL_PAPER,
      padding: '220px 96px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      gap: 40,
    }}
  >
    <div style={{ width: 160, height: 10, background: accent }} />
    <div style={{ fontFamily: fonts.heading, fontSize: 118, fontWeight: 800, lineHeight: 1.2, color: SOVEREIGN_NAVY, letterSpacing: fonts.letterSpacing }}>
      <BidiText text={direction === 'rtl' ? 'النسخة النهائية جاهزة للنشر' : 'Final cut, ready to publish'} direction={direction} />
    </div>
    <div style={{ fontFamily: fonts.body, fontSize: 40, color: hexToRgba(SOVEREIGN_NAVY, 0.68), letterSpacing: fonts.letterSpacing }}>
      <BidiText text={direction === 'rtl' ? 'اعتُمدت عبر 4 مراحل في 1080x1920' : 'Approved across 4 stages at 1080x1920'} direction={direction} />
    </div>
  </AbsoluteFill>
);
