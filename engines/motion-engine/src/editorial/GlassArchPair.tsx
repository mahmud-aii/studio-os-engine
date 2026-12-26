import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';

export type GlassArchMode = 'bottom-arch' | 'opposing-diagonal';

export interface GlassArchPairProps {
  mode: GlassArchMode;
  chapterIndex?: string;
  title: string;
  subtitle?: string;
  secondaryTag?: string;
  secondaryTitle?: string;
  bottomOffset?: number;
  startFrame?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

export const GLASS_SURFACE_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(13, 21, 24, 0.56)',
  backdropFilter: 'blur(18px) saturate(135%)',
  WebkitBackdropFilter: 'blur(18px) saturate(135%)',
  borderTop: '1.5px solid rgba(255, 255, 255, 0.55)',
  borderLeft: '1px solid rgba(255, 255, 255, 0.22)',
  borderRight: '1px solid rgba(255, 255, 255, 0.22)',
  borderBottom: '1px solid rgba(255, 255, 255, 0.14)',
  boxShadow: '0 24px 54px rgba(4, 9, 12, 0.36)',
};

export const GlassArchPair: React.FC<GlassArchPairProps> = ({
  mode,
  chapterIndex = '02',
  title,
  subtitle,
  secondaryTag = 'NEXT',
  secondaryTitle,
  bottomOffset = 296,
  startFrame = 0,
  brand,
  accentColor,
  zIndex = 18,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const resolvedAccent = accentColor ?? palette.accent;

  const localFrame = Math.max(0, frame - startFrame);
  const archEnter = spring({
    fps,
    frame: localFrame,
    config: { stiffness: 195, damping: 24, mass: 0.9 },
  });
  const secondEnter = spring({
    fps,
    frame: Math.max(0, localFrame - 4),
    config: { stiffness: 195, damping: 24, mass: 0.9 },
  });

  if (mode === 'bottom-arch') {
    return (
      <div
        dir={palette.direction}
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          bottom: 132,
          zIndex,
          pointerEvents: 'none',
          display: 'flex',
          justifyContent: 'center',
          opacity: archEnter,
          transform: `translateY(${interpolate(archEnter, [0, 1], [34, 0])}px)`,
        }}
      >
        <div
          style={{
            ...GLASS_SURFACE_STYLE,
            width: '100%',
            padding: '44px 52px 38px 52px',
            borderRadius: '180px 180px 36px 36px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 14,
          }}
        >
          <span
            style={{
              fontFamily: fonts.mono,
              fontSize: 20,
              fontWeight: 700,
              color: resolvedAccent,
              padding: '6px 18px',
              borderRadius: 999,
              backgroundColor: hexToRgba(resolvedAccent, 0.16),
              border: `1px solid ${hexToRgba(resolvedAccent, 0.52)}`,
              direction: 'ltr',
            }}
          >
            CHAPTER {chapterIndex}
          </span>

          <h3
            style={{
              margin: 0,
              fontFamily: fonts.cairoDisplay,
              fontSize: 46,
              fontWeight: 800,
              color: '#FFFFFF',
              lineHeight: 1.28,
              letterSpacing: fonts.letterSpacing,
            }}
          >
            <BidiText text={title} direction={palette.direction} />
          </h3>

          {subtitle ? (
            <p
              style={{
                margin: 0,
                fontFamily: fonts.body,
                fontSize: 26,
                fontWeight: 500,
                color: 'rgba(248, 250, 252, 0.84)',
                lineHeight: 1.45,
                letterSpacing: fonts.letterSpacing,
              }}
            >
              <BidiText text={subtitle} direction={palette.direction} />
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex,
        pointerEvents: 'none',
      }}
    >
      {/* Top-Left diagonal arch (positioned in top-left corridor, clear of center head framing) */}
      <div
        dir={palette.direction}
        style={{
          ...GLASS_SURFACE_STYLE,
          position: 'absolute',
          top: 64,
          left: 56,
          width: 344,
          padding: '28px 30px 36px 30px',
          borderRadius: '32px 32px 156px 32px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          opacity: archEnter,
          transform: `translate3d(${interpolate(archEnter, [0, 1], [-24, 0])}px, ${interpolate(archEnter, [0, 1], [-18, 0])}px, 0)`,
        }}
      >
        <span
          style={{
            fontFamily: fonts.mono,
            fontSize: 18,
            fontWeight: 700,
            color: resolvedAccent,
            direction: 'ltr',
            alignSelf: 'flex-start',
          }}
        >
          {chapterIndex} · {secondaryTag}
        </span>

        <div
          style={{
            fontFamily: fonts.cairoDisplay,
            fontSize: 30,
            fontWeight: 800,
            color: '#FFFFFF',
            lineHeight: 1.32,
            letterSpacing: fonts.letterSpacing,
          }}
        >
          <BidiText text={secondaryTitle ?? title} direction={palette.direction} />
        </div>
      </div>

      {/* Bottom-Right opposing diagonal arch */}
      <div
        dir={palette.direction}
        style={{
          ...GLASS_SURFACE_STYLE,
          position: 'absolute',
          bottom: bottomOffset,
          right: 56,
          width: 448,
          padding: '38px 36px 30px 36px',
          borderRadius: '156px 32px 32px 32px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          opacity: secondEnter,
          transform: `translate3d(${interpolate(secondEnter, [0, 1], [24, 0])}px, ${interpolate(secondEnter, [0, 1], [22, 0])}px, 0)`,
        }}
      >
        <div
          style={{
            fontFamily: fonts.cairoDisplay,
            fontSize: 38,
            fontWeight: 800,
            color: '#FFFFFF',
            lineHeight: 1.28,
            letterSpacing: fonts.letterSpacing,
          }}
        >
          <BidiText text={title} direction={palette.direction} />
        </div>

        {subtitle ? (
          <div
            style={{
              fontFamily: fonts.body,
              fontSize: 23,
              fontWeight: 500,
              color: 'rgba(248, 250, 252, 0.85)',
              lineHeight: 1.45,
              letterSpacing: fonts.letterSpacing,
            }}
          >
            <BidiText text={subtitle} direction={palette.direction} />
          </div>
        ) : null}
      </div>
    </div>
  );
};
