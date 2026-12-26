import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { CtaLockupSceneData, ResolvedMotionBrand } from '../types.js';

export const CtaScene: React.FC<{
  scene: CtaLockupSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.015em';

  const cardSpring = spring({
    fps,
    frame,
    config: { damping: 19, stiffness: 145 },
  });
  const lockupSpring = spring({
    fps,
    frame: Math.max(0, frame - 6),
    config: { damping: 20, stiffness: 150 },
  });

  return (
    <div
      style={{
        position: 'relative',
        padding: '56px 46px',
        borderRadius: 36,
        backgroundColor: theme.surface,
        border: `1.5px solid ${theme.accent}`,
        boxShadow: '0 24px 52px rgba(0, 0, 0, 0.34)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 28,
        opacity: cardSpring,
        transform: `scale(${interpolate(cardSpring, [0, 1], [0.95, 1])})`,
      }}
    >
      {scene.eyebrow ? (
        <span
          style={{
            padding: '8px 20px',
            borderRadius: 999,
            backgroundColor: theme.badgeBg,
            border: `1px solid ${theme.border}`,
            fontFamily: headingFont,
            fontSize: 22,
            fontWeight: 700,
            color: theme.accent,
            letterSpacing,
          }}
        >
          <BidiText text={scene.eyebrow} direction={brand.direction} />
        </span>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <img
          src={brand.logoDataUri}
          alt={brand.officialName}
          style={{ height: 94, width: 'auto', objectFit: 'contain' }}
        />
        <span
          style={{
            fontFamily: headingFont,
            fontSize: 34,
            fontWeight: 800,
            color: theme.ink,
            letterSpacing,
          }}
        >
          <BidiText text={brand.officialName} direction={brand.direction} />
        </span>
        {brand.tagline ? (
          <span style={{ fontSize: 22, color: theme.muted, letterSpacing }}>
            <BidiText text={brand.tagline} direction={brand.direction} />
          </span>
        ) : null}
      </div>

      <div style={{ width: 96, height: 3, borderRadius: 99, backgroundColor: theme.accent }} />

      <h2
        style={{
          margin: 0,
          fontFamily: headingFont,
          fontSize: 60,
          fontWeight: 800,
          lineHeight: 1.28,
          color: theme.ink,
          letterSpacing,
        }}
      >
        <BidiText text={scene.headline} direction={brand.direction} />
      </h2>

      {scene.subheadline ? (
        <p
          style={{
            margin: 0,
            fontSize: 30,
            lineHeight: 1.55,
            color: theme.muted,
            letterSpacing,
          }}
        >
          <BidiText text={scene.subheadline} direction={brand.direction} />
        </p>
      ) : null}

      <div
        style={{
          width: '100%',
          padding: '22px 32px',
          borderRadius: 20,
          backgroundColor: theme.bg,
          border: `1px solid ${theme.border}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          opacity: lockupSpring,
          transform: `translateY(${interpolate(lockupSpring, [0, 1], [18, 0])}px)`,
        }}
      >
        <span
          style={{
            fontFamily: monoFont,
            fontSize: 32,
            fontWeight: 700,
            color: theme.accent,
            direction: 'ltr',
          }}
        >
          {scene.handleOrUrl}
        </span>
        {scene.phoneOrSecondary ? (
          <span
            style={{
              fontFamily: monoFont,
              fontSize: 24,
              fontWeight: 600,
              color: theme.ink,
              direction: 'ltr',
            }}
          >
            {scene.phoneOrSecondary}
          </span>
        ) : null}
      </div>

      {scene.note ? (
        <span style={{ fontSize: 23, color: theme.muted, letterSpacing }}>
          <BidiText text={scene.note} direction={brand.direction} />
        </span>
      ) : null}
    </div>
  );
};
