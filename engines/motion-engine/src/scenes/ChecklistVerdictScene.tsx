import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { ChecklistVerdictSceneData, ResolvedMotionBrand } from '../types.js';

function VerdictBadge({
  verdict,
  accent,
}: {
  verdict: 'check' | 'cross';
  accent: string;
}): React.ReactElement {
  const isCheck = verdict === 'check';
  const strokeColor = isCheck ? '#34D399' : '#F87171';
  const bgColor = isCheck ? 'rgba(52, 211, 153, 0.14)' : 'rgba(248, 113, 113, 0.14)';
  const borderColor = isCheck ? 'rgba(52, 211, 153, 0.45)' : 'rgba(248, 113, 113, 0.4)';

  return (
    <div
      style={{
        width: 48,
        height: 48,
        borderRadius: 15,
        backgroundColor: bgColor,
        border: `1.5px solid ${borderColor}`,
        boxShadow: isCheck ? `0 0 12px ${accent}22` : undefined,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {isCheck ? (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M6.5 12.5L10.2 16.2L17.5 8.5"
            stroke={strokeColor}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M8 8L16 16M16 8L8 16"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}

export const ChecklistVerdictScene: React.FC<{
  scene: ChecklistVerdictSceneData;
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
  const summarySpring = spring({
    fps,
    frame: Math.max(0, frame - (6 + scene.items.length * 4)),
    config: { damping: 20, stiffness: 150 },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {scene.items.map((item, idx) => {
          const itemSpring = spring({
            fps,
            frame: Math.max(0, frame - (3 + idx * 4)),
            config: { damping: 19, stiffness: 165 },
          });
          const isCheck = item.verdict === 'check';

          return (
            <div
              key={`${idx}-${item.text}`}
              style={{
                padding: '22px 26px',
                borderRadius: 22,
                backgroundColor: theme.surface,
                border: `1.5px solid ${isCheck ? theme.border : 'rgba(248, 113, 113, 0.25)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 18,
                opacity: itemSpring,
                transform: `translateY(${interpolate(itemSpring, [0, 1], [22, 0])}px)`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                <VerdictBadge verdict={item.verdict} accent={theme.accent} />
                <span
                  style={{
                    fontFamily: headingFont,
                    fontSize: 30,
                    fontWeight: 700,
                    color: isCheck ? theme.ink : theme.muted,
                    lineHeight: 1.38,
                    letterSpacing,
                  }}
                >
                  <BidiText text={item.text} direction={brand.direction} />
                </span>
              </div>

              {item.note ? (
                <span
                  style={{
                    padding: '6px 14px',
                    borderRadius: 12,
                    backgroundColor: theme.badgeBg,
                    fontFamily: monoFont,
                    fontSize: 18,
                    fontWeight: 700,
                    color: isCheck ? theme.accent : '#F87171',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <BidiText text={item.note} direction={brand.direction} />
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      {scene.verdictSummary ? (
        <div
          style={{
            padding: '20px 28px',
            borderRadius: 20,
            backgroundColor: theme.badgeBg,
            borderInlineStart: `5px solid ${theme.accent}`,
            opacity: summarySpring,
            transform: `translateY(${interpolate(summarySpring, [0, 1], [16, 0])}px)`,
          }}
        >
          <span
            style={{
              fontFamily: headingFont,
              fontSize: 28,
              fontWeight: 700,
              color: theme.ink,
              letterSpacing,
            }}
          >
            <BidiText text={scene.verdictSummary} direction={brand.direction} />
          </span>
        </div>
      ) : null}
    </div>
  );
};
