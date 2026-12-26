import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from '../text-helpers.js';
import type { ResolvedMotionBrand, StatCounterSceneData } from '../types.js';

interface ParsedMetric {
  prefix: string;
  target: number;
  decimals: number;
  useGrouping: boolean;
  suffix: string;
}

function parseMetricString(raw: string, explicitTarget?: number): ParsedMetric | null {
  const match = raw.match(/^([^0-9.-]*)(-?\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) {
    return null;
  }
  const prefix = match[1] ?? '';
  const numStr = match[2] ?? '';
  const suffix = match[3] ?? '';
  const useGrouping = numStr.includes(',');
  const cleanNum = Number(numStr.replace(/,/g, ''));
  if (!Number.isFinite(cleanNum)) {
    return null;
  }
  const dotIdx = numStr.indexOf('.');
  const decimals = dotIdx === -1 ? 0 : numStr.length - dotIdx - 1;
  return {
    prefix,
    target: explicitTarget ?? cleanNum,
    decimals,
    useGrouping,
    suffix,
  };
}

function formatAnimatedMetric(
  raw: string,
  progress: number,
  explicitTarget?: number
): string {
  if (progress >= 0.995) {
    return raw;
  }
  const parsed = parseMetricString(raw, explicitTarget);
  if (!parsed) {
    return raw;
  }
  const current = parsed.target * progress;
  const formatted = parsed.useGrouping
    ? current.toLocaleString('en-US', {
        minimumFractionDigits: parsed.decimals,
        maximumFractionDigits: parsed.decimals,
      })
    : current.toFixed(parsed.decimals);
  return `${parsed.prefix}${formatted}${parsed.suffix}`;
}

export const StatScene: React.FC<{
  scene: StatCounterSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.02em';

  const cardSpring = spring({
    fps,
    frame,
    config: { damping: 19, stiffness: 155 },
  });
  const counterSpring = spring({
    fps,
    frame: Math.max(0, frame - 2),
    config: { damping: 24, stiffness: 130 },
  });
  const textSpring = spring({
    fps,
    frame: Math.max(0, frame - 8),
    config: { damping: 20, stiffness: 145 },
  });

  const counterProgress = Math.min(1, Math.max(0, counterSpring));
  const displayedValue = formatAnimatedMetric(
    scene.value,
    counterProgress,
    scene.numericTarget
  );

  const parsed = parseMetricString(scene.value, scene.numericTarget);
  const inferredPercent =
    scene.progressPercent ??
    (scene.value.includes('%') && parsed
      ? Math.min(100, Math.max(8, parsed.target))
      : 84);
  const rawActivePercent = inferredPercent * counterProgress;
  const ringLabel =
    counterProgress >= 0.995 && !Number.isInteger(inferredPercent)
      ? `${inferredPercent.toFixed(1)}%`
      : `${Math.round(rawActivePercent)}%`;

  const styleMode = scene.progressStyle ?? 'both';
  const showRing = styleMode === 'ring' || styleMode === 'both';
  const showBar = styleMode === 'bar' || styleMode === 'both';

  const ringRadius = 66;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - rawActivePercent / 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 34 }}>
      {scene.eyebrow ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            opacity: cardSpring,
          }}
        >
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: 99,
              backgroundColor: theme.accent,
            }}
          />
          <span
            style={{
              fontFamily: headingFont,
              fontSize: 28,
              fontWeight: 700,
              color: theme.accent,
              letterSpacing,
            }}
          >
            <BidiText text={scene.eyebrow} direction={brand.direction} />
          </span>
        </div>
      ) : null}

      <div
        style={{
          padding: '50px 44px',
          borderRadius: 36,
          backgroundColor: theme.surface,
          border: `1.5px solid ${theme.border}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 30,
          opacity: cardSpring,
          transform: `scale(${interpolate(cardSpring, [0, 1], [0.94, 1])})`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 28,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: 12,
            }}
          >
            <span
              style={{
                fontFamily: monoFont,
                fontSize: 126,
                fontWeight: 800,
                lineHeight: 1,
                color: theme.accent,
                direction: 'ltr',
              }}
            >
              {displayedValue}
            </span>
            {scene.unit ? (
              <span
                style={{
                  fontFamily: headingFont,
                  fontSize: 32,
                  fontWeight: 700,
                  color: theme.ink,
                  letterSpacing,
                }}
              >
                <BidiText text={scene.unit} direction={brand.direction} />
              </span>
            ) : null}
          </div>

          {showRing ? (
            <div
              style={{
                position: 'relative',
                width: 164,
                height: 164,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="164" height="164" viewBox="0 0 156 156">
                <circle
                  cx="78"
                  cy="78"
                  r={ringRadius}
                  fill="none"
                  stroke={theme.border}
                  strokeWidth="12"
                />
                <circle
                  cx="78"
                  cy="78"
                  r={ringRadius}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 78 78)"
                />
              </svg>
              <span
                style={{
                  position: 'absolute',
                  fontFamily: monoFont,
                  fontSize: 26,
                  fontWeight: 800,
                  color: theme.ink,
                  direction: 'ltr',
                }}
              >
                {ringLabel}
              </span>
            </div>
          ) : null}
        </div>

        {showBar ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              style={{
                width: '100%',
                height: 12,
                borderRadius: 999,
                backgroundColor: theme.border,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${rawActivePercent}%`,
                  height: '100%',
                  borderRadius: 999,
                  backgroundColor: theme.accent,
                }}
              />
            </div>
          </div>
        ) : null}

        <div
          style={{
            fontFamily: headingFont,
            fontSize: 44,
            fontWeight: 700,
            lineHeight: 1.38,
            color: theme.ink,
            letterSpacing,
          }}
        >
          <BidiText text={scene.label} direction={brand.direction} />
        </div>
      </div>

      {scene.context ? (
        <p
          style={{
            margin: 0,
            fontSize: 33,
            lineHeight: 1.6,
            color: theme.muted,
            letterSpacing,
            opacity: textSpring,
            transform: `translateY(${interpolate(textSpring, [0, 1], [22, 0])}px)`,
          }}
        >
          <BidiText text={scene.context} direction={brand.direction} />
        </p>
      ) : null}
    </div>
  );
};
