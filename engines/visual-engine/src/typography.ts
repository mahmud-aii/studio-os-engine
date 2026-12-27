import {
  ARABIC_FONT_FEATURE_SETTINGS,
  buildFontStack,
  sanitizeArabicOpenTypeShaping,
  scriptForLocale,
} from '@studio-os/shared-fonts';
import type { Direction, Palette, ResolvedBrandContext, ThemeVariant } from './types.js';

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(255, 255, 255, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 0.1;
  const channels = [0, 2, 4].map((idx) => {
    const val = parseInt(full.slice(idx, idx + 2), 16) / 255;
    return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function resolveVisibleTokenLen(tok: string, bdiChunks: string[]): number {
  const expanded = tok
    .replace(/\uE000(\d+)\uE001/g, (_m, idxStr: string) => bdiChunks[Number(idxStr)] ?? '')
    .replace(/[\[\]]/g, '');
  return expanded.length;
}

function hasMultiWordBdi(tok: string, bdiChunks: string[]): boolean {
  let multi = false;
  tok.replace(/\uE000(\d+)\uE001/g, (_m, idxStr: string) => {
    const inner = (bdiChunks[Number(idxStr)] ?? '').trim();
    if (/\s+/.test(inner)) multi = true;
    return '';
  });
  return multi;
}

export function stripMarkupForCharCount(raw: string): string {
  return String(raw || '')
    .replace(/<bdi[^>]*>/gi, '')
    .replace(/<\/bdi>/gi, '')
    .replace(/[\[\]]/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeGoldenH1Size(headline: string): number {
  const len = stripMarkupForCharCount(headline).length;
  return len <= 58 ? 64 : 60;
}

export function preventOrphans(text: string, bdiChunks: string[] = []): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  const parts = trimmed.split(/\s+/);
  if (parts.length < 3) return trimmed;

  const last = parts[parts.length - 1];
  const prev = parts[parts.length - 2];
  const lastLen = resolveVisibleTokenLen(last, bdiChunks);
  const prevLen = resolveVisibleTokenLen(prev, bdiChunks);

  if (
    parts.length >= 5 &&
    lastLen <= 4 &&
    prevLen <= 4 &&
    !hasMultiWordBdi(last, bdiChunks) &&
    !hasMultiWordBdi(prev, bdiChunks)
  ) {
    const ante = parts[parts.length - 3];
    if (!hasMultiWordBdi(ante, bdiChunks)) {
      return `${parts.slice(0, -3).join(' ')} ${ante}\u00A0${prev}\u00A0${last}`;
    }
  }

  if (lastLen <= 22 && !(hasMultiWordBdi(last, bdiChunks) && lastLen > 16)) {
    return `${parts.slice(0, -2).join(' ')} ${prev}\u00A0${last}`;
  }

  return trimmed;
}

const LTR_ATOM = [
  '[\\p{Script=Latin}\\p{M}0-9._%+\\-]+@(?:[\\p{Script=Latin}\\p{M}0-9\\-]+\\.)+[\\p{Script=Latin}\\p{M}]{2,}',
  '@[\\p{Script=Latin}\\p{M}0-9_\\-]+(?:\\.[\\p{Script=Latin}\\p{M}0-9_\\-]+)*',
  'https?:\\/\\/[^\\s<>().,;:!?،؛؟]+(?:[.,;:!?][^\\s<>().,;:!?،؛؟]+)*',
  '(?:[\\p{Script=Latin}\\p{M}0-9\\-]+\\.)+[\\p{Script=Latin}\\p{M}]{2,}(?:\\/[^\\s<>().,;:!?،؛؟]+(?:[.,;:!?][^\\s<>().,;:!?،؛؟]+)*)?',
  '(?:(?:<=|>=)\\s*|[<>~≈])?[$€£₺+]?[+\\-]?\\d+(?:[.,:/+\\-\u2013×x][\\p{Script=Latin}\\p{M}0-9]+)*(?:%\\+*|\\++|\\p{Script=Latin}[\\p{Script=Latin}\\p{M}0-9]*)?',
  "\\p{Script=Latin}[\\p{Script=Latin}\\p{M}0-9]*(?:['’._:/+\\-\u2013×x][\\p{Script=Latin}\\p{M}0-9]+)*\\.?\\+*",
].join('|');

const LTR_SPAN_REGEX = new RegExp(
  `((?:${LTR_ATOM})(?:(?:\\s*[&\\-\u2013×+]\\s*|\\s+(?:\\/\\s+)?)(?:${LTR_ATOM}))*)`,
  'gu'
);

function formatPlainBidiSegment(
  segment: string,
  direction: Direction,
  bdiChunks: string[]
): string {
  const shapedSegment = sanitizeArabicOpenTypeShaping(segment);
  const parts = shapedSegment.split(/\uE000(\d+)\uE001/g);
  let out = '';

  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) {
      const inner = bdiChunks[Number(parts[i])] ?? '';
      out +=
        direction === 'ltr'
          ? escapeHtml(inner)
          : `<bdi dir="ltr">${escapeHtml(inner)}</bdi>`;
      continue;
    }

    const chunk = parts[i];
    if (!chunk) continue;

    if (direction === 'ltr') {
      out += escapeHtml(chunk);
      continue;
    }

    let lastIdx = 0;
    LTR_SPAN_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LTR_SPAN_REGEX.exec(chunk)) !== null) {
      if (match.index > lastIdx) {
        out += escapeHtml(chunk.slice(lastIdx, match.index));
      }
      out += `<bdi dir="ltr">${escapeHtml(match[0])}</bdi>`;
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < chunk.length) {
      out += escapeHtml(chunk.slice(lastIdx));
    }
  }

  return out;
}

export function formatBidiText(text: string, direction: Direction): string {
  if (!text) return '';

  const bdiChunks: string[] = [];
  const tokenized = sanitizeArabicOpenTypeShaping(text)
    .replace(/<bdi(?:\s+dir=(?:"ltr"|'ltr'))?>([\s\S]*?)<\/bdi>/gi, (_m, inner: string) => {
      const idx = bdiChunks.push(inner) - 1;
      return `\uE000${idx}\uE001`;
    })
    .replace(/\u2066([\s\S]*?)\u2069/g, (_m, inner: string) => {
      const idx = bdiChunks.push(inner) - 1;
      return `\uE000${idx}\uE001`;
    })
    .replace(/[\u2066-\u2069]/g, '');

  const noOrphans = preventOrphans(tokenized, bdiChunks);
  const focalParts = noOrphans.split(/\[([^\[\]]+)\]/g);
  let out = '';

  for (let i = 0; i < focalParts.length; i++) {
    const seg = focalParts[i];
    if (!seg) continue;
    if (i % 2 === 1) {
      out += `<span class="studio-focal">${formatPlainBidiSegment(seg, direction, bdiChunks)}</span>`;
    } else {
      out += formatPlainBidiSegment(seg, direction, bdiChunks);
    }
  }

  return out;
}

export interface ThemeTokens {
  canvasBg: string;
  surfaceBg: string;
  elevatedBg: string;
  cardBg: string;
  cardBorder: string;
  hairline: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  badgeBg: string;
  badgeText: string;
  isLight: boolean;
}

export function resolveTheme(palette: Palette, variant: ThemeVariant = 'dark'): ThemeTokens {
  if (variant === 'light') {
    const lightAccent = palette.lightAccent ?? palette.accent;
    const lightInk = palette.lightInk ?? '#0F172A';
    const lightSurface = palette.lightSurface ?? '#FFFFFF';
    const lightAccentSoft = hexToRgba(lightAccent, 0.12);
    return {
      canvasBg: palette.lightBackground ?? '#F6F6F4',
      surfaceBg: lightSurface,
      elevatedBg: lightSurface,
      cardBg: lightSurface,
      cardBorder: 'rgba(15, 23, 42, 0.11)',
      hairline: 'rgba(15, 23, 42, 0.14)',
      ink: lightInk,
      muted: palette.lightMuted ?? '#475569',
      accent: lightAccent,
      accentSoft: lightAccentSoft,
      badgeBg: 'rgba(15, 23, 42, 0.05)',
      badgeText: lightInk,
      isLight: true,
    };
  }

  if (variant === 'brand') {
    const isLight = getRelativeLuminance(palette.primary) > 0.45;
    return {
      canvasBg: palette.primary,
      surfaceBg: palette.secondary,
      elevatedBg: isLight ? '#FFFFFF' : hexToRgba('#FFFFFF', 0.06),
      cardBg: palette.secondary,
      cardBorder: isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)',
      hairline: isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)',
      ink: palette.ink,
      muted: palette.muted,
      accent: palette.accent,
      accentSoft: hexToRgba(palette.accent, 0.12),
      badgeBg: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)',
      badgeText: palette.ink,
      isLight,
    };
  }

  const isLight = getRelativeLuminance(palette.background) > 0.45;
  return {
    canvasBg: palette.background,
    surfaceBg: palette.surface,
    elevatedBg: isLight ? '#FFFFFF' : hexToRgba(palette.surface, 0.92),
    cardBg: palette.surface,
    cardBorder: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.10)',
    hairline: isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.13)',
    ink: palette.ink,
    muted: palette.muted,
    accent: palette.accent,
    accentSoft: hexToRgba(palette.accent, 0.12),
    badgeBg: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.06)',
    badgeText: palette.ink,
    isLight,
  };
}

export function buildBaseStyles(
  brand: ResolvedBrandContext,
  overridesCss = ''
): string {
  const script = scriptForLocale(brand.locale);
  const headingStack = buildFontStack(brand.fonts.heading, script, 'heading');
  const bodyStack = buildFontStack(brand.fonts.body, script, 'body');
  const monoStack = buildFontStack(brand.fonts.mono, 'latin', 'mono');
  const latinDisplayFont = brand.tokens.typography.scripts.latin.heading || 'Plus Jakarta Sans';
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.015em';
  const labelTracking = script === 'arabic' ? '0px' : '0.08em';

  return `
    <link rel="stylesheet" href="http://studio.local/fonts/fonts.css" />
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
      }
      :root {
        --font-heading: ${headingStack};
        --font-body: ${bodyStack};
        --font-mono: ${monoStack};
        --font-latin-display: '${latinDisplayFont}', 'Plus Jakarta Sans', sans-serif;
        --letter-spacing: ${letterSpacing};
        --tracking-label: ${labelTracking};
        --studio-accent: ${brand.palette.accent};
        --gm-h1-lh: 1.25;
        --gm-h1-max-w: 836px;
        --gm-lead-size: 29px;
        --gm-lead-lh: 1.54;
        --gm-lead-mt: 22px;
        --gm-lead-max-w: 810px;
        --gm-monocle-mt: 28px;
        --gm-monocle-pad-y: 16px;
        --gm-monocle-size: 25.5px;
        --gm-monocle-lh: 1.4;
        --plate-offset-y: 0px;
      }
      .studio-root {
        font-family: var(--font-body);
        letter-spacing: var(--letter-spacing);
        font-variant-ligatures: no-common-ligatures no-discretionary-ligatures;
        font-feature-settings: ${ARABIC_FONT_FEATURE_SETTINGS};
        font-kerning: normal;
        font-synthesis: none;
      }
      .studio-heading {
        font-family: var(--font-heading);
        letter-spacing: var(--letter-spacing);
        text-wrap: balance;
      }
      .studio-focal {
        color: var(--studio-accent);
        background: transparent;
        text-decoration: none;
      }
      .studio-label {
        letter-spacing: var(--tracking-label);
      }
      .studio-mono {
        font-family: var(--font-latin-display), var(--font-mono);
        font-variant-numeric: lining-nums tabular-nums;
        letter-spacing: 0.02em;
        direction: ltr;
        unicode-bidi: isolate;
      }
      .studio-body {
        text-wrap: pretty;
      }
      bdi,
      bdi[dir="ltr"] {
        unicode-bidi: isolate;
        font-variant-numeric: lining-nums tabular-nums;
      }
      bdi[dir="ltr"] {
        direction: ltr;
      }
      bdi[dir="ltr"]:not(.studio-mono) {
        font-family: var(--font-latin-display), var(--font-heading);
      }
      [dir="rtl"],
      [dir="rtl"] h1:not(.studio-mono):not(.latin-num),
      [dir="rtl"] h2:not(.studio-mono):not(.latin-num),
      [dir="rtl"] h3:not(.studio-mono):not(.latin-num),
      [dir="rtl"] h4:not(.studio-mono):not(.latin-num),
      [dir="rtl"] p:not(.studio-mono):not(.latin-num),
      [dir="rtl"] span:not(.studio-mono):not(.latin-num),
      [dir="rtl"] div:not(.studio-mono):not(.latin-num),
      [dir="rtl"] li:not(.studio-mono):not(.latin-num),
      [dir="rtl"] td:not(.studio-mono):not(.latin-num),
      [dir="rtl"] th:not(.studio-mono):not(.latin-num),
      [dir="rtl"] blockquote:not(.studio-mono):not(.latin-num) {
        letter-spacing: 0px !important;
        font-synthesis: none !important;
        font-variant-ligatures: no-common-ligatures no-discretionary-ligatures;
        font-feature-settings: ${ARABIC_FONT_FEATURE_SETTINGS};
        -webkit-text-stroke: 0px !important;
        font-kerning: normal;
      }
      [dir="rtl"] h1:not(.studio-mono):not(.latin-num),
      [dir="rtl"] h2:not(.studio-mono):not(.latin-num),
      [dir="rtl"] .studio-heading {
        font-weight: 700;
      }
    </style>
    ${overridesCss ? `<style id="order-overrides">${overridesCss}</style>` : ''}
  `;
}
