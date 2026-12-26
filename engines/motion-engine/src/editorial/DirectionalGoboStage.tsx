import React, { useId } from 'react';
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  isEditorialVideoAsset,
  normalizeEditorialMediaPath,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';

export const GOBO_TEXT_SHADOW =
  '10px 16px 18px rgba(18,24,20,0.16), 24px 38px 36px rgba(18,24,20,0.09)';

export type GoboStageVariant = 'sunlit' | 'moonlit';

export interface GoboChecklistStep {
  indexLabel?: string;
  title: string;
  detail?: string;
  done?: boolean;
}

export interface DirectionalGoboStageProps {
  variant?: GoboStageVariant;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  dimProgress?: number;
  checklistSteps?: GoboChecklistStep[];
  checklistTop?: number;
  zIndex?: number;
  children?: React.ReactNode;
}

export interface TintedMonochromeBrollCardProps {
  mediaSrc?: string;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  label?: string;
  caption?: string;
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

export const TintedMonochromeBrollCard: React.FC<TintedMonochromeBrollCardProps> = ({
  mediaSrc,
  brand,
  accentColor,
  label,
  caption,
  width = '100%',
  height = 420,
  borderRadius = 26,
  style,
  children,
}) => {
  const frame = useCurrentFrame();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const resolvedTint = accentColor ?? palette.sunlitAccent;
  const normalized = mediaSrc ? normalizeEditorialMediaPath(mediaSrc) : undefined;

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        borderRadius,
        overflow: 'hidden',
        backgroundColor: '#EAE5DB',
        border: '1.5px solid rgba(18, 24, 20, 0.14)',
        boxShadow: '0 22px 48px rgba(18, 24, 20, 0.16)',
        ...style,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          filter: 'grayscale(100%) contrast(1.08)',
        }}
      >
        {normalized ? (
          isEditorialVideoAsset(normalized) ? (
            <OffthreadVideo
              src={staticFile(normalized)}
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Img
              src={staticFile(normalized)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )
        ) : (
          children ?? (
            <div
              style={{
                width: '100%',
                height: '100%',
                background:
                  'linear-gradient(135deg, #D9D5CC 0%, #B8B2A6 52%, #7D786E 100%)',
                position: 'relative',
              }}
            >
              <svg viewBox="0 0 880 420" width="100%" height="100%">
                <rect x="48" y="42" width="320" height="336" rx="18" fill="#5A5852" opacity="0.35" />
                <rect x="404" y="42" width="428" height="156" rx="18" fill="#464540" opacity="0.28" />
                <rect x="404" y="222" width="428" height="156" rx="18" fill="#32312E" opacity="0.24" />
                {Array.from({ length: 8 }).map((_, idx) => {
                  const barH = 68 + Math.sin(frame / 28 + idx * 0.8) * 34;
                  return (
                    <rect
                      key={idx}
                      x={88 + idx * 32}
                      y={318 - barH}
                      width="18"
                      height={barH}
                      rx="6"
                      fill="#1F1E1C"
                      opacity="0.52"
                    />
                  );
                })}
                <circle cx="620" cy="120" r="46" fill="none" stroke="#1E1D1B" strokeWidth="5" opacity="0.45" />
              </svg>
            </div>
          )
        )}
      </div>

      {/* 12% brand-accent multiply tint */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: resolvedTint,
          opacity: 0.12,
          mixBlendMode: 'multiply',
          pointerEvents: 'none',
        }}
      />

      {label || caption ? (
        <div
          dir={palette.direction}
          style={{
            position: 'absolute',
            insetInline: 24,
            bottom: 22,
            padding: '14px 20px',
            borderRadius: 16,
            backgroundColor: 'rgba(18, 24, 20, 0.78)',
            borderTop: '1px solid rgba(255, 255, 255, 0.35)',
            color: '#F8FAFC',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          {label ? (
            <span
              style={{
                fontFamily: fonts.mono,
                fontSize: 15,
                fontWeight: 700,
                color: palette.accent,
                direction: 'ltr',
                alignSelf: 'flex-start',
              }}
            >
              {label}
            </span>
          ) : null}
          {caption ? (
            <span
              style={{
                fontFamily: fonts.body,
                fontSize: 22,
                fontWeight: 600,
                letterSpacing: fonts.letterSpacing,
                lineHeight: 1.35,
              }}
            >
              <BidiText text={caption} direction={palette.direction} />
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export const DirectionalGoboStage: React.FC<DirectionalGoboStageProps> = ({
  variant = 'sunlit',
  brand,
  accentColor,
  dimProgress = 0,
  checklistSteps,
  checklistTop = 830,
  zIndex = 1,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const grainId = useId().replace(/:/g, '');
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);

  const isSunlit = variant === 'sunlit';
  const resolvedAccent = isSunlit ? palette.sunlitAccent : palette.accent;
  const clampedDim = Math.min(0.55, Math.max(0, dimProgress));
  const oscillation = Math.sin(frame / 54) * 7;

  const baseBackground = isSunlit
    ? `linear-gradient(150deg, #F3F0EA 0%, #EDE8DF 48%, #E5E0D5 100%)`
    : `linear-gradient(150deg, #0B1215 0%, #0E181C 52%, #111D22 100%)`;

  const ambientWash = isSunlit
    ? `radial-gradient(circle at 82% 14%, ${hexToRgba(resolvedAccent, 0.14)} 0%, transparent 56%), radial-gradient(circle at 18% 84%, rgba(255, 250, 238, 0.72) 0%, transparent 52%)`
    : `radial-gradient(circle at 78% 18%, ${hexToRgba(resolvedAccent, 0.2)} 0%, transparent 58%), radial-gradient(circle at 20% 82%, ${hexToRgba(palette.primary, 0.34)} 0%, transparent 54%)`;

  const slatPattern = isSunlit
    ? 'repeating-linear-gradient(90deg, rgba(255, 252, 244, 0.56) 0px, rgba(255, 252, 244, 0.56) 64px, rgba(28, 34, 28, 0.085) 64px, rgba(28, 34, 28, 0.085) 148px)'
    : `repeating-linear-gradient(90deg, ${hexToRgba(resolvedAccent, 0.12)} 0px, ${hexToRgba(resolvedAccent, 0.12)} 58px, rgba(3, 7, 10, 0.36) 58px, rgba(3, 7, 10, 0.36) 144px)`;

  const botanicalColor = isSunlit ? '#1E2722' : resolvedAccent;
  const botanicalOpacity = isSunlit ? 0.115 : 0.14;

  return (
    <AbsoluteFill
      data-gobo-variant={variant}
      style={{
        background: baseBackground,
        overflow: 'hidden',
        zIndex,
      }}
    >
      {/* Ambient architectural wash */}
      <AbsoluteFill style={{ background: ambientWash, pointerEvents: 'none' }} />

      {/* -32deg blurred window-blind light & shadow slats */}
      <div
        style={{
          position: 'absolute',
          inset: -340,
          transform: 'rotate(-32deg)',
          backgroundImage: slatPattern,
          filter: 'blur(12px)',
          pointerEvents: 'none',
        }}
      />

      {/* Top-right palm silhouette gobo */}
      <svg
        viewBox="0 0 420 420"
        width={420}
        height={420}
        style={{
          position: 'absolute',
          top: -36,
          right: -42,
          opacity: botanicalOpacity,
          filter: 'blur(7px)',
          transform: `translate3d(${oscillation.toFixed(2)}px, ${(oscillation * 0.55).toFixed(2)}px, 0)`,
          pointerEvents: 'none',
        }}
      >
        <g fill={botanicalColor}>
          <path d="M405 18 C320 44 252 104 202 184 C260 120 330 72 414 48 Z" />
          <path d="M398 54 C308 98 240 166 172 260 C236 184 314 128 408 92 Z" />
          <path d="M412 104 C318 148 258 220 218 320 C276 238 338 180 416 146 Z" />
          <path d="M364 16 C286 30 220 68 158 134 C222 86 292 52 374 36 Z" />
          <path d="M416 158 C342 198 292 268 274 358 C316 286 364 232 418 198 Z" />
        </g>
      </svg>

      {/* Bottom-left olive branch silhouette gobo */}
      <svg
        viewBox="0 0 420 420"
        width={420}
        height={420}
        style={{
          position: 'absolute',
          bottom: -24,
          left: -34,
          opacity: botanicalOpacity,
          filter: 'blur(7px)',
          transform: `translate3d(${(-oscillation * 0.85).toFixed(2)}px, ${(oscillation * 0.5).toFixed(2)}px, 0)`,
          pointerEvents: 'none',
        }}
      >
        <g fill={botanicalColor}>
          <path d="M12 406 C104 328 198 262 316 226 L322 238 C206 274 114 338 24 416 Z" />
          <ellipse cx="122" cy="306" rx="44" ry="15" transform="rotate(-48 122 306)" />
          <ellipse cx="174" cy="342" rx="46" ry="15" transform="rotate(-12 174 342)" />
          <ellipse cx="188" cy="256" rx="44" ry="14" transform="rotate(-54 188 256)" />
          <ellipse cx="246" cy="296" rx="46" ry="14" transform="rotate(-14 246 296)" />
          <ellipse cx="268" cy="218" rx="42" ry="13" transform="rotate(-42 268 218)" />
          <ellipse cx="328" cy="242" rx="38" ry="12" transform="rotate(-18 328 242)" />
        </g>
      </svg>

      {/* 2.8% inline SVG fractal film grain */}
      <svg
        width="100%"
        height="100%"
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.028,
          pointerEvents: 'none',
        }}
      >
        <filter id={`grain-${grainId}`}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grain-${grainId})`} />
      </svg>

      {/* Optional dimming scrim (0..0.55) for diagonal 3-step checklists */}
      {clampedDim > 0 ? (
        <AbsoluteFill
          style={{
            backgroundColor: '#0A100E',
            opacity: clampedDim,
            pointerEvents: 'none',
          }}
        />
      ) : null}

      {/* Optional built-in diagonal 3-step checklist cards */}
      {checklistSteps && checklistSteps.length > 0 ? (
        <div
          dir={palette.direction}
          style={{
            position: 'absolute',
            top: checklistTop,
            left: 64,
            right: 64,
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
            zIndex: 4,
          }}
        >
          {checklistSteps.slice(0, 3).map((step, idx) => {
            const enter = spring({
              fps,
              frame: Math.max(0, frame - idx * 8),
              config: { damping: 22, stiffness: 180 },
            });
            const diagonalShift = (idx - 1) * -28;
            const useLightText = !isSunlit || clampedDim >= 0.25;

            return (
              <div
                key={idx}
                style={{
                  alignSelf: idx === 0 ? 'flex-start' : idx === 1 ? 'center' : 'flex-end',
                  width: 780,
                  padding: '24px 30px',
                  borderRadius: 24,
                  backgroundColor: useLightText
                    ? 'rgba(14, 22, 24, 0.72)'
                    : 'rgba(255, 255, 255, 0.72)',
                  backdropFilter: 'blur(16px) saturate(130%)',
                  WebkitBackdropFilter: 'blur(16px) saturate(130%)',
                  borderTop: '1.5px solid rgba(255, 255, 255, 0.55)',
                  borderInlineStart: `5px solid ${resolvedAccent}`,
                  boxShadow: '0 20px 44px rgba(12, 18, 16, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 22,
                  opacity: enter,
                  transform: `translate3d(${diagonalShift}px, ${interpolate(enter, [0, 1], [24, 0])}px, 0)`,
                }}
              >
                <div
                  style={{
                    minWidth: 58,
                    height: 58,
                    borderRadius: 16,
                    backgroundColor: hexToRgba(resolvedAccent, 0.16),
                    border: `1.5px solid ${hexToRgba(resolvedAccent, 0.55)}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: fonts.mono,
                    fontSize: 22,
                    fontWeight: 800,
                    color: resolvedAccent,
                    direction: 'ltr',
                  }}
                >
                  {step.indexLabel ?? String(idx + 1).padStart(2, '0')}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                  <span
                    style={{
                      fontFamily: fonts.heading,
                      fontSize: 32,
                      fontWeight: 800,
                      color: useLightText ? '#F8FAFC' : palette.lightInk,
                      letterSpacing: fonts.letterSpacing,
                      lineHeight: 1.3,
                    }}
                  >
                    <BidiText text={step.title} direction={palette.direction} />
                  </span>
                  {step.detail ? (
                    <span
                      style={{
                        fontFamily: fonts.body,
                        fontSize: 22,
                        fontWeight: 500,
                        color: useLightText ? '#CBD5E1' : '#475569',
                        letterSpacing: fonts.letterSpacing,
                        lineHeight: 1.4,
                      }}
                    >
                      <BidiText text={step.detail} direction={palette.direction} />
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {children}
    </AbsoluteFill>
  );
};
