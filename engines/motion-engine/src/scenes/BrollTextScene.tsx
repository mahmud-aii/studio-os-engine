import React from 'react';
import {
  Img,
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { BrollEditorialSceneData, ResolvedMotionBrand } from '../types.js';

function isVideoAsset(src: string): boolean {
  const lower = src.toLowerCase();
  return lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm');
}

function normalizeMediaPath(src: string): string {
  return src.replace(/^\.?\/?\.cache\/media\//, '');
}

export const BrollTextScene: React.FC<{
  scene: BrollEditorialSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.02em';

  const mediaSpring = spring({
    fps,
    frame,
    config: { damping: 20, stiffness: 140 },
  });
  const lowerThirdSpring = spring({
    fps,
    frame: Math.max(0, frame - 6),
    config: { damping: 19, stiffness: 150 },
  });

  const mediaScale = interpolate(frame, [0, 180], [1, 1.06], { extrapolateRight: 'clamp' });
  const normalizedMedia = scene.media ? normalizeMediaPath(scene.media) : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 880,
          borderRadius: 34,
          overflow: 'hidden',
          border: `1.5px solid ${theme.border}`,
          backgroundColor: theme.surface,
          opacity: mediaSpring,
          transform: `translateY(${interpolate(mediaSpring, [0, 1], [30, 0])}px)`,
        }}
      >
        {normalizedMedia ? (
          isVideoAsset(normalizedMedia) ? (
            <OffthreadVideo
              src={staticFile(normalizedMedia)}
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Img
              src={staticFile(normalizedMedia)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: `scale(${mediaScale})`,
              }}
            />
          )
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              background: `radial-gradient(circle at 28% 24%, ${brand.palette.secondary} 0%, ${brand.palette.primary} 55%, ${theme.bg} 100%)`,
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg viewBox="0 0 920 820" width="100%" height="100%" style={{ opacity: 0.48 }}>
              <defs>
                <pattern
                  id="broll-fallback-grid"
                  width="64"
                  height="64"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 64 0 L 0 0 0 64"
                    fill="none"
                    stroke={theme.ink}
                    strokeWidth="0.8"
                    strokeOpacity="0.18"
                  />
                </pattern>
              </defs>
              <rect width="920" height="820" fill="url(#broll-fallback-grid)" />
              <circle cx="460" cy="310" r="190" fill="none" stroke={theme.accent} strokeWidth="2" />
              <circle
                cx="460"
                cy="310"
                r="265"
                fill="none"
                stroke={theme.ink}
                strokeWidth="1.2"
                strokeDasharray="10 12"
                strokeOpacity="0.45"
              />
              <line
                x1="120"
                y1="310"
                x2="800"
                y2="310"
                stroke={theme.ink}
                strokeWidth="1"
                strokeOpacity="0.3"
              />
              <line
                x1="460"
                y1="70"
                x2="460"
                y2="540"
                stroke={theme.ink}
                strokeWidth="1"
                strokeOpacity="0.3"
              />
              {/* Animated procedural telemetry bars */}
              {Array.from({ length: 14 }).map((_, i) => {
                const wave = Math.sin(frame * 0.08 + i * 0.65) * 24 + 44;
                return (
                  <rect
                    key={i}
                    x={250 + i * 32}
                    y={310 - wave / 2}
                    width="14"
                    height={wave}
                    rx="7"
                    fill={i % 3 === 0 ? theme.accent : theme.ink}
                    fillOpacity={i % 3 === 0 ? 0.75 : 0.28}
                  />
                );
              })}
            </svg>
          </div>
        )}

        {/* Top badges: kicker & optional credit/location */}
        {scene.kicker ? (
          <div
            style={{
              position: 'absolute',
              top: 28,
              insetInlineStart: 28,
              padding: '10px 22px',
              borderRadius: 999,
              backgroundColor: 'rgba(11, 15, 25, 0.86)',
              border: `1px solid ${theme.accent}`,
              color: theme.accent,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing,
            }}
          >
            <BidiText text={scene.kicker} direction={brand.direction} />
          </div>
        ) : null}

        {scene.creditOrLocation ? (
          <div
            style={{
              position: 'absolute',
              top: 28,
              insetInlineEnd: 28,
              padding: '10px 18px',
              borderRadius: 999,
              backgroundColor: 'rgba(11, 15, 25, 0.78)',
              border: '1px solid rgba(255,255,255,0.18)',
              color: '#E2E8F0',
              fontFamily: monoFont,
              fontSize: 18,
              fontWeight: 600,
              letterSpacing,
            }}
          >
            <BidiText text={scene.creditOrLocation} direction={brand.direction} />
          </div>
        ) : null}

        {/* Editorial Lower-Third Card */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            padding: '72px 28px 28px 28px',
            background:
              'linear-gradient(180deg, rgba(11,15,25,0) 0%, rgba(11,15,25,0.85) 38%, rgba(11,15,25,0.96) 100%)',
          }}
        >
          <div
            style={{
              padding: '28px 32px',
              borderRadius: 24,
              backgroundColor: 'rgba(18, 24, 38, 0.9)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderInlineStart: `6px solid ${theme.accent}`,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              opacity: lowerThirdSpring,
              transform: `translateY(${interpolate(lowerThirdSpring, [0, 1], [26, 0])}px)`,
            }}
          >
            <h2
              style={{
                margin: 0,
                fontFamily: headingFont,
                fontSize: 50,
                fontWeight: 800,
                lineHeight: 1.3,
                color: '#F8FAFC',
                letterSpacing,
              }}
            >
              <BidiText text={scene.headline} direction={brand.direction} />
            </h2>
            {scene.caption ? (
              <p
                style={{
                  margin: 0,
                  fontSize: 28,
                  lineHeight: 1.5,
                  color: '#CBD5E1',
                  letterSpacing,
                }}
              >
                <BidiText text={scene.caption} direction={brand.direction} />
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
