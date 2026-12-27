import React from 'react';
import CustomOrderScene from '@active-custom-scene';
import {
  SignatureCoverPoster,
  SignatureHybridReelStage,
} from '../editorial/SignatureHybridReelStage.js';
import type { MotionTheme } from '../text-helpers.js';
import type { MotionScene, ResolvedMotionBrand } from '../types.js';
import { BentoFeaturesScene } from './BentoFeaturesScene.js';
import { BrollTextScene } from './BrollTextScene.js';
import { ChecklistVerdictScene } from './ChecklistVerdictScene.js';
import { CtaScene } from './CtaScene.js';
import { HookScene } from './HookScene.js';
import { ProcessTimelineScene } from './ProcessTimelineScene.js';
import { QuoteSpotlightScene } from './QuoteSpotlightScene.js';
import { SplitComparisonScene } from './SplitComparisonScene.js';
import { StatScene } from './StatScene.js';
import { UiCardScene } from './UiCardScene.js';

export function RenderScene({
  scene,
  brand,
  theme,
}: {
  scene: MotionScene;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}): React.ReactElement {
  switch (scene.type) {
    case 'hook-kinetic':
    case 'hook':
      return React.createElement(HookScene, { scene, brand, theme });
    case 'stat-counter':
    case 'stat':
      return React.createElement(StatScene, { scene, brand, theme });
    case 'broll-editorial':
    case 'broll_text':
      return React.createElement(BrollTextScene, { scene, brand, theme });
    case 'ui-floating-card':
    case 'ui_card':
      return React.createElement(UiCardScene, { scene, brand, theme });
    case 'split-comparison':
      return React.createElement(SplitComparisonScene, { scene, brand, theme });
    case 'process-timeline':
      return React.createElement(ProcessTimelineScene, { scene, brand, theme });
    case 'bento-features':
      return React.createElement(BentoFeaturesScene, { scene, brand, theme });
    case 'quote-spotlight':
      return React.createElement(QuoteSpotlightScene, { scene, brand, theme });
    case 'checklist-verdict':
      return React.createElement(ChecklistVerdictScene, { scene, brand, theme });
    case 'cta-lockup':
    case 'cta':
      return React.createElement(CtaScene, { scene, brand, theme });
    case 'signature-hybrid-reel':
      return React.createElement(SignatureHybridReelStage, { scene, brand });
    case 'signature-cover':
      return React.createElement(SignatureCoverPoster, { scene, brand });
    case 'custom': {
      const Comp = CustomOrderScene as React.ComponentType<{
        scene: typeof scene;
        brand: ResolvedMotionBrand;
        theme: MotionTheme;
      }>;
      return React.createElement(Comp, { scene, brand, theme });
    }
  }
}

