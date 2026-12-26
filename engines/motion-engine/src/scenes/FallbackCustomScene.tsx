import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { MotionTheme } from '../text-helpers.js';
import type { CustomSceneData, ResolvedMotionBrand } from '../types.js';

export const FallbackCustomScene: React.FC<{
  scene: CustomSceneData;
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ scene, theme }) => {
  return (
    <AbsoluteFill
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 84,
        backgroundColor: theme.bg,
      }}
    >
      <div
        style={{
          padding: 48,
          borderRadius: 28,
          backgroundColor: theme.surface,
          border: `1px solid ${theme.border}`,
          color: theme.ink,
          fontSize: 32,
        }}
      >
        Custom scene component: {scene.component}
      </div>
    </AbsoluteFill>
  );
};

export default FallbackCustomScene;
