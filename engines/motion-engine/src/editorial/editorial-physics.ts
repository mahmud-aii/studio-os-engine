import type { SpringConfig } from 'remotion';

/** Archival Magazine Signature inks (Zero Web UI). */
export const ARCHIVAL_PAPER = '#F5F1E6';
export const SOVEREIGN_NAVY = '#0F2442';

/** Institutional / Executive tier — zero jelly bounce. */
export const institutionalSpring: Pick<SpringConfig, 'stiffness' | 'damping' | 'mass'> = {
  stiffness: 210,
  damping: 24,
  mass: 0.88,
};

/** Product / SaaS / Creator tier — crisp tactile micro-bounce. */
export const appleUiSpring: Pick<SpringConfig, 'stiffness' | 'damping' | 'mass'> = {
  stiffness: 245,
  damping: 17,
  mass: 0.76,
};

export type EditorialPhysicsTier = 'institutional' | 'apple-ui';

export const EDITORIAL_SPRING_TIERS: Record<
  EditorialPhysicsTier,
  Pick<SpringConfig, 'stiffness' | 'damping' | 'mass'>
> = {
  institutional: institutionalSpring,
  'apple-ui': appleUiSpring,
};

export function resolveEditorialSpring(
  tier: EditorialPhysicsTier = 'institutional'
): Pick<SpringConfig, 'stiffness' | 'damping' | 'mass'> {
  return EDITORIAL_SPRING_TIERS[tier];
}

/**
 * Deterministic PRNG (mulberry32). Always call with a FIXED integer seed so
 * every render/still is pixel-identical. Never substitute Math.random().
 */
export function createSeededRandom(seed: number): () => number {
  let state = Math.trunc(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}
