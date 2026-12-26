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

export function scriptForLocale(locale: string): FontScript {
  return /^(ar|fa|ps)\b/i.test(locale.trim()) ? 'arabic' : 'latin';
}

export function buildFontStack(
  family: string,
  script: FontScript,
  role: FontRole = 'body'
): string {
  if (role === 'mono') {
    return `'${family}', 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`;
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
  for (const family of SHARED_FONT_FAMILIES) {
    loads.push(document.fonts.load(`400 32px "${family}"`));
    loads.push(document.fonts.load(`700 48px "${family}"`));
  }

  await Promise.allSettled(loads);
  await document.fonts.ready;
}
