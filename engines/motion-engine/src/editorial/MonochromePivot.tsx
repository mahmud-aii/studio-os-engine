import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';

export interface MonochromePivotProps {
  setupText: string;
  pivotKeyword: string;
  startFrame?: number;
  endFrame?: number;
  rampFrames?: number;
  yOffset?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

export function computeMonochromeRamp(
  frame: number,
  startFrame = 0,
  endFrame?: number,
  rampFrames = 8
): number {
  const safeRamp = Math.max(1, rampFrames);
  if (frame < startFrame) return 0;
  const fadeIn = interpolate(frame, [startFrame, startFrame + safeRamp], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  if (typeof endFrame === 'number') {
    if (frame >= endFrame) return 0;
    const fadeOut = interpolate(frame, [endFrame - safeRamp, endFrame], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    return Math.min(fadeIn, fadeOut);
  }
  return fadeIn;
}

export const MonochromePivot: React.FC<MonochromePivotProps> = ({
  setupText,
  pivotKeyword,
  startFrame = 0,
  endFrame,
  rampFrames = 8,
  yOffset = 1150,
  brand,
  accentColor,
  zIndex = 24,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);

  const rampOpacity = computeMonochromeRamp(frame, startFrame, endFrame, rampFrames);
  if (rampOpacity <= 0.005) {
    return null;
  }

  const localFrame = Math.max(0, frame - startFrame);
  const keywordSpring = spring({
    fps,
    frame: Math.max(0, localFrame - 3),
    config: { stiffness: 220, damping: 20, mass: 0.8 },
  });

  const resolvedAccent = accentColor ?? palette.accent;
  const translateY = interpolate(rampOpacity, [0, 1], [18, 0]);
  const keywordScale = interpolate(keywordSpring, [0, 1], [0.9, 1]);

  return (
    <div
      dir={palette.direction}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex,
        pointerEvents: 'none',
        opacity: rampOpacity,
      }}
    >
      {/* Subtle dark editorial vignette behind chest text for high WCAG contrast */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 980,
          background:
            'linear-gradient(180deg, rgba(6,10,12,0) 0%, rgba(6,10,12,0.52) 40%, rgba(6,10,12,0.82) 100%)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          top: yOffset,
          left: 76,
          right: 76,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 22,
          transform: `translateY(${translateY}px)`,
        }}
      >
        <div
          style={{
            fontFamily: fonts.heading,
            fontSize: 48,
            fontWeight: 700,
            lineHeight: 1.38,
            color: '#FFFFFF',
            letterSpacing: fonts.letterSpacing,
            textShadow: '0 8px 26px rgba(0, 0, 0, 0.72)',
          }}
        >
          <BidiText text={setupText} direction={palette.direction} />
        </div>

        <div
          style={{
            fontFamily: fonts.cairoDisplay,
            fontSize: 96,
            fontWeight: 900,
            lineHeight: 1.15,
            color: resolvedAccent,
            letterSpacing: fonts.letterSpacing,
            transform: `scale(${keywordScale})`,
            textShadow: `0 0 28px ${hexToRgba(resolvedAccent, 0.62)}, 0 0 64px ${hexToRgba(resolvedAccent, 0.34)}, 0 12px 30px rgba(0, 0, 0, 0.75)`,
          }}
        >
          <BidiText text={pivotKeyword} direction={palette.direction} />
        </div>
      </div>
    </div>
  );
};
