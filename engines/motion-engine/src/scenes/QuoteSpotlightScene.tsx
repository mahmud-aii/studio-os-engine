import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { Direction, QuoteSpotlightSceneData, ResolvedMotionBrand } from '../types.js';

function renderHighlightedQuote(
  quote: string,
  highlightPhrase: string | undefined,
  accentColor: string,
  direction: Direction
): React.ReactNode {
  if (!highlightPhrase || !highlightPhrase.trim()) {
    return <BidiText text={quote} direction={direction} />;
  }
  const idx = quote.indexOf(highlightPhrase);
  if (idx === -1) {
    return <BidiText text={quote} direction={direction} />;
  }
  const before = quote.slice(0, idx);
  const match = quote.slice(idx, idx + highlightPhrase.length);
  const after = quote.slice(idx + highlightPhrase.length);

  return (
    <>
      {before ? <BidiText text={before} direction={direction} /> : null}
      <span style={{ color: accentColor }}>
        <BidiText text={match} direction={direction} />
      </span>
      {after ? <BidiText text={after} direction={direction} /> : null}
    </>
  );
}

export const QuoteSpotlightScene: React.FC<{
  scene: QuoteSpotlightSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.015em';

  const cardSpring = spring({ fps, frame, config: { damping: 18, stiffness: 150 } });
  const authorSpring = spring({
    fps,
    frame: Math.max(0, frame - 8),
    config: { damping: 20, stiffness: 145 },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {scene.eyebrow ? (
        <span
          style={{
            fontFamily: headingFont,
            fontSize: 26,
            fontWeight: 700,
            color: theme.accent,
            letterSpacing,
            opacity: cardSpring,
          }}
        >
          <BidiText text={scene.eyebrow} direction={brand.direction} />
        </span>
      ) : null}

      <div
        style={{
          position: 'relative',
          padding: '54px 46px',
          borderRadius: 36,
          backgroundColor: theme.surface,
          border: `1.5px solid ${theme.border}`,
          boxShadow: '0 22px 48px rgba(0, 0, 0, 0.28)',
          display: 'flex',
          flexDirection: 'column',
          gap: 36,
          opacity: cardSpring,
          transform: `scale(${interpolate(cardSpring, [0, 1], [0.95, 1])})`,
        }}
      >
        {/* Architectural corner framing SVG */}
        <svg
          width="54"
          height="54"
          viewBox="0 0 54 54"
          fill="none"
          style={{ opacity: 0.9 }}
        >
          <path
            d="M10 30C10 18 17 11 26 9V16C20.5 18 18 22 18 27H24V42H10V30ZM30 30C30 18 37 11 46 9V16C40.5 18 38 22 38 27H44V42H30V30Z"
            fill={theme.accent}
          />
        </svg>

        <blockquote
          style={{
            margin: 0,
            borderInlineStart: `5px solid ${theme.accent}`,
            paddingInlineStart: 28,
            fontFamily: headingFont,
            fontSize: 48,
            fontWeight: 700,
            lineHeight: 1.48,
            color: theme.ink,
            letterSpacing,
          }}
        >
          {renderHighlightedQuote(
            scene.quote,
            scene.highlightPhrase,
            theme.accent,
            brand.direction
          )}
        </blockquote>

        <div
          style={{
            paddingTop: 26,
            borderTop: `1px solid ${theme.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 20,
            opacity: authorSpring,
            transform: `translateY(${interpolate(authorSpring, [0, 1], [16, 0])}px)`,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span
              style={{
                fontFamily: headingFont,
                fontSize: 32,
                fontWeight: 800,
                color: theme.ink,
                letterSpacing,
              }}
            >
              <BidiText text={scene.author} direction={brand.direction} />
            </span>
            {scene.role ? (
              <span style={{ fontSize: 23, color: theme.muted, letterSpacing }}>
                <BidiText text={scene.role} direction={brand.direction} />
              </span>
            ) : null}
          </div>

          {scene.metricTag ? (
            <span
              style={{
                padding: '10px 20px',
                borderRadius: 999,
                backgroundColor: theme.badgeBg,
                border: `1px solid ${theme.accent}`,
                fontFamily: monoFont,
                fontSize: 20,
                fontWeight: 700,
                color: theme.accent,
                whiteSpace: 'nowrap',
              }}
            >
              <BidiText text={scene.metricTag} direction={brand.direction} />
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
