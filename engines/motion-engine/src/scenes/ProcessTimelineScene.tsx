import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { ProcessTimelineSceneData, ResolvedMotionBrand } from '../types.js';

export const ProcessTimelineScene: React.FC<{
  scene: ProcessTimelineSceneData;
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
  const railSpring = spring({
    fps,
    frame: Math.max(0, frame - 2),
    config: { damping: 24, stiffness: 130 },
  });
  const railHeightPct = interpolate(Math.min(1, railSpring), [0, 1], [0, 100]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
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
            lineHeight: 1.25,
            color: theme.ink,
            letterSpacing,
          }}
        >
          <BidiText text={scene.headline} direction={brand.direction} />
        </h2>
      </div>

      {/* Vertical Metro Timeline */}
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 22 }}>
        {/* Background track rail */}
        <div
          style={{
            position: 'absolute',
            top: 32,
            bottom: 32,
            insetInlineStart: 28,
            width: 4,
            borderRadius: 99,
            backgroundColor: theme.border,
          }}
        >
          <div
            style={{
              width: '100%',
              height: `${railHeightPct}%`,
              borderRadius: 99,
              backgroundColor: theme.accent,
              boxShadow: `0 0 14px ${theme.accent}`,
            }}
          />
        </div>

        {scene.steps.map((step, idx) => {
          const stepSpring = spring({
            fps,
            frame: Math.max(0, frame - (4 + idx * 5)),
            config: { damping: 19, stiffness: 155 },
          });
          const isLatest = idx === scene.steps.length - 1;

          return (
            <div
              key={`${idx}-${step.title}`}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 24,
                opacity: stepSpring,
                transform: `translateY(${interpolate(stepSpring, [0, 1], [24, 0])}px)`,
              }}
            >
              {/* Illuminated Station Node */}
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 999,
                  backgroundColor: theme.bg,
                  border: `3px solid ${theme.accent}`,
                  boxShadow: isLatest ? `0 0 20px ${theme.accent}` : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    fontFamily: monoFont,
                    fontSize: 22,
                    fontWeight: 800,
                    color: theme.accent,
                    direction: 'ltr',
                  }}
                >
                  0{idx + 1}
                </span>
              </div>

              {/* Station Content Card */}
              <div
                style={{
                  flex: 1,
                  padding: '24px 28px',
                  borderRadius: 24,
                  backgroundColor: theme.surface,
                  border: `1.5px solid ${isLatest ? theme.accent : theme.border}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                  }}
                >
                  <span
                    style={{
                      fontFamily: headingFont,
                      fontSize: 32,
                      fontWeight: 700,
                      color: theme.ink,
                      letterSpacing,
                    }}
                  >
                    <BidiText text={step.title} direction={brand.direction} />
                  </span>
                  {step.badge ? (
                    <span
                      style={{
                        padding: '6px 14px',
                        borderRadius: 999,
                        backgroundColor: theme.badgeBg,
                        border: `1px solid ${theme.border}`,
                        fontFamily: monoFont,
                        fontSize: 18,
                        fontWeight: 700,
                        color: theme.accent,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <BidiText text={step.badge} direction={brand.direction} />
                    </span>
                  ) : null}
                </div>
                {step.description ? (
                  <span
                    style={{
                      fontSize: 24,
                      color: theme.muted,
                      lineHeight: 1.48,
                      letterSpacing,
                    }}
                  >
                    <BidiText text={step.description} direction={brand.direction} />
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
