import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import {
  ARABIC_FONT_FEATURE_SETTINGS,
  ARABIC_LETTER_SPACING,
  buildFontStack,
  sanitizeArabicOpenTypeShaping,
  scriptForLocale,
} from '@studio-os/shared-fonts';
import type {
  Direction,
  ResolvedMotionBrand,
  SceneTransition,
  ThemeVariant,
} from './types.js';

export const ARABIC_TYPOGRAPHY_LOCK: React.CSSProperties = {
  letterSpacing: ARABIC_LETTER_SPACING,
  fontSynthesis: 'none',
  fontVariantLigatures: 'no-common-ligatures no-discretionary-ligatures',
  fontFeatureSettings: ARABIC_FONT_FEATURE_SETTINGS,
  fontKerning: 'normal',
  textRendering: 'optimizeLegibility',
  WebkitTextStroke: '0px',
};

const LTR_ATOM = [
  '[\\p{Script=Latin}\\p{M}0-9._%+\\-]+@(?:[\\p{Script=Latin}\\p{M}0-9\\-]+\\.)+[\\p{Script=Latin}\\p{M}]{2,}',
  '@[\\p{Script=Latin}\\p{M}0-9_\\-]+(?:\\.[\\p{Script=Latin}\\p{M}0-9_\\-]+)*',
  'https?:\\/\\/[^\\s<>().,;:!?،؛؟]+(?:[.,;:!?][^\\s<>().,;:!?،؛؟]+)*',
  '(?:[\\p{Script=Latin}\\p{M}0-9\\-]+\\.)+[\\p{Script=Latin}\\p{M}]{2,}(?:\\/[^\\s<>().,;:!?،؛؟]+(?:[.,;:!?][^\\s<>().,;:!?،؛؟]+)*)?',
  '(?:(?:<=|>=)\\s*|[<>~≈])?[$€£₺+]?[+\\-]?\\d+(?:[.,:/+\\-\u2013×x][\\p{Script=Latin}\\p{M}0-9]+)*(?:%\\+*|\\++|\\p{Script=Latin}[\\p{Script=Latin}\\p{M}0-9]*)?',
  "\\p{Script=Latin}[\\p{Script=Latin}\\p{M}0-9]*(?:['’._:/+\\-\u2013×x][\\p{Script=Latin}\\p{M}0-9]+)*\\.?\\+*",
].join('|');

const LTR_TOKEN_REGEX = new RegExp(
  `((?:${LTR_ATOM})(?:\\s+(?:[&/\\-\u2013×+]\\s+)?(?:${LTR_ATOM}))*)`,
  'gu'
);

export function BidiText({
  text,
  direction,
  latinFont = "'Plus Jakarta Sans', sans-serif",
  latinWeight,
  latinColor,
}: {
  text: string;
  direction: Direction;
  latinFont?: string;
  latinWeight?: number;
  latinColor?: string;
}): React.ReactElement {
  const sanitized = sanitizeArabicOpenTypeShaping(
    String(text || '')
      .replace(/<bdi[^>]*>/gi, '')
      .replace(/<\/bdi>/gi, '')
      .replace(/[\u2066-\u2069]/g, '')
  );
  if (direction === 'ltr') {
    return <>{sanitized}</>;
  }

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(LTR_TOKEN_REGEX.source, 'gu');

  while ((match = regex.exec(sanitized)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(sanitized.slice(lastIndex, match.index));
    }
    const token = match[0];
    const prevChar = match.index > 0 ? sanitized[match.index - 1] : '';
    const attachedToArabicPrefix = Boolean(
      prevChar && !/\s/.test(prevChar) && /\p{Script=Arabic}/u.test(prevChar)
    );
    nodes.push(
      <bdi
        key={`${match.index}-${token}`}
        dir="ltr"
        style={{
          fontFamily: latinFont,
          fontVariantNumeric: 'lining-nums tabular-nums',
          fontSynthesis: 'none',
          letterSpacing: '0px',
          direction: 'ltr',
          unicodeBidi: 'isolate',
          ...(attachedToArabicPrefix ? { marginInlineStart: '0.14em' } : {}),
          ...(latinWeight ? { fontWeight: latinWeight } : {}),
          ...(latinColor ? { color: latinColor } : {}),
        }}
      >
        {token}
      </bdi>
    );
    lastIndex = match.index + token.length;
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
      bg: '#F3EFE6',
      surface: '#F6F3EB',
      border: 'rgba(15, 36, 66, 0.16)',
      ink: '#0F2442',
      muted: '#475569',
      accent: brand.palette.lightAccent ?? brand.palette.accent,
      badgeBg: 'rgba(15, 36, 66, 0.05)',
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
    border: 'rgba(229, 193, 104, 0.2)',
    ink: brand.palette.ink,
    muted: brand.palette.muted,
    accent: brand.palette.accent,
    badgeBg: 'rgba(255, 255, 255, 0.06)',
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
  const latinFontStack = buildFontStack(brand.latinFont || 'Plus Jakarta Sans', 'latin', 'heading');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.015em';

  const headerEnter = spring({
    fps,
    frame,
    config: { damping: 24, stiffness: 185 },
  });
  const headerOpacity = interpolate(headerEnter, [0, 1], [0, 1]);
  const transitionStyle = resolveTransitionStyle(transition, frame, fps, brand.direction);
  const isLightSurface = theme.bg === '#F3EFE6' || theme.bg === '#F8FAFC' || theme.bg === '#FFFFFF';
  const activeLogoUri = isLightSurface ? brand.logoOnLightDataUri : brand.logoOnDarkDataUri;

  return (
    <AbsoluteFill
      dir={brand.direction}
      style={{
        ...(script === 'arabic' ? ARABIC_TYPOGRAPHY_LOCK : {}),
        backgroundColor: theme.bg,
        color: theme.ink,
        fontFamily: bodyFont,
        letterSpacing,
        padding: '184px 74px 160px 74px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
      }}
    >
      {/* Outer printed editorial 1px frame */}
      <div
        style={{
          position: 'absolute',
          inset: 34,
          border: `1px solid ${theme.border}`,
          pointerEvents: 'none',
        }}
      />

      {/* Single clean masthead above 1px rule at top: 164px */}
      <header
        style={{
          position: 'absolute',
          top: 40,
          left: 74,
          right: 74,
          height: 124,
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${theme.border}`,
          opacity: headerOpacity,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
          <img
            src={activeLogoUri}
            alt={brand.officialName}
            style={{
              height: brand.logoIsFullLockup ? 84 : 54,
              width: 'auto',
              display: 'block',
              objectFit: 'contain',
            }}
          />
          {!brand.logoIsFullLockup ? (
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
                <BidiText
                  text={brand.officialName}
                  direction={brand.direction}
                  latinFont={latinFontStack}
                />
              </span>
            </div>
          ) : null}
        </div>

        <span
          style={{
            fontFamily: latinFontStack,
            fontSize: 18,
            fontWeight: 700,
            color: theme.muted,
            direction: 'ltr',
            fontVariantNumeric: 'lining-nums tabular-nums',
          }}
        >
          {String(sceneIndex + 1).padStart(2, '0')} / {String(totalScenes).padStart(2, '0')}
        </span>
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
          paddingTop: 12,
          paddingBottom: hasCaptions ? 118 : 20,
          ...transitionStyle,
        }}
      >
        {children}
      </main>

      {/* Quiet print footer */}
      <footer
        style={{
          position: 'absolute',
          left: 74,
          right: 74,
          bottom: 84,
          paddingTop: 16,
          borderTop: `1px solid ${theme.border}`,
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: theme.muted,
          fontSize: 19,
        }}
      >
        <span
          style={{
            fontFamily: latinFontStack,
            fontWeight: 700,
            direction: 'ltr',
            fontVariantNumeric: 'lining-nums tabular-nums',
          }}
        >
          {brand.contact?.domain || brand.displayName}
        </span>
        {brand.contact?.whatsapp ? (
          <span
            style={{
              fontFamily: latinFontStack,
              fontWeight: 700,
              direction: 'ltr',
              fontVariantNumeric: 'lining-nums tabular-nums',
            }}
          >
            {brand.contact.whatsapp}
          </span>
        ) : null}
      </footer>
    </AbsoluteFill>
  );
}
