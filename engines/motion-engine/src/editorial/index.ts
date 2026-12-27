export { BidiText, type MotionTheme } from '../text-helpers.js';
export type {
  CustomSceneData,
  CustomSceneQaCheckpoint,
  MotionScene,
  ResolvedMotionBrand,
} from '../types.js';

export {
  hexToRgba,
  isEditorialVideoAsset,
  normalizeEditorialMediaPath,
  resolveEditorialFonts,
  resolveEditorialPalette,
  type EditorialResolvedFonts,
  type EditorialResolvedPalette,
} from './editorial-tokens.js';

export {
  DynamicSpeakerDock,
  SPEAKER_DOCK_RECTS,
  SPEAKER_SPRING_CONFIG,
  getSpeakerDockRect,
  type DynamicSpeakerDockProps,
  type SpeakerDockKeyframe,
  type SpeakerDockRect,
  type SpeakerDockState,
  type SpeakerFilterMode,
} from './DynamicSpeakerDock.js';

export {
  DirectionalGoboStage,
  GOBO_TEXT_SHADOW,
  TintedMonochromeBrollCard,
  type DirectionalGoboStageProps,
  type GoboChecklistStep,
  type GoboStageVariant,
  type TintedMonochromeBrollCardProps,
} from './DirectionalGoboStage.js';

export {
  MonochromePivot,
  computeMonochromeRamp,
  type MonochromePivotProps,
} from './MonochromePivot.js';

export {
  CircularSaaSStage,
  SmartZoomPan,
  type CircularSaaSStageProps,
  type SmartZoomKeyframe,
  type SmartZoomPanProps,
} from './CircularSaaSStage.js';

export {
  GLASS_SURFACE_STYLE,
  GlassArchPair,
  type GlassArchMode,
  type GlassArchPairProps,
} from './GlassArchPair.js';

export {
  FloatingEdgeGlassTab,
  type EdgeGlassTabStep,
  type FloatingEdgeGlassTabProps,
} from './FloatingEdgeGlassTab.js';

export {
  RadialChapterDial,
  type ChapterDialEntry,
  type RadialChapterDialProps,
  type RadialDialKeyframe,
} from './RadialChapterDial.js';

export {
  KashidaEditorialTitle,
  applyKashidaToHeadline,
  applySafeArabicKashida,
  type KashidaEditorialTitleProps,
} from './KashidaEditorialTitle.js';

export {
  DoubleExposureCut,
  computeDoubleExposureOpacity,
  type DoubleExposureCutProps,
} from './DoubleExposureCut.js';

export {
  ThreeTierCaptions,
  getActiveEditorialCue,
  isThesisRackFocusActive,
  type EditorialCaptionCue,
  type EditorialCaptionTier,
  type ThreeTierCaptionsProps,
} from './ThreeTierCaptions.js';

export {
  ARCHIVAL_PAPER,
  EDITORIAL_SPRING_TIERS,
  SOVEREIGN_NAVY,
  appleUiSpring,
  createSeededRandom,
  institutionalSpring,
  resolveEditorialSpring,
  type EditorialPhysicsTier,
} from './editorial-physics.js';

export {
  CoDirector3DMonitorStage,
  type CoDirector3DMonitorStageProps,
  type CoDirectorMonitorVariant,
} from './CoDirector3DMonitorStage.js';

export {
  MonochromeCollageStage,
  type ArchivalAccentPrimitive,
  type MonochromeCollageStageProps,
} from './MonochromeCollageStage.js';

export {
  SplitComparisonSlider,
  computeWipeReveal,
  type SplitComparisonSliderProps,
  type WipeKeyframe,
} from './SplitComparisonSlider.js';

export {
  IrisPortalTransition,
  OpticalDefocusMorph,
  computeDefocusState,
  computeIrisRadius,
  type DefocusState,
  type IrisPortalTransitionProps,
  type OpticalDefocusMorphProps,
} from './EditorialTransitions.js';

export {
  CHARCOAL_PIVOT,
  CREAM_TRUST,
  EDITORIAL_METAPHOR_KARAOKE_DISABLED,
  EditorialMetaphorStage,
  resolveMetaphorSurfaceTheme,
  type EditorialMetaphorBeat,
  type EditorialMetaphorPreset,
  type EditorialMetaphorStageProps,
  type EditorialMetaphorSurface,
  type EditorialMetaphorSurfaceTheme,
} from './EditorialMetaphorStage.js';

export {
  MobileChatPullbackHook,
  computePullbackCameraState,
  type MobileChatPullbackCameraState,
  type MobileChatPullbackHookProps,
  type MobileChatPullbackVariant,
} from './MobileChatPullbackHook.js';

export {
  DualCardBeforeAfterStage,
  buildSeededSketchCircle,
  buildSeededSketchHatch,
  buildSeededSketchLine,
  buildSeededSketchRect,
  computeAfterCardFlipState,
  type AfterCardFlipState,
  type DualCardBeforeAfterStageProps,
  type DualCardStageSurface,
} from './DualCardBeforeAfterStage.js';

export {
  CalibrationArc24,
  CenteredEditorialHeader,
  ClimaxClosingChapter,
  CurtainShutterWipe,
  HighlightedCaptionOverlay,
  IconCaliperAttorneySeal,
  IconSovereignLegalShield,
  SHUTTER_EASING,
  SHUTTER_WIPE_FRAMES,
  SeamlessEditorialPlate,
  SignatureCoverPoster,
  SignatureHybridReelStage,
  foleyDbGain,
  resolveContinuous24Tick,
  type SignatureSurfaceMode,
} from './SignatureHybridReelStage.js';
