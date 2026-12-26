import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import type {
  Direction,
  ResolvedMotionBrand,
  SceneTransition,
  ThemeVariant,
} from './types.js';

const LTR_ATOM = [
  '[\\p{Script=Latin}\\p{M}0-9._%+\\-]+@(?:[\\p{Script=Latin}\\p{M}0-9\\-]+\\.)+[\\p{Script=Latin}\\p{M}]{2,}',
  '@[\\p{Script=Latin}\\p{M}0-9_\\-]+(?:\\.[\\p{Script=Latin}\\p{M}0-9_\\-]+)*',
  'https?:\\/\\/[^\\s<>().,;:!?،؛؟]+(?:[.,;:!?][^\\s<>().,;:!?،؛؟]+)*',
  '(?:[\\p{Script=Latin}\\p{M}0-9\\-]+\\.)+[\\p{Script=Latin}\\p{M}]{2,}(?:\\/[^\\s<>().,;:!?،؛؟]+(?:[.,;:!?][^\\s<>().,;:!?،؛؟]+)*)?',
  '(?:(?:<=|>=)\\s*|[<>~≈])?[$€£₺+]?[+\\-]?\\d+(?:[.,:/+\\-×x]\\d+)*(?:%\\+*|\\++|\\p{Script=Latin}[\\p{Script=Latin}\\p{M}0-9]*)?',
  "\\p{Script=Latin}[\\p{Script=Latin}\\p{M}0-9]*(?:['’._:/+\\-×x][\\p{Script=Latin}\\p{M}0-9]+)*\\+*",
].join('|');

const LTR_TOKEN_REGEX = new RegExp(
  `((?:${LTR_ATOM})(?:\\s+(?:[&/\\-×+]\\s+)?(?:${LTR_ATOM}))*)`,
  'gu'
);

export function BidiText({
  text,
  direction,
}: {
  text: string;
  direction: Direction;
}): React.ReactElement {
  const sanitized = text.replace(/[\u2066-\u2069]/g, '');
  if (direction === 'ltr') {
    return <>{sanitized}</>;
  }

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  LTR_TOKEN_REGEX.lastIndex = 0;

  while ((match = LTR_TOKEN_REGEX.exec(sanitized)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(sanitized.slice(lastIndex, match.index));
    }
    nodes.push(
      <bdi key={`${match.index}-${match[0]}`} dir="ltr" style={{ unicodeBidi: 'isolate' }}>
        {match[0]}
      </bdi>
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < sanitized.length) {
    nodes.push(sanitized.slice(lastIndex));
  }

  return <>{nodes}</>;
}

export interface MotionTheme {
  bg: string;
  surface: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  badgeBg: string;
}

export function resolveMotionTheme(
  brand: ResolvedMotionBrand,
  variant: ThemeVariant = 'dark'
): MotionTheme {
  if (variant === 'light') {
    return {
      bg: '#F4F5F7',
      surface: '#FFFFFF',
      border: 'rgba(15, 23, 42, 0.12)',
      ink: '#0F172A',
      muted: '#475569',
      accent: brand.palette.accent,
      badgeBg: 'rgba(15, 23, 42, 0.06)',
    };
  }
  if (variant === 'brand') {
    return {
      bg: brand.palette.primary,
      surface: brand.palette.secondary,
      border: 'rgba(255, 255, 255, 0.14)',
      ink: brand.palette.ink,
      muted: brand.palette.muted,
      accent: brand.palette.accent,
      badgeBg: 'rgba(255, 255, 255, 0.1)',
    };
  }
  return {
    bg: brand.palette.background,
    surface: brand.palette.surface,
    border: 'rgba(255, 255, 255, 0.11)',
    ink: brand.palette.ink,
    muted: brand.palette.muted,
    accent: brand.palette.accent,
    badgeBg: 'rgba(255, 255, 255, 0.08)',
  };
}

function resolveTransitionStyle(
  transition: SceneTransition | undefined,
  frame: number,
  fps: number,
  direction: Direction
): React.CSSProperties {
  const type = transition?.type ?? 'fade';
  const duration = transition?.durationInFrames ?? 16;

  if (type === 'none' || duration <= 0 || frame >= duration + 8) {
    return {};
  }

  const rawProgress = spring({
    fps,
    frame,
    durationInFrames: Math.max(6, duration),
    config: { damping: 22, stiffness: 170 },
  });
  const progress = Math.min(1, Math.max(0, rawProgress));
  if (progress >= 0.995) {
    return {};
  }

  switch (type) {
    case 'fade':
      return { opacity: progress };
    case 'slide-up':
      return {
        opacity: progress,
        transform: `translateY(${interpolate(progress, [0, 1], [36, 0])}px)`,
      };
    case 'slide-inline': {
      const startOffset = direction === 'rtl' ? -48 : 48;
      return {
        opacity: progress,
        transform: `translateX(${interpolate(progress, [0, 1], [startOffset, 0])}px)`,
      };
    }
    case 'zoom':
      return {
        opacity: progress,
        transform: `scale(${interpolate(progress, [0, 1], [0.95, 1])})`,
      };
    case 'wipe': {
      const hiddenPct = interpolate(progress, [0, 1], [100, 0]);
      return {
        opacity: Math.min(1, progress * 1.4),
        clipPath:
          direction === 'rtl'
            ? `inset(0 0 0 ${hiddenPct}%)`
            : `inset(0 ${hiddenPct}% 0 0)`,
      };
    }
  }
}

export function SceneChrome({
  brand,
  theme,
  sceneIndex,
  totalScenes,
  transition,
  hasCaptions = false,
  children,
}: {
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
  sceneIndex: number;
  totalScenes: number;
  transition?: SceneTransition;
  hasCaptions?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const bodyFont = buildFontStack(brand.fonts.body, script, 'body');
  const monoFont = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.015em';

  const headerEnter = spring({
    fps,
    frame,
    config: { damping: 20, stiffness: 160 },
  });
  const headerOpacity = interpolate(headerEnter, [0, 1], [0, 1]);
  const transitionStyle = resolveTransitionStyle(transition, frame, fps, brand.direction);

  const compactPills = totalScenes > 6;

  return (
    <AbsoluteFill
      dir={brand.direction}
      style={{
        backgroundColor: theme.bg,
        color: theme.ink,
        fontFamily: bodyFont,
        letterSpacing,
        padding: '128px 84px 150px 84px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
      }}
    >
      {/* Subtle architectural frame lines */}
      <div
        style={{
          position: 'absolute',
          inset: 44,
          border: `1px solid ${theme.border}`,
          borderRadius: 36,
          pointerEvents: 'none',
          opacity: 0.45,
        }}
      />

      {/* Top brand lockup + scene progress pills */}
      <header
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 20,
          opacity: headerOpacity,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
          <img
            src={brand.logoDataUri}
            alt={brand.officialName}
            style={{ height: 54, width: 'auto', display: 'block', objectFit: 'contain' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span
              style={{
                fontFamily: headingFont,
                fontSize: 28,
                fontWeight: 700,
                letterSpacing,
                lineHeight: 1.2,
              }}
            >
              <BidiText text={brand.officialName} direction={brand.direction} />
            </span>
            {brand.tagline ? (
              <span style={{ fontSize: 17, color: theme.muted, letterSpacing }}>
                <BidiText text={brand.tagline} direction={brand.direction} />
              </span>
            ) : null}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: compactPills ? 6 : 8,
            alignItems: 'center',
            direction: 'ltr',
            flexShrink: 0,
          }}
        >
          {Array.from({ length: totalScenes }).map((_, idx) => (
            <span
              key={idx}
              style={{
                width: idx === sceneIndex ? (compactPills ? 26 : 32) : compactPills ? 9 : 12,
                height: 6,
                borderRadius: 99,
                backgroundColor: idx === sceneIndex ? theme.accent : theme.border,
              }}
            />
          ))}
        </div>
      </header>

      {/* Main animated scene stage */}
      <main
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          paddingTop: 20,
          paddingBottom: hasCaptions ? 140 : 24,
          ...transitionStyle,
        }}
      >
        {children}
      </main>

      {/* Bottom safe footer */}
      <footer
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 18,
          borderTop: `1px solid ${theme.border}`,
        }}
      >
        <span style={{ fontSize: 21, color: theme.muted, fontWeight: 500, letterSpacing }}>
          <BidiText text={brand.officialName} direction={brand.direction} />
        </span>
        <span
          style={{
            fontFamily: monoFont,
            fontSize: 18,
            color: theme.accent,
            fontWeight: 700,
            direction: 'ltr',
          }}
        >
          {String(sceneIndex + 1).padStart(2, '0')} / {String(totalScenes).padStart(2, '0')}
        </span>
      </footer>
    </AbsoluteFill>
  );
}
