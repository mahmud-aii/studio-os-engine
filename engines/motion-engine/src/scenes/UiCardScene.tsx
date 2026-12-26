import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { ResolvedMotionBrand, UiFloatingCardSceneData } from '../types.js';

function statusColor(
  status: 'active' | 'success' | 'pending' | 'info' | undefined,
  accent: string
): string {
  switch (status) {
    case 'success':
      return '#34D399';
    case 'pending':
      return '#FBBF24';
    case 'info':
      return '#38BDF8';
    case 'active':
    default:
      return accent;
  }
}

export const UiCardScene: React.FC<{
  scene: UiFloatingCardSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.015em';

  const headerSpring = spring({
    fps,
    frame,
    config: { damping: 18, stiffness: 150 },
  });

  const stackFloatY = Math.sin(frame * 0.04) * 3;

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
            opacity: headerSpring,
          }}
        >
          <BidiText text={scene.eyebrow} direction={brand.direction} />
        </span>
      ) : null}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          opacity: headerSpring,
        }}
      >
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
          <BidiText text={scene.cardTitle} direction={brand.direction} />
        </h2>
        {scene.badge ? (
          <span
            style={{
              padding: '10px 22px',
              borderRadius: 999,
              backgroundColor: theme.badgeBg,
              border: `1px solid ${theme.accent}`,
              color: theme.accent,
              fontSize: 22,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              letterSpacing,
            }}
          >
            <BidiText text={scene.badge} direction={brand.direction} />
          </span>
        ) : null}
      </div>

      {/* 3D Perspective Floating Card Stack */}
      <div
        style={{
          position: 'relative',
          perspective: '1200px',
          paddingTop: 14,
        }}
      >
        {/* Layered depth backplate */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 26,
            right: 26,
            height: 48,
            borderRadius: 24,
            backgroundColor: theme.surface,
            border: `1px solid ${theme.border}`,
            opacity: 0.55 * headerSpring,
          }}
        />

        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            transform: `translateY(${stackFloatY}px)`,
          }}
        >
          {scene.items.map((item, idx) => {
            const itemSpring = spring({
              fps,
              frame: Math.max(0, frame - (4 + idx * 5)),
              config: { damping: 18, stiffness: 155 },
            });
            const rotateX = interpolate(itemSpring, [0, 1], [14, 0]);
            const translateY = interpolate(itemSpring, [0, 1], [40, 0]);
            const scale = interpolate(itemSpring, [0, 1], [0.95, 1]);
            const dotColor = statusColor(item.status, theme.accent);

            return (
              <div
                key={`${idx}-${item.title}`}
                style={{
                  padding: '26px 30px',
                  borderRadius: 26,
                  backgroundColor: theme.surface,
                  border: `1.5px solid ${idx === 0 ? theme.accent : theme.border}`,
                  boxShadow:
                    idx === 0
                      ? '0 18px 42px rgba(0, 0, 0, 0.34)'
                      : '0 10px 26px rgba(0, 0, 0, 0.22)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 20,
                  opacity: itemSpring,
                  transform: `translateY(${translateY}px) rotateX(${rotateX}deg) scale(${scale})`,
                  transformOrigin: 'center top',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 16,
                      backgroundColor: theme.badgeBg,
                      border: `1px solid ${theme.border}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      position: 'relative',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: monoFont,
                        fontSize: 20,
                        fontWeight: 800,
                        color: theme.accent,
                        direction: 'ltr',
                      }}
                    >
                      0{idx + 1}
                    </span>
                    <span
                      style={{
                        position: 'absolute',
                        top: -4,
                        insetInlineEnd: -4,
                        width: 12,
                        height: 12,
                        borderRadius: 99,
                        backgroundColor: dotColor,
                        border: `2px solid ${theme.surface}`,
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span
                      style={{
                        fontFamily: headingFont,
                        fontSize: 32,
                        fontWeight: 700,
                        color: theme.ink,
                        letterSpacing,
                      }}
                    >
                      <BidiText text={item.title} direction={brand.direction} />
                    </span>
                    {item.detail ? (
                      <span
                        style={{
                          fontSize: 24,
                          color: theme.muted,
                          lineHeight: 1.45,
                          letterSpacing,
                        }}
                      >
                        <BidiText text={item.detail} direction={brand.direction} />
                      </span>
                    ) : null}
                  </div>
                </div>
                {item.tag ? (
                  <span
                    style={{
                      padding: '8px 16px',
                      borderRadius: 12,
                      backgroundColor: theme.badgeBg,
                      border: `1px solid ${theme.border}`,
                      fontFamily: monoFont,
                      fontSize: 20,
                      fontWeight: 700,
                      color: dotColor,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <BidiText text={item.tag} direction={brand.direction} />
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
