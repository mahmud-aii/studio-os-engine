import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { HookKineticSceneData, ResolvedMotionBrand } from '../types.js';

function getHighlightedWordIndices(words: string[], highlightText?: string): Set<number> {
  const highlighted = new Set<number>();
  if (!highlightText || !highlightText.trim()) {
    return highlighted;
  }

  const normalizedHighlight = highlightText.trim();
  const fullJoined = words.join(' ');
  const matchIdx = fullJoined.indexOf(normalizedHighlight);

  if (matchIdx !== -1) {
    let cursor = 0;
    words.forEach((word, idx) => {
      const start = cursor;
      const end = cursor + word.length;
      if (end > matchIdx && start < matchIdx + normalizedHighlight.length) {
        highlighted.add(idx);
      }
      cursor = end + 1;
    });
    return highlighted;
  }

  const highlightTokens = new Set(normalizedHighlight.split(/\s+/));
  words.forEach((word, idx) => {
    const clean = word.replace(/[،.؟!:;«»"']/g, '');
    if (highlightTokens.has(word) || (clean && highlightTokens.has(clean))) {
      highlighted.add(idx);
    }
  });
  return highlighted;
}

export const HookScene: React.FC<{
  scene: HookKineticSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.02em';

  const progress = spring({
    fps,
    frame,
    config: { damping: 18, stiffness: 150 },
  });
  const subProgress = spring({
    fps,
    frame: Math.max(0, frame - 10),
    config: { damping: 20, stiffness: 140 },
  });

  const lineWidth = interpolate(progress, [0, 1], [0, 112]);
  const words = scene.headline.trim().split(/\s+/).filter(Boolean);
  const highlightedWords = getHighlightedWordIndices(words, scene.highlightText);

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 38 }}>
      {/* Subtle architectural background grid */}
      <svg
        viewBox="0 0 920 760"
        width="100%"
        height="100%"
        style={{
          position: 'absolute',
          inset: '-60px -24px',
          pointerEvents: 'none',
          opacity: 0.22 * progress,
        }}
      >
        <defs>
          <pattern id="hook-arch-grid" width="92" height="92" patternUnits="userSpaceOnUse">
            <path
              d="M 92 0 L 0 0 0 92"
              fill="none"
              stroke={theme.ink}
              strokeWidth="1"
              strokeOpacity="0.22"
            />
          </pattern>
        </defs>
        <rect width="920" height="760" fill="url(#hook-arch-grid)" />
        <path
          d="M 16 56 L 16 16 L 56 16 M 864 16 L 904 16 L 904 56 M 16 704 L 16 744 L 56 744 M 864 744 L 904 744 L 904 704"
          fill="none"
          stroke={theme.accent}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      {scene.eyebrow || scene.accentTag ? (
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            opacity: progress,
            transform: `translateY(${interpolate(progress, [0, 1], [20, 0])}px)`,
          }}
        >
          <span
            style={{
              width: lineWidth,
              height: 4,
              borderRadius: 99,
              backgroundColor: theme.accent,
              display: 'inline-block',
            }}
          />
          <span
            style={{
              padding: '8px 20px',
              borderRadius: 999,
              backgroundColor: theme.badgeBg,
              border: `1px solid ${theme.accent}`,
              fontFamily: scene.accentTag && !scene.eyebrow ? monoFont : headingFont,
              fontSize: 24,
              fontWeight: 700,
              color: theme.accent,
              letterSpacing,
            }}
          >
            <BidiText text={scene.eyebrow ?? scene.accentTag ?? ''} direction={brand.direction} />
          </span>
        </div>
      ) : null}

      <h1
        style={{
          position: 'relative',
          zIndex: 1,
          margin: 0,
          fontFamily: headingFont,
          fontSize: 80,
          fontWeight: 800,
          lineHeight: 1.28,
          color: theme.ink,
          letterSpacing,
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px 20px',
        }}
      >
        {words.map((word, idx) => {
          const wordSpring = spring({
            fps,
            frame: Math.max(0, frame - idx * 2),
            config: { damping: 18, stiffness: 175 },
          });
          const isHighlighted = highlightedWords.has(idx);
          return (
            <span
              key={`${idx}-${word}`}
              style={{
                display: 'inline-block',
                opacity: wordSpring,
                transform: `translateY(${interpolate(wordSpring, [0, 1], [34, 0])}px)`,
                color: isHighlighted ? theme.accent : theme.ink,
                borderBottom: isHighlighted ? `4px solid ${theme.accent}` : undefined,
                paddingBottom: isHighlighted ? 4 : undefined,
              }}
            >
              <BidiText text={word} direction={brand.direction} />
            </span>
          );
        })}
      </h1>

      {scene.subheadline ? (
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            borderInlineStart: `4px solid ${theme.accent}`,
            paddingInlineStart: 26,
            opacity: subProgress,
            transform: `translateY(${interpolate(subProgress, [0, 1], [24, 0])}px)`,
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: 36,
              fontWeight: 500,
              lineHeight: 1.6,
              color: theme.muted,
              letterSpacing,
            }}
          >
            <BidiText text={scene.subheadline} direction={brand.direction} />
          </p>
        </div>
      ) : null}
    </div>
  );
};
