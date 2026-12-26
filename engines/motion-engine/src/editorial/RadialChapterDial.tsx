import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';
import { GLASS_SURFACE_STYLE } from './GlassArchPair.js';

export interface ChapterDialEntry {
  numeral: string;
  label?: string;
}

export interface RadialDialKeyframe {
  atFrame: number;
  activeIndex: number;
}

export interface RadialChapterDialProps {
  chapters?: ChapterDialEntry[];
  activeIndex?: number;
  timeline?: RadialDialKeyframe[];
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

const DEFAULT_CHAPTERS: ChapterDialEntry[] = [
  { numeral: '01' },
  { numeral: '02' },
  { numeral: '03' },
  { numeral: '04' },
];

export const RadialChapterDial: React.FC<RadialChapterDialProps> = ({
  chapters = DEFAULT_CHAPTERS,
  activeIndex = 0,
  timeline,
  brand,
  accentColor,
  zIndex = 22,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const resolvedAccent = accentColor ?? palette.accent;

  const sortedTimeline: RadialDialKeyframe[] =
    timeline && timeline.length > 0
      ? [...timeline].sort((a, b) => a.atFrame - b.atFrame)
      : [{ atFrame: 0, activeIndex }];

  let springActiveIdx = sortedTimeline[0].activeIndex;
  let discreteActiveIdx = sortedTimeline[0].activeIndex;

  for (let i = 1; i < sortedTimeline.length; i++) {
    const kf = sortedTimeline[i];
    if (frame < kf.atFrame) break;
    const p = spring({
      fps,
      frame: frame - kf.atFrame,
      config: { stiffness: 180, damping: 24, mass: 0.9 },
    });
    springActiveIdx = interpolate(p, [0, 1], [springActiveIdx, kf.activeIndex]);
    discreteActiveIdx = kf.activeIndex;
  }

  const clampedIdx = Math.min(chapters.length - 1, Math.max(0, discreteActiveIdx));
  const activeChapter = chapters[clampedIdx];
  const stepAngleDeg = 30;
  const wheelRadius = 250;
  const ringRadius = 186;

  return (
    <div
      data-editorial-dial="radial-chapter-dial"
      style={{
        position: 'absolute',
        top: 1640,
        left: 0,
        width: 1080,
        height: 280,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex,
      }}
    >
      {/* Semi-circular frosted wheel centered at bottom (540, 1920) */}
      <div
        style={{
          ...GLASS_SURFACE_STYLE,
          position: 'absolute',
          left: 540 - wheelRadius,
          top: 280 - wheelRadius,
          width: wheelRadius * 2,
          height: wheelRadius * 2,
          borderRadius: wheelRadius,
          backgroundColor: 'rgba(11, 18, 22, 0.72)',
          boxShadow: `0 -14px 48px rgba(4, 8, 12, 0.45), inset 0 1px 0 rgba(255,255,255,0.45)`,
        }}
      >
        {/* Subtle inner dial ring */}
        <div
          style={{
            position: 'absolute',
            left: 52,
            top: 52,
            right: 52,
            bottom: 52,
            borderRadius: '50%',
            border: '1px dashed rgba(255, 255, 255, 0.16)',
          }}
        />

        {/* Rotating chapter numerals */}
        {chapters.map((ch, idx) => {
          const angleDeg = (idx - springActiveIdx) * stepAngleDeg;
          const angleRad = (angleDeg * Math.PI) / 180;
          const x = wheelRadius + Math.sin(angleRad) * ringRadius;
          const y = wheelRadius - Math.cos(angleRad) * ringRadius;
          const distance = Math.abs(idx - springActiveIdx);
          const isNearest = idx === clampedIdx;
          const itemOpacity = Math.max(0.42, 1 - distance * 0.34);
          const itemScale = isNearest ? 1.12 : Math.max(0.76, 1 - distance * 0.15);

          return (
            <div
              key={`${ch.numeral}-${idx}`}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                transform: `translate(-50%, -50%) scale(${itemScale.toFixed(3)})`,
                opacity: itemOpacity,
                padding: isNearest ? '8px 18px' : '4px 10px',
                borderRadius: 999,
                backgroundColor: isNearest
                  ? hexToRgba(resolvedAccent, 0.22)
                  : 'transparent',
                border: isNearest
                  ? `1.5px solid ${hexToRgba(resolvedAccent, 0.72)}`
                  : '1.5px solid transparent',
                boxShadow: isNearest
                  ? `0 0 24px ${hexToRgba(resolvedAccent, 0.36)}`
                  : 'none',
              }}
            >
              <bdi
                dir="ltr"
                style={{
                  unicodeBidi: 'isolate',
                  fontFamily: fonts.mono,
                  fontSize: isNearest ? 30 : 22,
                  fontWeight: 800,
                  color: isNearest ? '#FFFFFF' : 'rgba(248, 250, 252, 0.72)',
                }}
              >
                {ch.numeral}
              </bdi>
            </div>
          );
        })}
      </div>

      {/* 12 o'clock active notch needle */}
      <div
        style={{
          position: 'absolute',
          top: 8,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 3,
        }}
      >
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: 99,
            backgroundColor: resolvedAccent,
            boxShadow: `0 0 14px ${resolvedAccent}`,
          }}
        />
        <div
          style={{
            width: 3,
            height: 16,
            borderRadius: 99,
            backgroundColor: resolvedAccent,
          }}
        />
      </div>

      {/* Active chapter label below dial center */}
      {activeChapter?.label ? (
        <div
          dir={palette.direction}
          style={{
            position: 'absolute',
            bottom: 24,
            left: 340,
            right: 340,
            textAlign: 'center',
            fontFamily: fonts.heading,
            fontSize: 22,
            fontWeight: 700,
            color: 'rgba(248, 250, 252, 0.92)',
            letterSpacing: fonts.letterSpacing,
          }}
        >
          <BidiText text={activeChapter.label} direction={palette.direction} />
        </div>
      ) : null}
    </div>
  );
};
