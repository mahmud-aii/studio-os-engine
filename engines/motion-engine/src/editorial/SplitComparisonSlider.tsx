import React from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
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
 * SplitComparisonSlider
 * Bounded comparison card with a frame-driven `< >` vertical wipe handle that
 * reveals the "Audited / Automated" layer over a muted "Manual / Chaos" layer.
 * The audited side is inline-end (right in LTR, mirrored to left in RTL).
 */

export interface WipeKeyframe {
  /** Absolute composition frame. */
  frame: number;
  /** Revealed fraction of the audited layer (0..1). */
  reveal: number;
}

export interface SplitComparisonSliderProps {
  manualLabel?: string;
  automatedLabel?: string;
  manualItems?: string[];
  automatedItems?: string[];
  /** Override layers (each rendered inside the full card bounds). */
  manualLayer?: React.ReactNode;
  automatedLayer?: React.ReactNode;
  wipeKeyframes?: WipeKeyframe[];
  physics?: EditorialPhysicsTier;
  /** Card bounds on the 1080x1920 canvas. */
  bounds?: { x: number; y: number; width: number; height: number };
  seed?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

const DEFAULT_KEYFRAMES: WipeKeyframe[] = [
  { frame: 0, reveal: 0.08 },
  { frame: 30, reveal: 0.86 },
  { frame: 78, reveal: 0.34 },
  { frame: 120, reveal: 0.62 },
];

/** Deterministic spring-eased reveal between sorted keyframes. */
export function computeWipeReveal(
  frame: number,
  fps: number,
  keyframes: WipeKeyframe[],
  tier: EditorialPhysicsTier = 'institutional'
): number {
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (sorted.length === 0) return 0.5;
  if (frame <= sorted[0].frame) return sorted[0].reveal;
  const config = resolveEditorialSpring(tier);
  let value = sorted[0].reveal;
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const next = sorted[i];
    if (frame < prev.frame) break;
    const t = spring({
      frame: frame - prev.frame,
      fps,
      config,
      durationInFrames: Math.max(1, next.frame - prev.frame),
    });
    value = lerp(value, next.reveal, t);
  }
  return Math.min(1, Math.max(0, value));
}

const ManualChaosLayer: React.FC<{
  items: string[];
  fonts: EditorialResolvedFonts;
  direction: Direction;
  width: number;
  height: number;
  seed: number;
}> = ({ items, fonts, direction, width, height, seed }) => {
  const rand = createSeededRandom(seed);
  return (
    <AbsoluteFill style={{ background: '#D9D5CC', filter: 'grayscale(1) contrast(0.82)' }}>
      {items.map((item, i) => {
        const rot = (rand() - 0.5) * 18;
        // Notes stay inside the manual half (inline-start side) so both layers read at any wipe.
        const regionW = width * 0.56;
        const regionStart = direction === 'rtl' ? width - regionW : 0;
        const x = regionStart + 30 + rand() * Math.max(0, regionW - 380 - 60);
        const y = 150 + i * ((height - 280) / Math.max(1, items.length)) + (rand() - 0.5) * 40;
        return (
          <div
            key={`manual-${i}`}
            dir={direction}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: 380,
              padding: '22px 26px',
              background: '#F1EEE7',
              border: '1px solid rgba(0,0,0,0.14)',
              boxShadow: '0 10px 22px rgba(0,0,0,0.12)',
              transform: `rotate(${rot.toFixed(2)}deg)`,
              fontFamily: fonts.body,
              fontSize: 30,
              color: '#4A4A4A',
              letterSpacing: fonts.letterSpacing,
              textDecoration: i % 2 === 0 ? 'line-through' : 'none',
            }}
          >
            <BidiText text={item} direction={direction} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const AuditedLayer: React.FC<{
  items: string[];
  fonts: EditorialResolvedFonts;
  direction: Direction;
  accent: string;
  width: number;
}> = ({ items, fonts, direction, accent, width }) => (
  <AbsoluteFill
    dir={direction}
    style={{
      background: ARCHIVAL_PAPER,
      // Content occupies the audited (inline-end) 56% so it reads as soon as the wipe passes midpoint.
      paddingTop: 150,
      paddingBottom: 64,
      paddingLeft: direction === 'rtl' ? 56 : width * 0.44 + 24,
      paddingRight: direction === 'rtl' ? width * 0.44 + 24 : 56,
      display: 'flex',
      flexDirection: 'column',
      gap: 26,
    }}
  >
    {items.map((item, i) => (
      <div
        key={`audited-${i}`}
        style={{ display: 'flex', alignItems: 'center', gap: 22, paddingBottom: 22, borderBottom: `1px solid ${hexToRgba(SOVEREIGN_NAVY, 0.16)}` }}
      >
        <svg width={40} height={40}>
          <circle cx={20} cy={20} r={18} fill="none" stroke={accent} strokeWidth={3} />
          <path d="M11 20 L17 26 L29 13" fill="none" stroke={accent} strokeWidth={3.5} strokeLinecap="round" />
        </svg>
        <span style={{ fontFamily: fonts.heading, fontSize: 34, fontWeight: 700, color: SOVEREIGN_NAVY, letterSpacing: fonts.letterSpacing }}>
          <BidiText text={item} direction={direction} />
        </span>
      </div>
    ))}
  </AbsoluteFill>
);

const CornerCaption: React.FC<{
  text: string;
  side: 'left' | 'right';
  color: string;
  fonts: EditorialResolvedFonts;
  direction: Direction;
}> = ({ text, side, color, fonts, direction }) => (
  <div
    dir={direction}
    style={{ position: 'absolute', top: 48, [side]: 48, display: 'flex', flexDirection: 'column', alignItems: side === 'left' ? 'flex-start' : 'flex-end', gap: 10 }}
  >
    <span style={{ fontFamily: fonts.heading, fontSize: 30, fontWeight: 800, color, letterSpacing: fonts.letterSpacing, whiteSpace: 'nowrap' }}>
      <BidiText text={text} direction={direction} />
    </span>
    <div style={{ width: 84, height: 3, background: color }} />
  </div>
);

export const SplitComparisonSlider: React.FC<SplitComparisonSliderProps> = ({
  manualLabel = 'يدوي · فوضى',
  automatedLabel = 'مُدقَّق · مؤتمت',
  manualItems = ['ملفات Excel متفرقة', 'موافقات عبر WhatsApp', 'نسخ 7 مختلفة', 'مواعيد ضائعة'],
  automatedItems = ['مصدر واحد للحقيقة', 'اعتماد آلي خلال 24h', 'سجل تدقيق كامل', 'تنبيهات في وقتها'],
  manualLayer,
  automatedLayer,
  wipeKeyframes = DEFAULT_KEYFRAMES,
  physics = 'institutional',
  bounds = { x: 72, y: 420, width: 936, height: 1080 },
  seed = 11,
  brand,
  accentColor,
  zIndex = 16,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const direction = palette.direction;
  const accent = accentColor ?? palette.accent;
  const isRtl = direction === 'rtl';

  const reveal = computeWipeReveal(frame, fps, wipeKeyframes, physics);
  const { width, height } = bounds;
  // Audited side: right in LTR, left in RTL. Handle x measured from card's left edge.
  const handleX = isRtl ? width * reveal : width * (1 - reveal);
  const clip = isRtl
    ? `inset(0 ${((1 - reveal) * 100).toFixed(3)}% 0 0)`
    : `inset(0 0 0 ${((1 - reveal) * 100).toFixed(3)}%)`;

  return (
    <AbsoluteFill data-editorial-stage="split-comparison" style={{ zIndex, pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          left: bounds.x,
          top: bounds.y,
          width,
          height,
          borderRadius: 28,
          overflow: 'hidden',
          border: `2px solid ${SOVEREIGN_NAVY}`,
          boxShadow: `0 30px 70px ${hexToRgba(SOVEREIGN_NAVY, 0.16)}`,
        }}
      >
        {manualLayer ?? (
          <ManualChaosLayer items={manualItems} fonts={fonts} direction={direction} width={width} height={height} seed={seed} />
        )}
        <CornerCaption text={manualLabel} side={isRtl ? 'right' : 'left'} color="#555555" fonts={fonts} direction={direction} />

        <div style={{ position: 'absolute', inset: 0, clipPath: clip }}>
          {automatedLayer ?? (
            <AuditedLayer items={automatedItems} fonts={fonts} direction={direction} accent={accent} width={width} />
          )}
          <CornerCaption text={automatedLabel} side={isRtl ? 'left' : 'right'} color={SOVEREIGN_NAVY} fonts={fonts} direction={direction} />
        </div>

        {/* `< >` wipe handle */}
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: handleX - 2, width: 4, background: SOVEREIGN_NAVY }} />
        <svg
          width={92}
          height={92}
          style={{ position: 'absolute', left: handleX - 46, top: height / 2 - 46, overflow: 'visible' }}
        >
          <circle cx={46} cy={46} r={44} fill={ARCHIVAL_PAPER} stroke={SOVEREIGN_NAVY} strokeWidth={4} />
          <path d="M38 32 L24 46 L38 60" fill="none" stroke={SOVEREIGN_NAVY} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M54 32 L68 46 L54 60" fill="none" stroke={accent} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </AbsoluteFill>
  );
};
