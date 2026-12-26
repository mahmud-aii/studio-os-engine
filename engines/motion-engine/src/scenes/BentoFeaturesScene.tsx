import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type {
  BentoFeaturesSceneData,
  BentoIconName,
  ResolvedMotionBrand,
} from '../types.js';

function BentoVectorIcon({
  name,
  color,
}: {
  name?: BentoIconName;
  color: string;
}): React.ReactElement {
  switch (name) {
    case 'shield':
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2L4 5.5V11.5C4 16.5 7.4 20.9 12 22C16.6 20.9 20 16.5 20 11.5V5.5L12 2Z"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M9 12L11 14L15.5 9.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'bolt':
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path
            d="M13 2L4.5 13.5H11.5L10.5 22L19.5 10.5H12.5L13 2Z"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'globe':
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth="2" />
          <ellipse cx="12" cy="12" rx="4.2" ry="9.5" stroke={color} strokeWidth="1.8" />
          <path d="M2.5 12H21.5" stroke={color} strokeWidth="1.8" />
        </svg>
      );
    case 'chart':
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path d="M4 20H20" stroke={color} strokeWidth="2" strokeLinecap="round" />
          <rect x="6" y="12" width="3" height="5" rx="1" stroke={color} strokeWidth="1.8" />
          <rect x="11" y="8" width="3" height="9" rx="1" stroke={color} strokeWidth="1.8" />
          <rect x="16" y="4" width="3" height="13" rx="1" stroke={color} strokeWidth="1.8" />
        </svg>
      );
    case 'layers':
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path d="M12 3L3 8L12 13L21 8L12 3Z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
          <path d="M3 13L12 18L21 13" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'clock':
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth="2" />
          <path d="M12 7V12L15.5 14" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'sparkle':
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'check':
    default:
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke={color} strokeWidth="2" />
          <path d="M8 12.2L10.8 15L16.5 9.2" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export const BentoFeaturesScene: React.FC<{
  scene: BentoFeaturesSceneData;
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
  const isThreeCard = scene.layout === '3-card' || scene.cards.length === 3;
  const hasExplicitSpan = scene.cards.some((c) => c.spanFull);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, opacity: headerSpring }}>
        {scene.eyebrow ? (
          <span
            style={{
              fontFamily: headingFont,
              fontSize: 26,
              fontWeight: 700,
              color: theme.accent,
              letterSpacing,
            }}
          >
            <BidiText text={scene.eyebrow} direction={brand.direction} />
          </span>
        ) : null}
        <h2
          style={{
            margin: 0,
            fontFamily: headingFont,
            fontSize: 52,
            fontWeight: 800,
            lineHeight: 1.26,
            color: theme.ink,
            letterSpacing,
          }}
        >
          <BidiText text={scene.headline} direction={brand.direction} />
        </h2>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 20,
        }}
      >
        {scene.cards.map((card, idx) => {
          const cardSpring = spring({
            fps,
            frame: Math.max(0, frame - (4 + idx * 4)),
            config: { damping: 18, stiffness: 160 },
          });
          const spanFull = card.spanFull || (!hasExplicitSpan && isThreeCard && idx === 0);

          return (
            <div
              key={`${idx}-${card.title}`}
              style={{
                gridColumn: spanFull ? '1 / -1' : undefined,
                padding: '30px 28px',
                borderRadius: 28,
                backgroundColor: theme.surface,
                border: `1.5px solid ${idx === 0 ? theme.accent : theme.border}`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 20,
                opacity: cardSpring,
                transform: `translateY(${interpolate(cardSpring, [0, 1], [28, 0])}px) scale(${interpolate(
                  cardSpring,
                  [0, 1],
                  [0.95, 1]
                )})`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 16,
                    backgroundColor: theme.badgeBg,
                    border: `1px solid ${theme.accent}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <BentoVectorIcon name={card.icon} color={theme.accent} />
                </div>

                {card.metric ? (
                  <span
                    style={{
                      padding: '6px 14px',
                      borderRadius: 999,
                      backgroundColor: theme.badgeBg,
                      fontFamily: monoFont,
                      fontSize: 18,
                      fontWeight: 800,
                      color: theme.accent,
                      direction: 'ltr',
                    }}
                  >
                    {card.metric}
                  </span>
                ) : null}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3
                  style={{
                    margin: 0,
                    fontFamily: headingFont,
                    fontSize: 32,
                    fontWeight: 700,
                    lineHeight: 1.3,
                    color: theme.ink,
                    letterSpacing,
                  }}
                >
                  <BidiText text={card.title} direction={brand.direction} />
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: 23,
                    lineHeight: 1.5,
                    color: theme.muted,
                    letterSpacing,
                  }}
                >
                  <BidiText text={card.description} direction={brand.direction} />
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
