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

export interface EdgeGlassTabStep {
  atFrame: number;
  value: string;
  label?: string;
}

export interface FloatingEdgeGlassTabProps {
  value?: string;
  label?: string;
  steps?: EdgeGlassTabStep[];
  side?: 'left' | 'right';
  top?: number;
  startFrame?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

export const FloatingEdgeGlassTab: React.FC<FloatingEdgeGlassTabProps> = ({
  value = '1H',
  label,
  steps,
  side = 'left',
  top = 790,
  startFrame = 0,
  brand,
  accentColor,
  zIndex = 20,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const resolvedAccent = accentColor ?? palette.accent;

  const sortedSteps =
    steps && steps.length > 0
      ? [...steps].sort((a, b) => a.atFrame - b.atFrame)
      : [{ atFrame: startFrame, value, label }];

  let activeStep = sortedSteps[0];
  let stepTriggerFrame = sortedSteps[0].atFrame;
  for (const step of sortedSteps) {
    if (frame >= step.atFrame) {
      activeStep = step;
      stepTriggerFrame = step.atFrame;
    }
  }

  const enter = spring({
    fps,
    frame: Math.max(0, frame - startFrame),
    config: { stiffness: 205, damping: 23, mass: 0.85 },
  });

  const stepPulse = spring({
    fps,
    frame: Math.max(0, frame - stepTriggerFrame),
    config: { stiffness: 240, damping: 18, mass: 0.7 },
  });

  const isLeft = side === 'left';
  const slideOffset = interpolate(enter, [0, 1], [isLeft ? -160 : 160, 0]);
  const valueScale = interpolate(stepPulse, [0, 1], [0.86, 1]);

  return (
    <div
      style={{
        position: 'absolute',
        top,
        left: isLeft ? 0 : undefined,
        right: isLeft ? undefined : 0,
        zIndex,
        pointerEvents: 'none',
        opacity: enter,
        transform: `translateX(${slideOffset}px)`,
      }}
    >
      <div
        dir={palette.direction}
        style={{
          ...GLASS_SURFACE_STYLE,
          borderRadius: isLeft ? '0 28px 28px 0' : '28px 0 0 28px',
          borderLeft: isLeft ? 'none' : GLASS_SURFACE_STYLE.borderLeft,
          borderRight: isLeft ? GLASS_SURFACE_STYLE.borderRight : 'none',
          padding: isLeft ? '20px 30px 20px 34px' : '20px 34px 20px 30px',
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          backgroundColor: 'rgba(13, 21, 24, 0.72)',
        }}
      >
        <div
          style={{
            padding: '10px 18px',
            borderRadius: 16,
            backgroundColor: hexToRgba(resolvedAccent, 0.2),
            border: `1.5px solid ${hexToRgba(resolvedAccent, 0.65)}`,
            transform: `scale(${valueScale})`,
          }}
        >
          <bdi
            dir="ltr"
            style={{
              unicodeBidi: 'isolate',
              fontFamily: fonts.mono,
              fontSize: 34,
              fontWeight: 800,
              color: resolvedAccent,
              lineHeight: 1,
            }}
          >
            {activeStep.value}
          </bdi>
        </div>

        {(activeStep.label ?? label) ? (
          <span
            style={{
              fontFamily: fonts.heading,
              fontSize: 25,
              fontWeight: 700,
              color: '#F8FAFC',
              letterSpacing: fonts.letterSpacing,
              lineHeight: 1.3,
              whiteSpace: 'nowrap',
            }}
          >
            <BidiText
              text={activeStep.label ?? label ?? ''}
              direction={palette.direction}
            />
          </span>
        ) : null}
      </div>
    </div>
  );
};
