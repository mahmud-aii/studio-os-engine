import { scriptForLocale } from '@studio-os/shared-fonts';

export type LocaleCode = 'ar' | 'tr' | 'en' | 'fa' | 'ps';
export type Direction = 'rtl' | 'ltr';
export type ThemeVariant = 'dark' | 'light' | 'brand';
export type VisualFormat = 'post-portrait' | 'post-square' | 'story';

export type IconName =
  | 'shield'
  | 'globe'
  | 'sparkles'
  | 'layers'
  | 'chart'
  | 'compass'
  | 'check'
  | 'clock'
  | 'cpu'
  | 'building'
  | 'scale'
  | 'file-check'
  | 'zap'
  | 'lock'
  | 'users'
  | 'trend-up'
  | 'award'
  | 'target';

export type SingleKind = 'single' | 'editorial-luxury' | 'saas-showcase' | 'infographic-bento';

export type SingleTemplate =
  | 'editorial-luxury'
  | 'saas-showcase'
  | 'infographic-bento'
  | 'editorial-statement'
  | 'metric-spotlight'
  | 'split-feature'
  | 'announcement';

export type BentoVariant = 'grid' | 'roadmap' | 'comparison' | 'hybrid';

export interface GlossaryEntry {
  officialName: string;
  tagline?: string;
  direction: Direction;
  logo: string;
  logoOnDark?: string;
  logoOnLight?: string;
  mark?: string;
  markOnLight?: string;
}

export interface Palette {
  primary: string;
  secondary: string;
  surface: string;
  background: string;
  ink: string;
  muted: string;
  accent: string;
  maxAccentRatio: number;
  lightBackground?: string;
  lightSurface?: string;
  lightInk?: string;
  lightMuted?: string;
  lightAccent?: string;
  /** Semantic comparison/delta accent (e.g. 360 Mirror overlays) — never used in logos. */
  comparisonAccent?: string;
  comparisonSoft?: string;
}

export interface ScriptFontConfig {
  heading: string;
  body: string;
  mono: string;
}

export interface BrandTokens {
  brandId: string;
  displayName: string;
  defaultLocale: LocaleCode;
  supportedLocales: LocaleCode[];
  glossary: Partial<Record<LocaleCode, GlossaryEntry>>;
  palette: Palette;
  typography: {
    scripts: {
      arabic: ScriptFontConfig;
      latin: ScriptFontConfig;
    };
    arabicLetterSpacing: '0px';
  };
  divisions?: Record<
    string,
    {
      displayName: string;
      palette?: Partial<Palette>;
      glossary?: Partial<Record<LocaleCode, Partial<GlossaryEntry>>>;
    }
  >;
}

export interface MetricData {
  value: string;
  label: string;
  delta?: string;
  unit?: string;
}

export interface CodeSnippetData {
  title?: string;
  language?: string;
  status?: string;
  lines: string[];
}

export interface BentoCellData {
  title: string;
  body?: string;
  value?: string;
  tag?: string;
  icon?: IconName;
  span?: number;
  accent?: boolean;
}

export interface ComparisonRowData {
  label: string;
  standard: string;
  benchmark: string;
}

export interface RoadmapStepData {
  step?: string;
  title: string;
  detail?: string;
  icon?: IconName;
}

export interface TypeSpecimenPair {
  ar?: string;
  en?: string;
}

export interface BrandBookTypeSpecimens {
  h1?: TypeSpecimenPair;
  h2?: TypeSpecimenPair;
  h3?: TypeSpecimenPair;
  body?: TypeSpecimenPair;
  mono?: string | TypeSpecimenPair;
}

export interface BrandBookSections {
  mission?: string;
  essence?: string;
  pillars?: string[];
  dos?: string[];
  donts?: string[];
  sampleHeadlines?: string[];
  /** Optional exact 6 chapter titles overriding the template defaults. */
  chapters?: string[];
  /** Optional first-column header override for the Page 2 glossary table (defaults to "UNIT / DIVISION"). */
  glossaryHeader?: string;
  /** Optional Page 5 typography scale specimen overrides per role. */
  typeSpecimens?: BrandBookTypeSpecimens;
}

export interface SingleVisualItem {
  id: string;
  kind: SingleKind;
  brand?: string;
  locale?: LocaleCode;
  division?: string;
  format: VisualFormat;
  template?: SingleTemplate;
  themeVariant?: ThemeVariant;
  eyebrow?: string;
  headline: string;
  subheadline?: string;
  body?: string;
  pullQuote?: string;
  issueCode?: string;
  tag?: string;
  metric?: MetricData;
  metrics?: MetricData[];
  highlights?: string[];
  codeSnippet?: CodeSnippetData;
  bentoVariant?: BentoVariant;
  bentoCells?: BentoCellData[];
  comparisonHeaders?: string[];
  comparisonRows?: ComparisonRowData[];
  roadmapSteps?: RoadmapStepData[];
  footerNote?: string;
  media?: string;
  plateOffsetY?: number;
  component?: string;
}

export interface CarouselSlide {
  eyebrow?: string;
  headline: string;
  subheadline?: string;
  body?: string;
  metric?: MetricData;
  highlights?: string[];
  badge?: string;
  tag?: string;
  icon?: IconName;
  media?: string;
  plateOffsetY?: number;
}

export interface CarouselVisualItem {
  id: string;
  kind: 'seamless-carousel';
  template?: 'seamless-carousel';
  brand?: string;
  locale?: LocaleCode;
  division?: string;
  slideFormat: 'post-portrait' | 'post-square';
  themeVariant?: ThemeVariant;
  ribbonText?: string;
  seriesCode?: string;
  component?: string;
  slides: CarouselSlide[];
}

export interface BrandBookVisualItem {
  id: string;
  kind: 'brand-book';
  template?: 'brand-book';
  brand?: string;
  locale?: LocaleCode;
  division?: string;
  themeVariant?: ThemeVariant;
  title: string;
  subtitle?: string;
  version?: string;
  sections?: BrandBookSections;
}

export type SocialBatchItem = SingleVisualItem | CarouselVisualItem | BrandBookVisualItem;

export interface SocialBatchOrder {
  orderId: string;
  brand: string;
  division?: string;
  locale: LocaleCode;
  mode: 'social-batch';
  items: SocialBatchItem[];
}

export interface BrandBookOrder {
  orderId: string;
  brand: string;
  division?: string;
  locale: LocaleCode;
  mode: 'brand-book';
  themeVariant?: ThemeVariant;
  title: string;
  subtitle?: string;
  version?: string;
  sections?: BrandBookSections;
}

export type VisualOrder = SocialBatchOrder | BrandBookOrder;

export interface ResolvedBrandContext {
  brandId: string;
  divisionId?: string;
  displayName: string;
  locale: LocaleCode;
  direction: Direction;
  officialName: string;
  tagline: string;
  logoRelativePath: string;
  logoUrl: string;
  logoOnDarkUrl: string;
  logoOnLightUrl: string;
  markOnDarkUrl: string;
  markOnLightUrl: string;
  logoIncludesWordmark: boolean;
  palette: Palette;
  fonts: ScriptFontConfig;
  arabicLetterSpacing: '0px';
  tokens: BrandTokens;
}

export interface RenderedSlideCapture {
  index: number;
  filename: string;
  label: string;
  formatLabel: string;
  logicalWidth: number;
  logicalHeight: number;
  pixelWidth: number;
  pixelHeight: number;
  buffer: Buffer;
}

export const FORMAT_DIMENSIONS: Record<VisualFormat, { width: number; height: number }> = {
  'post-portrait': { width: 1080, height: 1350 },
  'post-square': { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
};

export function resolveBrandContext(
  tokens: BrandTokens,
  locale: LocaleCode,
  division?: string
): ResolvedBrandContext {
  const baseGlossary = tokens.glossary[locale];
  if (!baseGlossary) {
    throw new Error(`Locale "${locale}" missing in brand "${tokens.brandId}" glossary`);
  }

  const div = division ? tokens.divisions?.[division] : undefined;
  if (division && !div) {
    throw new Error(`Division "${division}" missing in brand "${tokens.brandId}"`);
  }

  const divGlossary = div?.glossary?.[locale];
  const mergedLogo = divGlossary?.logo ?? baseGlossary.logo;
  const mergedLogoOnDark = divGlossary?.logoOnDark ?? baseGlossary.logoOnDark;
  const mergedLogoOnLight = divGlossary?.logoOnLight ?? baseGlossary.logoOnLight;
  const mergedMark = divGlossary?.mark ?? baseGlossary.mark;
  const mergedMarkOnLight = divGlossary?.markOnLight ?? baseGlossary.markOnLight;

  const mergedGlossary: GlossaryEntry = {
    officialName: divGlossary?.officialName ?? baseGlossary.officialName,
    tagline: divGlossary?.tagline ?? baseGlossary.tagline,
    direction: divGlossary?.direction ?? baseGlossary.direction,
    logo: mergedLogo,
    logoOnDark: mergedLogoOnDark,
    logoOnLight: mergedLogoOnLight,
    mark: mergedMark,
    markOnLight: mergedMarkOnLight,
  };

  const onDarkRel = mergedLogoOnDark ?? mergedLogo;
  const onLightRel = mergedLogoOnLight ?? mergedLogo;
  const markDarkRel = mergedMark ?? onDarkRel;
  const markLightRel = mergedMarkOnLight ?? mergedMark ?? onLightRel;
  const logoIncludesWordmark = Boolean(mergedMark && mergedMark !== onDarkRel);

  const mergedPalette: Palette = {
    ...tokens.palette,
    ...(div?.palette ?? {}),
  };

  const isArabic = scriptForLocale(locale) === 'arabic';
  const fonts = isArabic ? tokens.typography.scripts.arabic : tokens.typography.scripts.latin;

  const brandBaseUrl = `http://studio.local/brands/${tokens.brandId}`;

  return {
    brandId: tokens.brandId,
    divisionId: division,
    displayName: div?.displayName ?? tokens.displayName,
    locale,
    direction: mergedGlossary.direction,
    officialName: mergedGlossary.officialName,
    tagline: mergedGlossary.tagline ?? '',
    logoRelativePath: mergedGlossary.logo,
    logoUrl: `${brandBaseUrl}/${mergedGlossary.logo}`,
    logoOnDarkUrl: `${brandBaseUrl}/${onDarkRel}`,
    logoOnLightUrl: `${brandBaseUrl}/${onLightRel}`,
    markOnDarkUrl: `${brandBaseUrl}/${markDarkRel}`,
    markOnLightUrl: `${brandBaseUrl}/${markLightRel}`,
    logoIncludesWordmark,
    palette: mergedPalette,
    fonts,
    arabicLetterSpacing: tokens.typography.arabicLetterSpacing,
    tokens,
  };
}
