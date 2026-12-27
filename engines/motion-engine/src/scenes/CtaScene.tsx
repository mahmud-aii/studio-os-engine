import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { ARABIC_TYPOGRAPHY_LOCK, BidiText, type MotionTheme } from '../text-helpers.js';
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
  const latinFont = buildFontStack(brand.latinFont || 'Plus Jakarta Sans', 'latin', 'heading');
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
        backgroundColor: theme.surface,
        borderTop: `1.5px solid ${theme.accent}`,
        borderBottom: `1.5px solid ${theme.border}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 28,
        opacity: cardSpring,
        transform: `scale(${interpolate(cardSpring, [0, 1], [0.97, 1])})`,
      }}
    >
      {scene.eyebrow ? (
        <span
          style={{
            ...(script === 'arabic' ? ARABIC_TYPOGRAPHY_LOCK : {}),
            fontFamily: headingFont,
            fontSize: 22,
            fontWeight: 700,
            color: theme.accent,
            letterSpacing,
          }}
        >
          <BidiText text={scene.eyebrow} direction={brand.direction} latinFont={latinFont} />
        </span>
      ) : null}

      {!brand.logoIsFullLockup ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <img
            src={brand.logoDataUri}
            alt={brand.officialName}
            style={{ height: 94, width: 'auto', objectFit: 'contain' }}
          />
          <span
            style={{
              ...(script === 'arabic' ? ARABIC_TYPOGRAPHY_LOCK : {}),
              fontFamily: headingFont,
              fontSize: 34,
              fontWeight: 700,
              color: theme.ink,
              letterSpacing,
            }}
          >
            <BidiText text={brand.officialName} direction={brand.direction} latinFont={latinFont} />
          </span>
          {brand.tagline ? (
            <span
              style={{
                ...(script === 'arabic' ? ARABIC_TYPOGRAPHY_LOCK : {}),
                fontSize: 22,
                color: theme.muted,
                letterSpacing,
              }}
            >
              <BidiText text={brand.tagline} direction={brand.direction} latinFont={latinFont} />
            </span>
          ) : null}
        </div>
      ) : null}

      <div style={{ width: 96, height: 2, backgroundColor: theme.accent }} />

      <h2
        style={{
          ...(script === 'arabic' ? ARABIC_TYPOGRAPHY_LOCK : {}),
          margin: 0,
          fontFamily: headingFont,
          fontSize: 56,
          fontWeight: 700,
          lineHeight: 1.28,
          color: theme.ink,
          letterSpacing,
        }}
      >
        <BidiText text={scene.headline} direction={brand.direction} latinFont={latinFont} />
      </h2>

      {scene.subheadline ? (
        <p
          style={{
            ...(script === 'arabic' ? ARABIC_TYPOGRAPHY_LOCK : {}),
            margin: 0,
            fontSize: 30,
            lineHeight: 1.55,
            color: theme.muted,
            letterSpacing,
          }}
        >
          <BidiText text={scene.subheadline} direction={brand.direction} latinFont={latinFont} />
        </p>
      ) : null}

      <div
        dir="ltr"
        style={{
          width: '100%',
          padding: '22px 24px',
          borderTop: `1px solid ${theme.border}`,
          borderBottom: `1px solid ${theme.border}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          opacity: lockupSpring,
          transform: `translateY(${interpolate(lockupSpring, [0, 1], [18, 0])}px)`,
        }}
      >
        <bdi
          dir="ltr"
          style={{
            fontFamily: latinFont,
            fontSize: 30,
            fontWeight: 700,
            color: theme.accent,
            direction: 'ltr',
            fontVariantNumeric: 'lining-nums tabular-nums',
          }}
        >
          {scene.handleOrUrl}
        </bdi>
        {scene.phoneOrSecondary ? (
          <bdi
            dir="ltr"
            style={{
              fontFamily: latinFont,
              fontSize: 26,
              fontWeight: 700,
              color: theme.ink,
              direction: 'ltr',
              fontVariantNumeric: 'lining-nums tabular-nums',
            }}
          >
            {scene.phoneOrSecondary}
          </bdi>
        ) : null}
      </div>

      {scene.note ? (
        <span
          style={{
            ...(script === 'arabic' ? ARABIC_TYPOGRAPHY_LOCK : {}),
            fontSize: 23,
            color: theme.muted,
            letterSpacing,
          }}
        >
          <BidiText text={scene.note} direction={brand.direction} latinFont={latinFont} />
        </span>
      ) : null}
    </div>
  );
};
