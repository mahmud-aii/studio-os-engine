import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import type { Direction, LocaleCode, ResolvedMotionBrand } from '../types.js';

export interface EditorialResolvedPalette {
  primary: string;
  secondary: string;
  surface: string;
  background: string;
  ink: string;
  lightInk: string;
  muted: string;
  accent: string;
  sunlitAccent: string;
  direction: Direction;
  locale: LocaleCode;
}

export interface EditorialResolvedFonts {
  cairoDisplay: string;
  heading: string;
  body: string;
  mono: string;
  letterSpacing: string;
}

export function normalizeEditorialMediaPath(src: string): string {
  return src.replace(/^\.?\/?\.cache\/media\//, '');
}

export function isEditorialVideoAsset(src: string): boolean {
  const lower = src.toLowerCase();
  return lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm');
}

export function hexToRgba(hex: string, alpha: number): string {
  const clampedAlpha = Math.min(1, Math.max(0, alpha));
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
  }
  return `rgba(15, 106, 82, ${clampedAlpha})`;
}

export function resolveEditorialPalette(
  brand?: ResolvedMotionBrand,
  accentOverride?: string
): EditorialResolvedPalette {
  const isTemplate = !brand || brand.brandId === '_template';
  const defaultEmerald = '#0F6A52';
  const defaultBrightAccent = '#10B981';

  return {
    primary: brand?.palette.primary ?? '#0F4C45',
    secondary: brand?.palette.secondary ?? '#153833',
    surface: brand?.palette.surface ?? '#0B201D',
    background: brand?.palette.background ?? '#071311',
    ink: brand?.palette.ink ?? '#F8FAFC',
    lightInk: brand?.palette.lightInk ?? '#121814',
    muted: brand?.palette.muted ?? '#94A3B8',
    accent:
      accentOverride ??
      (isTemplate ? defaultBrightAccent : brand.palette.accent) ??
      defaultBrightAccent,
    sunlitAccent:
      accentOverride ??
      (isTemplate ? defaultEmerald : brand.palette.lightAccent ?? brand.palette.primary) ??
      defaultEmerald,
    direction: brand?.direction ?? 'rtl',
    locale: brand?.locale ?? 'ar',
  };
}

export function resolveEditorialFonts(
  brand?: ResolvedMotionBrand
): EditorialResolvedFonts {
  const locale = brand?.locale ?? 'ar';
  const script = scriptForLocale(locale);

  return {
    cairoDisplay: buildFontStack('Cairo', script, 'heading'),
    heading: buildFontStack(brand?.fonts.heading ?? 'Cairo', script, 'heading'),
    body: buildFontStack(brand?.fonts.body ?? 'IBM Plex Sans Arabic', script, 'body'),
    mono: buildFontStack(brand?.fonts.mono ?? 'JetBrains Mono', 'latin', 'mono'),
    letterSpacing: script === 'arabic' ? '0px' : '-0.015em',
  };
}
