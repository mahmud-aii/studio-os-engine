import { scriptForLocale } from '@studio-os/shared-fonts';

export type LocaleCode = 'ar' | 'tr' | 'en' | 'fa' | 'ps';
export type Direction = 'rtl' | 'ltr';
export type ThemeVariant = 'dark' | 'light' | 'brand';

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

export interface SceneVoiceover {
  src?: string;
  durationInSeconds?: number;
}

export type SceneTransitionType =
  | 'fade'
  | 'slide-up'
  | 'slide-inline'
  | 'zoom'
  | 'wipe'
  | 'none';

export interface SceneTransition {
  type?: SceneTransitionType;
  durationInFrames?: number;
}

export interface CaptionCue {
  text: string;
  startMs: number;
  endMs: number;
  highlight?: string;
}

interface BaseScene {
  id: string;
  durationInSeconds: number;
  voiceover?: SceneVoiceover;
  transition?: SceneTransition;
}

export interface HookKineticSceneData extends BaseScene {
  type: 'hook-kinetic' | 'hook';
  eyebrow?: string;
  headline: string;
  highlightText?: string;
  subheadline?: string;
  accentTag?: string;
}

export interface StatCounterSceneData extends BaseScene {
  type: 'stat-counter' | 'stat';
  eyebrow?: string;
  value: string;
  numericTarget?: number;
  progressPercent?: number;
  progressStyle?: 'ring' | 'bar' | 'both';
  unit?: string;
  label: string;
  context?: string;
}

export interface BrollEditorialSceneData extends BaseScene {
  type: 'broll-editorial' | 'broll_text';
  media?: string;
  kicker?: string;
  headline: string;
  caption?: string;
  creditOrLocation?: string;
}

export interface UiFloatingCardSceneData extends BaseScene {
  type: 'ui-floating-card' | 'ui_card';
  eyebrow?: string;
  cardTitle: string;
  badge?: string;
  items: Array<{
    title: string;
    detail?: string;
    tag?: string;
    status?: 'active' | 'success' | 'pending' | 'info';
  }>;
}

export interface ComparisonZoneData {
  label: string;
  title: string;
  points: string[];
  metric?: string;
}

export interface SplitComparisonSceneData extends BaseScene {
  type: 'split-comparison';
  eyebrow?: string;
  headline?: string;
  before: ComparisonZoneData;
  after: ComparisonZoneData;
}

export interface ProcessTimelineSceneData extends BaseScene {
  type: 'process-timeline';
  eyebrow?: string;
  headline: string;
  steps: Array<{
    title: string;
    description?: string;
    badge?: string;
  }>;
}

export type BentoIconName =
  | 'shield'
  | 'bolt'
  | 'globe'
  | 'chart'
  | 'layers'
  | 'check'
  | 'sparkle'
  | 'clock';

export interface BentoFeaturesSceneData extends BaseScene {
  type: 'bento-features';
  eyebrow?: string;
  headline: string;
  layout?: '2x2' | '3-card';
  cards: Array<{
    title: string;
    description: string;
    icon?: BentoIconName;
    metric?: string;
    spanFull?: boolean;
  }>;
}

export interface QuoteSpotlightSceneData extends BaseScene {
  type: 'quote-spotlight';
  eyebrow?: string;
  quote: string;
  highlightPhrase?: string;
  author: string;
  role?: string;
  metricTag?: string;
}

export interface ChecklistVerdictSceneData extends BaseScene {
  type: 'checklist-verdict';
  eyebrow?: string;
  headline: string;
  verdictSummary?: string;
  items: Array<{
    text: string;
    verdict: 'check' | 'cross';
    note?: string;
  }>;
}

export interface CtaLockupSceneData extends BaseScene {
  type: 'cta-lockup' | 'cta';
  eyebrow?: string;
  headline: string;
  subheadline?: string;
  handleOrUrl: string;
  phoneOrSecondary?: string;
  note?: string;
}

export interface CustomSceneQaCheckpoint {
  id: string;
  atSecond: number;
  label?: string;
}

export interface CustomSceneData extends BaseScene {
  type: 'custom';
  component: string;
  chrome?: 'none' | 'studio';
  qaCheckpoints?: CustomSceneQaCheckpoint[];
  props?: Record<string, unknown>;
}

export interface SignatureWhisperWord {
  text: string;
  startSec: number;
  endSec: number;
  accent?: boolean;
}

export interface SignatureCaptionPhrase {
  id: string;
  startSec: number;
  endSec: number;
  words: SignatureWhisperWord[];
}

export interface StatutoryCountdownDiagramConfig {
  kind: 'statutory-countdown';
  totalDays?: number;
  dayPrefix?: string;
  terminalTag: string;
  sealStatusLabel: string;
  clockActiveLabel: string;
  footnote?: string;
}

export interface HorizonAlignmentTrack {
  label: string;
  sublabel?: string;
  baseRatio: number;
  bufferRatio: number;
  status: 'compliant' | 'truncated';
  verdictTag: string;
}

export interface HorizonAlignmentDiagramConfig {
  kind: 'horizon-alignment';
  baseSegmentLabel: string;
  bufferSegmentLabel: string;
  datumLabel: string;
  tracks: HorizonAlignmentTrack[];
  footnote?: string;
}

export type SignatureSwissDiagramConfig =
  | StatutoryCountdownDiagramConfig
  | HorizonAlignmentDiagramConfig;

export interface SignatureHookMiniDiagramConfig {
  kind: 'state-bridge' | 'threshold-cap';
  revealAtSec?: number;
  revealAtRatio?: number;
  originLabel: string;
  midLabel: string;
  terminalLabel: string;
  datumTag?: string;
  caption?: string;
}

export interface SignatureProtocolRow {
  text: string;
  detail?: string;
  verdict: 'check' | 'cross';
  tag?: string;
}

export type SignatureCurtainTransition = 'shutter' | 'curtain-vertical' | 'optical-defocus';
export type SignatureLegalEmblem = 'caliper-seal' | 'sovereign-shield';

export interface SignatureChapterSpec {
  id: string;
  chapterNumber: string;
  surface: 'dark' | 'paper';
  kind: 'hook-plate' | 'swiss-diagram' | 'protocol-plate' | 'closing-folio';
  startSec: number;
  endSec: number;
  tickIndex?: number;
  runningHead: string;
  transition?: SignatureCurtainTransition;
  eyebrow?: string;
  headline: string;
  highlightText?: string;
  subheadline?: string;
  monocleStrip?: string[];
  plate?: string;
  objectPosition?: string;
  panYOffset?: number;
  upperMeltStopPct?: number;
  lowerSolidStopPct?: number;
  lowerFadeStopPct?: number;
  warmDuskGlow?: boolean;
  miniDiagram?: SignatureHookMiniDiagramConfig;
  beatTimesSec?: number[];
  diagram?: SignatureSwissDiagramConfig;
  protocolItems?: SignatureProtocolRow[];
  legalEmblem?: SignatureLegalEmblem;
  ctaPrompt?: string;
  authorityLine?: string;
  handleOrUrl?: string;
  phoneOrSecondary?: string;
}

export interface SignatureHybridReelSceneData extends BaseScene {
  type: 'signature-hybrid-reel';
  reelCode?: string;
  totalChaptersLabel?: string;
  qaCheckpoints?: CustomSceneQaCheckpoint[];
  subBeatTimestampsSec?: number[];
  chapters: SignatureChapterSpec[];
  wordPhrases?: SignatureCaptionPhrase[];
  foley?: {
    enabled?: boolean;
    foleyDb?: number;
  };
}

export interface SignatureCoverSceneData extends BaseScene {
  type: 'signature-cover';
  reelCode?: string;
  seriesLabel?: string;
  surface?: 'dark' | 'paper';
  runningHead: string;
  eyebrow?: string;
  headline: string;
  highlightText?: string;
  monocleStrip?: string[];
  plate: string;
  objectPosition?: string;
  panYOffset?: number;
  upperMeltStopPct?: number;
  lowerSolidStopPct?: number;
  lowerFadeStopPct?: number;
  warmDuskGlow?: boolean;
  authorityLine?: string;
  handleOrUrl?: string;
  phoneOrSecondary?: string;
}

export type HookSceneData = HookKineticSceneData;
export type StatSceneData = StatCounterSceneData;
export type BrollTextSceneData = BrollEditorialSceneData;
export type UiCardSceneData = UiFloatingCardSceneData;
export type CtaSceneData = CtaLockupSceneData;

export type MotionScene =
  | HookKineticSceneData
  | StatCounterSceneData
  | BrollEditorialSceneData
  | UiFloatingCardSceneData
  | SplitComparisonSceneData
  | ProcessTimelineSceneData
  | BentoFeaturesSceneData
  | QuoteSpotlightSceneData
  | ChecklistVerdictSceneData
  | CtaLockupSceneData
  | CustomSceneData
  | SignatureHybridReelSceneData
  | SignatureCoverSceneData;

export interface MotionAudioConfig {
  bgm?: {
    src?: string;
    baseVolume?: number;
    duckingDb?: number;
    fadeInSec?: number;
    fadeOutSec?: number;
  };
  voiceover?: { src?: string };
}

export interface MotionReelCover {
  component: string;
  label?: string;
  props?: Record<string, unknown>;
}

export interface MotionBatchReelItem {
  id: string;
  code: string;
  slug: string;
  title?: string;
  theme?: 'dark' | 'light';
  themeVariant?: ThemeVariant;
  platforms?: Array<'instagram' | 'facebook' | 'linkedin' | 'tiktok'>;
  suggestedSlot?: string;
  caption?: string;
  cover?: MotionReelCover;
  transition?: SceneTransition;
  captions?: CaptionCue[];
  audio?: MotionAudioConfig;
  scenes: MotionScene[];
}

export interface MotionOrder {
  orderId: string;
  mode?: 'single-reel' | 'motion-batch';
  brand: string;
  division?: string;
  locale: LocaleCode;
  deliveryMonth?: string;
  batchCode?: string;
  rangeCode?: string;
  topicSlug?: string;
  fps?: 60;
  width?: 1080;
  height?: 1920;
  themeVariant?: ThemeVariant;
  theme?: 'dark' | 'light';
  title?: string;
  caption?: string;
  platforms?: Array<'instagram' | 'facebook' | 'linkedin' | 'tiktok'>;
  suggestedSlot?: string;
  cover?: MotionReelCover;
  transition?: SceneTransition;
  captions?: CaptionCue[];
  audio?: MotionAudioConfig;
  scenes?: MotionScene[];
  reels?: MotionBatchReelItem[];
}

export interface ResolvedBrandContact {
  domain?: string;
  whatsapp?: string;
}

export interface ResolvedMotionBrand {
  brandId: string;
  divisionId?: string;
  displayName: string;
  locale: LocaleCode;
  direction: Direction;
  officialName: string;
  tagline: string;
  logoDataUri: string;
  logoOnDarkDataUri: string;
  logoOnLightDataUri: string;
  logoIsFullLockup: boolean;
  latinFont: string;
  contact?: ResolvedBrandContact;
  palette: Palette;
  fonts: ScriptFontConfig;
  arabicLetterSpacing: '0px';
}

export interface SceneTimelineItem {
  index: number;
  scene: MotionScene;
  startFrame: number;
  durationInFrames: number;
  midpointFrame: number;
}

export interface ReelInputProps extends Record<string, unknown> {
  order: MotionOrder;
  brand: ResolvedMotionBrand;
}

export interface QaStillTile {
  index: number;
  id: string;
  type: string;
  midpointFrame: number;
  timestampSec: string;
  imageDataUri: string;
}

export interface QaGridProps extends Record<string, unknown> {
  orderId: string;
  brandId: string;
  divisionId?: string;
  locale: LocaleCode;
  direction: Direction;
  fps: number;
  width: number;
  height: number;
  tiles: QaStillTile[];
}

export const DEFAULT_FPS = 60;
export const DEFAULT_WIDTH = 1080;
export const DEFAULT_HEIGHT = 1920;

export function computeSceneTimeline(
  scenes: MotionScene[] = [],
  fps = DEFAULT_FPS
): { items: SceneTimelineItem[]; totalFrames: number } {
  let cursor = 0;
  const items: SceneTimelineItem[] = scenes.map((scene, idx) => {
    const seconds = scene.voiceover?.durationInSeconds ?? scene.durationInSeconds;
    const durationInFrames = Math.max(30, Math.round(seconds * fps));
    const startFrame = cursor;
    const midpointFrame = startFrame + Math.floor(durationInFrames / 2);
    cursor += durationInFrames;
    return {
      index: idx,
      scene,
      startFrame,
      durationInFrames,
      midpointFrame,
    };
  });

  return { items, totalFrames: Math.max(60, cursor) };
}

export interface ResolveMotionBrandLogos {
  primaryDataUri: string;
  onDarkDataUri?: string;
  onLightDataUri?: string;
  isFullLockup?: boolean;
  contact?: ResolvedBrandContact;
}

export function resolveMotionBrand(
  tokens: BrandTokens,
  locale: LocaleCode,
  logoInput: string | ResolveMotionBrandLogos,
  division?: string
): ResolvedMotionBrand {
  const baseGlossary = tokens.glossary[locale];
  if (!baseGlossary) {
    throw new Error(`Locale "${locale}" missing in brand "${tokens.brandId}" glossary`);
  }

  const div = division ? tokens.divisions?.[division] : undefined;
  if (division && !div) {
    throw new Error(`Division "${division}" missing in brand "${tokens.brandId}"`);
  }

  const divGlossary = div?.glossary?.[locale];
  const direction = divGlossary?.direction ?? baseGlossary.direction;
  const officialName = divGlossary?.officialName ?? baseGlossary.officialName;
  const tagline = divGlossary?.tagline ?? baseGlossary.tagline ?? '';
  const isArabic = scriptForLocale(locale) === 'arabic';
  const logos: ResolveMotionBrandLogos =
    typeof logoInput === 'string'
      ? { primaryDataUri: logoInput }
      : logoInput;

  return {
    brandId: tokens.brandId,
    divisionId: division,
    displayName: div?.displayName ?? tokens.displayName,
    locale,
    direction,
    officialName,
    tagline,
    logoDataUri: logos.primaryDataUri,
    logoOnDarkDataUri: logos.onDarkDataUri ?? logos.primaryDataUri,
    logoOnLightDataUri: logos.onLightDataUri ?? logos.primaryDataUri,
    logoIsFullLockup: Boolean(logos.isFullLockup),
    latinFont: tokens.typography.scripts.latin.heading || 'Plus Jakarta Sans',
    contact: logos.contact,
    palette: {
      ...tokens.palette,
      ...(div?.palette ?? {}),
    },
    fonts: isArabic ? tokens.typography.scripts.arabic : tokens.typography.scripts.latin,
    arabicLetterSpacing: tokens.typography.arabicLetterSpacing,
  };
}
