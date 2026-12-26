import React, { useId } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import { GOBO_TEXT_SHADOW } from './DirectionalGoboStage.js';
import {
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';

const NON_LEFT_JOINING = new Set([
  'ا',
  'أ',
  'إ',
  'آ',
  'ٱ',
  'د',
  'ذ',
  'ر',
  'ز',
  'ژ',
  'و',
  'ؤ',
  'ة',
  'ى',
  'ء',
]);

const DUAL_JOINING_ARABIC = new Set([
  'ب',
  'ت',
  'ث',
  'ج',
  'ح',
  'خ',
  'س',
  'ش',
  'ص',
  'ض',
  'ط',
  'ظ',
  'ع',
  'غ',
  'ف',
  'ق',
  'ك',
  'ل',
  'م',
  'ن',
  'ه',
  'ي',
  'ئ',
  'پ',
  'چ',
  'گ',
  'ک',
  'ی',
]);

const ALEF_FORMS = new Set(['ا', 'أ', 'إ', 'آ', 'ٱ']);

const VALID_NEXT_ARABIC = new Set([
  ...DUAL_JOINING_ARABIC,
  'ا',
  'أ',
  'إ',
  'آ',
  'ٱ',
  'د',
  'ذ',
  'ر',
  'ز',
  'ژ',
  'و',
  'ؤ',
  'ة',
  'ى',
]);

const PREFERRED_KASHIDA_LETTERS = new Set([
  'س',
  'ش',
  'ص',
  'ض',
  'ط',
  'ظ',
  'ف',
  'ق',
  'ك',
  'ب',
  'ت',
  'ث',
  'ن',
  'ي',
  'م',
  'ع',
  'غ',
  'ح',
  'ج',
  'خ',
  'ه',
  'ی',
  'ک',
]);

const ARABIC_DIACRITIC_RE = /[\u064B-\u065F\u0670]/;

export function applySafeArabicKashida(word: string, count = 2): string {
  const safeCount = Math.max(0, Math.min(6, Math.round(count)));
  if (!word || safeCount === 0 || word.includes('\u0640')) {
    return word;
  }

  const chars = Array.from(word);
  interface BaseSlot {
    char: string;
    insertAfterIdx: number;
  }

  const baseLetters: BaseSlot[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ARABIC_DIACRITIC_RE.test(ch)) {
      if (baseLetters.length > 0) {
        baseLetters[baseLetters.length - 1].insertAfterIdx = i;
      }
      continue;
    }
    baseLetters.push({ char: ch, insertAfterIdx: i });
  }

  const candidates: Array<{ insertAfterIdx: number; preferred: boolean }> = [];
  for (let i = 0; i < baseLetters.length - 1; i++) {
    const current = baseLetters[i].char;
    const next = baseLetters[i + 1].char;

    if (NON_LEFT_JOINING.has(current)) continue;
    if (!DUAL_JOINING_ARABIC.has(current)) continue;
    if (!VALID_NEXT_ARABIC.has(next)) continue;
    // Never break Lam-Alef ligature
    if (current === 'ل' && ALEF_FORMS.has(next)) continue;

    candidates.push({
      insertAfterIdx: baseLetters[i].insertAfterIdx,
      preferred: PREFERRED_KASHIDA_LETTERS.has(current),
    });
  }

  if (candidates.length === 0) {
    return word;
  }

  const preferredCandidates = candidates.filter((c) => c.preferred);
  const chosen =
    preferredCandidates.length > 0
      ? preferredCandidates[preferredCandidates.length - 1]
      : candidates[candidates.length - 1];

  const tatweel = '\u0640'.repeat(safeCount);
  const before = chars.slice(0, chosen.insertAfterIdx + 1).join('');
  const after = chars.slice(chosen.insertAfterIdx + 1).join('');
  return `${before}${tatweel}${after}`;
}

export function applyKashidaToHeadline(
  text: string,
  count = 2,
  targetWord?: string
): string {
  if (!text || count <= 0) return text;
  if (targetWord && text.includes(targetWord)) {
    const elongated = applySafeArabicKashida(targetWord, count);
    return text.replace(targetWord, elongated);
  }

  const tokens = text.split(/(\s+)/);
  let bestIdx = -1;
  let bestScore = -1;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token || /^\s+$/.test(token)) continue;
    const elongated = applySafeArabicKashida(token, count);
    if (elongated === token) continue;
    const arabicLength = token.replace(/[^\u0600-\u06FF]/g, '').length;
    if (arabicLength >= bestScore) {
      bestScore = arabicLength;
      bestIdx = i;
    }
  }

  if (bestIdx !== -1) {
    tokens[bestIdx] = applySafeArabicKashida(tokens[bestIdx], count);
  }
  return tokens.join('');
}

export interface KashidaEditorialTitleProps {
  text: string;
  kashidaCount?: number;
  kashidaWord?: string;
  fontSize?: number;
  lineHeight?: number;
  align?: 'center' | 'start' | 'end';
  fillColor?: string;
  strokeColor?: string;
  strokeOpacity?: number;
  strokeOffset?: { x: number; y: number };
  useGoboShadow?: boolean;
  startFrame?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  style?: React.CSSProperties;
}

export const KashidaEditorialTitle: React.FC<KashidaEditorialTitleProps> = ({
  text,
  kashidaCount = 2,
  kashidaWord,
  fontSize = 72,
  lineHeight = 1.28,
  align = 'center',
  fillColor,
  strokeColor,
  strokeOpacity = 0.68,
  strokeOffset = { x: 0, y: 0 },
  useGoboShadow = false,
  startFrame = 0,
  brand,
  accentColor,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rawId = useId().replace(/:/g, '');
  const filterId = `kashida-hollow-${rawId}`;
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);

  const enter = spring({
    fps,
    frame: Math.max(0, frame - startFrame),
    config: { stiffness: 200, damping: 24, mass: 0.85 },
  });

  const displayText = applyKashidaToHeadline(text, kashidaCount, kashidaWord);
  const resolvedFill = fillColor ?? palette.ink;
  const resolvedStroke = strokeColor ?? accentColor ?? palette.accent;
  const textAlign = align === 'center' ? 'center' : align === 'end' ? 'end' : 'start';

  const sharedTypography: React.CSSProperties = {
    fontFamily: fonts.cairoDisplay,
    fontSize,
    fontWeight: 900,
    lineHeight,
    letterSpacing: '0px',
    textAlign,
    padding: '14px 20px',
    margin: 0,
    whiteSpace: 'pre-wrap',
  };

  return (
    <div
      dir={palette.direction}
      style={{
        position: 'relative',
        display: 'inline-block',
        width: '100%',
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [20, 0])}px)`,
        ...style,
      }}
    >
      {/* Inline SVG hollow 2px dilation outline filter — zero cursive join ticks */}
      <svg
        width="0"
        height="0"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
        aria-hidden="true"
      >
        <defs>
          <filter
            id={filterId}
            x="-15%"
            y="-15%"
            width="130%"
            height="130%"
            colorInterpolationFilters="sRGB"
          >
            <feMorphology
              in="SourceAlpha"
              operator="dilate"
              radius="2.2"
              result="dilated"
            />
            <feGaussianBlur in="dilated" stdDeviation="0.45" result="smoothed" />
            <feComponentTransfer in="smoothed" result="roundAlpha">
              <feFuncA type="linear" slope="1.8" intercept="-0.25" />
            </feComponentTransfer>
            <feComposite
              in="roundAlpha"
              in2="SourceAlpha"
              operator="out"
              result="hollowRing"
            />
            <feFlood
              floodColor={resolvedStroke}
              floodOpacity={strokeOpacity}
              result="strokeFlood"
            />
            <feComposite in="strokeFlood" in2="hollowRing" operator="in" />
          </filter>
        </defs>
      </svg>

      {/* Layer 1: Hollow 2px stroke layer */}
      <div
        aria-hidden="true"
        style={{
          ...sharedTypography,
          position: 'absolute',
          inset: 0,
          color: resolvedStroke,
          filter: `url(#${filterId})`,
          transform: `translate3d(${strokeOffset.x}px, ${strokeOffset.y}px, 0)`,
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      >
        <BidiText text={displayText} direction={palette.direction} />
      </div>

      {/* Layer 2: Solid foreground display fill */}
      <div
        style={{
          ...sharedTypography,
          position: 'relative',
          color: resolvedFill,
          textShadow: useGoboShadow ? GOBO_TEXT_SHADOW : undefined,
        }}
      >
        <BidiText text={displayText} direction={palette.direction} />
      </div>
    </div>
  );
};
