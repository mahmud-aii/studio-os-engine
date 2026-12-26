import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender } from 'remotion';
import { ensureSharedFontsReady } from '@studio-os/shared-fonts';
import {
  ARCHIVAL_PAPER,
  CoDirector3DMonitorStage,
  DualCardBeforeAfterStage,
  EditorialMetaphorStage,
  IrisPortalTransition,
  MobileChatPullbackHook,
  MonochromeCollageStage,
  OpticalDefocusMorph,
  SOVEREIGN_NAVY,
  SplitComparisonSlider,
  type ResolvedMotionBrand,
} from '@motion-editorial';

/**
 * Sandbox-only preview for the Creative Grammar Bricks (Pack 1 + Pack 2).
 * Never touches production brand tokens: uses the template palette plus a
 * synthetic LTR brand stub purely to verify directional mirroring.
 */

const FontReadyGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [handle] = useState(() => delayRender('Loading shared-fonts in sandbox'));
  useEffect(() => {
    let active = true;
    ensureSharedFontsReady()
      .catch(() => undefined)
      .finally(() => {
        if (active) continueRender(handle);
      });
    return () => {
      active = false;
    };
  }, [handle]);
  return <>{children}</>;
};

const ACCENT = '#B8862F';

const LTR_STUB: ResolvedMotionBrand = {
  brandId: '_template',
  displayName: 'Sandbox LTR',
  locale: 'en',
  direction: 'ltr',
  officialName: 'Sandbox LTR',
  tagline: '',
  logoDataUri: '',
  palette: {
    primary: SOVEREIGN_NAVY,
    secondary: SOVEREIGN_NAVY,
    surface: ARCHIVAL_PAPER,
    background: ARCHIVAL_PAPER,
    ink: SOVEREIGN_NAVY,
    muted: '#6B7280',
    accent: '#2563EB',
    maxAccentRatio: 0.1,
  },
  fonts: { heading: 'Cairo', body: 'IBM Plex Sans Arabic', mono: 'JetBrains Mono' },
  arabicLetterSpacing: '0px',
} as unknown as ResolvedMotionBrand;

const OutgoingPlate: React.FC = () => (
  <AbsoluteFill style={{ background: SOVEREIGN_NAVY, alignItems: 'center', justifyContent: 'center' }}>
    <div dir="rtl" style={{ fontFamily: 'Cairo', fontWeight: 900, fontSize: 120, color: ARCHIVAL_PAPER, letterSpacing: '0px' }}>
      الفصل الأول
    </div>
  </AbsoluteFill>
);

const Collage: React.FC = () => (
  <MonochromeCollageStage
    headline="الهيبة تُبنى بصمت"
    deck="نظام تشغيل مؤسسي يعمل خلف الكواليس منذ 2019"
    accent="circle"
    accentColor={ACCENT}
  />
);

const Dossier: React.FC = () => <CoDirector3DMonitorStage variant="executive-dossier" accentColor={ACCENT} />;
const TechLtr: React.FC = () => (
  <CoDirector3DMonitorStage
    variant="tech-pipeline"
    brand={LTR_STUB}
    stageTitle="Director's Monitor"
    paneLabels={['Raw brief & audio', 'Wireframe & timeline', 'QA & compliance', 'Final preview']}
  />
);
const CollageArch: React.FC = () => (
  <MonochromeCollageStage headline="أرشيف السيادة" accent="arch" accentColor={ACCENT} issueLine="العدد 12 · 2027" />
);
const Paper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: ARCHIVAL_PAPER }}>{children}</AbsoluteFill>
);
const Split: React.FC = () => (
  <Paper>
    <SplitComparisonSlider accentColor={ACCENT} />
  </Paper>
);
const SplitLtr: React.FC = () => (
  <Paper>
    <SplitComparisonSlider
      brand={LTR_STUB}
      manualLabel="Manual · Chaos"
      automatedLabel="Audited · Automated"
      manualItems={['Scattered Excel files', 'WhatsApp approvals', '7 conflicting versions', 'Missed deadlines']}
      automatedItems={['Single source of truth', 'Auto-approval in 24h', 'Full audit trail', 'On-time alerts']}
    />
  </Paper>
);
const Iris: React.FC = () => (
  <AbsoluteFill>
    <OutgoingPlate />
    <IrisPortalTransition startFrame={14} focal={{ x: 540, y: 1180 }} accentColor={ACCENT}>
      <Collage />
    </IrisPortalTransition>
  </AbsoluteFill>
);
const Defocus: React.FC = () => (
  <OpticalDefocusMorph startFrame={20} outgoing={<OutgoingPlate />} incoming={<Collage />} />
);

// Pack 2: EditorialMetaphorStage (AR RTL + EN LTR across semantic surfaces)
const MetaphorCreamAr: React.FC = () => (
  <EditorialMetaphorStage
    surface="cream-trust"
    metaphorPreset="equilibrium-scale"
    headline="الوضوح المعماري يسبق السرعة"
    subLabel="معيار واحد متزن يختصر 80% من دورات المراجعة"
    accentColor={ACCENT}
  />
);

const MetaphorCharcoalAr: React.FC = () => (
  <EditorialMetaphorStage
    surface="charcoal-pivot"
    metaphorPreset="signal-prism"
    headline="توحيد الإشارة وسط الضجيج"
    subLabel="تحويل الطلبات المبعثرة إلى مسار قرار واحد موثّق"
    accentColor={ACCENT}
  />
);

const MetaphorAccentEn: React.FC = () => (
  <EditorialMetaphorStage
    brand={LTR_STUB}
    surface="accent-gated"
    allowAccentSurface
    accentSurfaceColor={SOVEREIGN_NAVY}
    accentColor="#D4AF37"
    metaphorPreset="sovereign-compass"
    headline="Precision before velocity"
    subLabel="One calibrated architecture replaces 12 disconnected tools"
  />
);

// Pack 2: MobileChatPullbackHook (AR RTL executive-inquiry + EN LTR saas-whatsapp-kanban)
const MobilePullbackExecAr: React.FC = () => (
  <MobileChatPullbackHook
    variant="executive-inquiry"
    accentColor={ACCENT}
  />
);

const MobilePullbackKanbanEn: React.FC = () => (
  <MobileChatPullbackHook
    variant="saas-whatsapp-kanban"
    brand={LTR_STUB}
    accentColor="#10B981"
  />
);

// Pack 2: DualCardBeforeAfterStage (AR RTL paper + EN LTR charcoal)
const DualBeforeAfterAr: React.FC = () => (
  <DualCardBeforeAfterStage
    surface="paper"
    accentColor={ACCENT}
  />
);

const DualBeforeAfterEn: React.FC = () => (
  <DualCardBeforeAfterStage
    brand={LTR_STUB}
    surface="charcoal"
    accentColor="#38BDF8"
  />
);

const COMPS: Array<{ id: string; component: React.FC; durationInFrames: number }> = [
  { id: 'CoDirectorDossier', component: Dossier, durationInFrames: 240 },
  { id: 'CoDirectorTechLtr', component: TechLtr, durationInFrames: 240 },
  { id: 'MonochromeCollage', component: Collage, durationInFrames: 120 },
  { id: 'MonochromeCollageArch', component: CollageArch, durationInFrames: 120 },
  { id: 'SplitComparison', component: Split, durationInFrames: 150 },
  { id: 'SplitComparisonLtr', component: SplitLtr, durationInFrames: 150 },
  { id: 'IrisPortal', component: Iris, durationInFrames: 90 },
  { id: 'OpticalDefocus', component: Defocus, durationInFrames: 60 },
  { id: 'EditorialMetaphorCreamAr', component: MetaphorCreamAr, durationInFrames: 120 },
  { id: 'EditorialMetaphorCharcoalAr', component: MetaphorCharcoalAr, durationInFrames: 120 },
  { id: 'EditorialMetaphorAccentEn', component: MetaphorAccentEn, durationInFrames: 120 },
  { id: 'MobilePullbackExecAr', component: MobilePullbackExecAr, durationInFrames: 330 },
  { id: 'MobilePullbackKanbanEn', component: MobilePullbackKanbanEn, durationInFrames: 330 },
  { id: 'DualCardBeforeAfterAr', component: DualBeforeAfterAr, durationInFrames: 150 },
  { id: 'DualCardBeforeAfterEn', component: DualBeforeAfterEn, durationInFrames: 150 },
];

export const CreativeBricksRoot: React.FC = () => (
  <>
    {COMPS.map(({ id, component: Comp, durationInFrames }) => (
      <Composition
        key={id}
        id={id}
        component={() => (
          <FontReadyGate>
            <Comp />
          </FontReadyGate>
        )}
        durationInFrames={durationInFrames}
        fps={60}
        width={1080}
        height={1920}
      />
    ))}
  </>
);
