import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { ResolvedMotionBrand, SplitComparisonSceneData } from '../types.js';

function CrossIcon({ color }: { color: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="11" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="1.8" />
      <path d="M8.5 8.5L15.5 15.5M15.5 8.5L8.5 15.5" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon({ color }: { color: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="11" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.8" />
      <path d="M7.5 12.2L10.6 15.2L16.5 9" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const SplitComparisonScene: React.FC<{
  scene: SplitComparisonSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.015em';

  const headerSpring = spring({ fps, frame, config: { damping: 18, stiffness: 155 } });
  const beforeSpring = spring({
    fps,
    frame: Math.max(0, frame - 3),
    config: { damping: 19, stiffness: 150 },
  });
  const afterSpring = spring({
    fps,
    frame: Math.max(0, frame - 9),
    config: { damping: 19, stiffness: 150 },
  });

  const mutedDanger = '#F87171';
  const positiveEmerald = '#34D399';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
      {scene.eyebrow || scene.headline ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, opacity: headerSpring }}>
          {scene.eyebrow ? (
            <span
              style={{
                fontFamily: headingFont,
                fontSize: 25,
                fontWeight: 700,
                color: theme.accent,
                letterSpacing,
              }}
            >
              <BidiText text={scene.eyebrow} direction={brand.direction} />
            </span>
          ) : null}
          {scene.headline ? (
            <h2
              style={{
                margin: 0,
                fontFamily: headingFont,
                fontSize: 48,
                fontWeight: 800,
                lineHeight: 1.28,
                color: theme.ink,
                letterSpacing,
              }}
            >
              <BidiText text={scene.headline} direction={brand.direction} />
            </h2>
          ) : null}
        </div>
      ) : null}

      {/* Before / Problem Zone */}
      <div
        style={{
          padding: '30px 34px',
          borderRadius: 28,
          backgroundColor: theme.surface,
          border: '1.5px solid rgba(248, 113, 113, 0.34)',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          opacity: beforeSpring,
          transform: `translateY(${interpolate(beforeSpring, [0, 1], [28, 0])}px)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <span
            style={{
              padding: '6px 16px',
              borderRadius: 999,
              backgroundColor: 'rgba(248, 113, 113, 0.14)',
              border: '1px solid rgba(248, 113, 113, 0.4)',
              color: mutedDanger,
              fontFamily: headingFont,
              fontSize: 21,
              fontWeight: 700,
              letterSpacing,
            }}
          >
            <BidiText text={scene.before.label} direction={brand.direction} />
          </span>
          {scene.before.metric ? (
            <span
              style={{
                fontFamily: monoFont,
                fontSize: 22,
                fontWeight: 700,
                color: mutedDanger,
                letterSpacing,
              }}
            >
              <BidiText text={scene.before.metric} direction={brand.direction} />
            </span>
          ) : null}
        </div>

        <h3
          style={{
            margin: 0,
            fontFamily: headingFont,
            fontSize: 34,
            fontWeight: 700,
            color: theme.ink,
            letterSpacing,
          }}
        >
          <BidiText text={scene.before.title} direction={brand.direction} />
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {scene.before.points.map((pt, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <CrossIcon color={mutedDanger} />
              <span style={{ fontSize: 25, color: theme.muted, lineHeight: 1.45, letterSpacing }}>
                <BidiText text={pt} direction={brand.direction} />
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Center VS Divider */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          opacity: afterSpring,
        }}
      >
        <div style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
        <div
          style={{
            padding: '8px 22px',
            borderRadius: 999,
            backgroundColor: theme.badgeBg,
            border: `1.5px solid ${theme.accent}`,
            fontFamily: monoFont,
            fontSize: 20,
            fontWeight: 800,
            color: theme.accent,
            direction: 'ltr',
          }}
        >
          VS
        </div>
        <div style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
      </div>

      {/* After / Solution Zone */}
      <div
        style={{
          padding: '32px 34px',
          borderRadius: 28,
          backgroundColor: theme.surface,
          border: `2px solid ${theme.accent}`,
          boxShadow: '0 18px 40px rgba(0, 0, 0, 0.28)',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          opacity: afterSpring,
          transform: `translateY(${interpolate(afterSpring, [0, 1], [32, 0])}px)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <span
            style={{
              padding: '6px 18px',
              borderRadius: 999,
              backgroundColor: theme.badgeBg,
              border: `1px solid ${theme.accent}`,
              color: theme.accent,
              fontFamily: headingFont,
              fontSize: 21,
              fontWeight: 700,
              letterSpacing,
            }}
          >
            <BidiText text={scene.after.label} direction={brand.direction} />
          </span>
          {scene.after.metric ? (
            <span
              style={{
                fontFamily: monoFont,
                fontSize: 22,
                fontWeight: 800,
                color: positiveEmerald,
                letterSpacing,
              }}
            >
              <BidiText text={scene.after.metric} direction={brand.direction} />
            </span>
          ) : null}
        </div>

        <h3
          style={{
            margin: 0,
            fontFamily: headingFont,
            fontSize: 36,
            fontWeight: 800,
            color: theme.ink,
            letterSpacing,
          }}
        >
          <BidiText text={scene.after.title} direction={brand.direction} />
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {scene.after.points.map((pt, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <CheckIcon color={positiveEmerald} />
              <span style={{ fontSize: 26, color: theme.ink, fontWeight: 500, lineHeight: 1.45, letterSpacing }}>
                <BidiText text={pt} direction={brand.direction} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
