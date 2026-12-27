export const SHARED_FONT_FAMILIES = [
  'Cairo',
  'Vazirmatn',
  'IBM Plex Sans Arabic',
  'Plus Jakarta Sans',
  'JetBrains Mono',
] as const;

export type SharedFontFamily = (typeof SHARED_FONT_FAMILIES)[number];
export type FontScript = 'arabic' | 'latin';
export type FontRole = 'heading' | 'body' | 'mono';

export const ARABIC_LETTER_SPACING = '0px' as const;

export const ARABIC_FONT_FEATURE_SETTINGS = '"kern" 1, "liga" 0, "dlig" 0' as const;

/**
 * Prevents IBM Plex Sans Arabic's GSUB `rlig` `teh_alefMaksura-ar` vertical ligature
 * from fusing `[بتثنيئ] + ى` into a `ق`-lookalike (`متى` -> `مق`, `حتى` -> `حق`).
 * Inserting `U+200D` (ZERO WIDTH JOINER) preserves medial/final cursive joining seamlessly
 * while keeping mandatory `لا` (`lam-alef`) ligatures 100% intact.
 */
export function sanitizeArabicOpenTypeShaping(text: string): string {
  if (!text) return text;
  return text.replace(/([بتثنيئ])([\u064B-\u065F\u0670]*)(ى)/gu, '$1$2\u200D$3');
}

export function scriptForLocale(locale: string): FontScript {
  return /^(ar|fa|ps)\b/i.test(locale.trim()) ? 'arabic' : 'latin';
}

export function buildFontStack(
  family: string,
  script: FontScript,
  role: FontRole = 'body'
): string {
  if (role === 'mono') {
    if (!family || /jetbrains\s+mono/i.test(family)) {
      return `'Plus Jakarta Sans', ui-sans-serif, sans-serif`;
    }
    return `'${family}', 'Plus Jakarta Sans', ui-sans-serif, sans-serif`;
  }
  if (script === 'arabic') {
    return `'${family}', 'IBM Plex Sans Arabic', 'Cairo', 'Vazirmatn', sans-serif`;
  }
  return `'${family}', 'Plus Jakarta Sans', 'Cairo', sans-serif`;
}

export async function ensureSharedFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return;
  }

  const loads: Promise<FontFace[]>[] = [];
  const arabicSample = 'متى حتى الإقامة النظام لا 24';
  const latinSample = 'Studio OS LTD. A.Ş. 0123456789 +90';

  for (const weight of [400, 500, 600, 700]) {
    loads.push(document.fonts.load(`${weight} 48px "IBM Plex Sans Arabic"`, arabicSample));
    loads.push(document.fonts.load(`${weight} 48px "IBM Plex Sans Arabic"`, latinSample));
  }
  for (const weight of [500, 600, 700, 800]) {
    loads.push(document.fonts.load(`${weight} 48px "Plus Jakarta Sans"`, latinSample));
  }
  for (const family of ['Cairo', 'Vazirmatn'] as const) {
    loads.push(document.fonts.load(`400 36px "${family}"`, arabicSample));
    loads.push(document.fonts.load(`700 48px "${family}"`, arabicSample));
  }

  await Promise.allSettled(loads);
  await document.fonts.ready;
}
