/**
 * Golden-Middle Architecture (P26 / P32 Benchmark Standard)
 * Full-bleed 1080x1350 4:5 plate rendering (inset: 0, zero shrinking) paired with
 * airy 60px-64px @ 1.25 H1, 29px @ 1.54 Lead, and 70px-110px Golden Breathing Zone.
 */

export const GOLDEN_MIDDLE_METRICS = {
  canvasWidth: 1080,
  canvasHeight: 1350,
  mastheadBottomY: 136,
  h1StartY: 178,
  footerTopY: 1236,
  targetBlockBottomMin: 475,
  targetBlockBottomMax: 555,
  goldenBufferMin: 70,
  goldenBufferMax: 110,
  h1MinSize: 60,
  h1MaxSize: 65,
  h1LineHeight: 1.25,
  h1MaxWidth: 836,
  leadSize: 29,
  leadLineHeight: 1.54,
  leadMarginTop: 22,
  leadMaxWidth: 810,
  monocleMarginTop: 28,
  monoclePadY: 16,
  monocleSize: 25.5,
  monocleLineHeight: 1.4,
  interiorOccupancyMin: 0.68,
  interiorOccupancyMax: 0.74,
} as const;

export function buildGoldenMiddleCss(): string {
  return `
    /* Golden-Middle Full-Bleed 4:5 Plate Layer (100% x 100%, ZERO scale(<1) shrink) */
    .gm-plate-layer {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 1;
      pointer-events: none;
      overflow: hidden;
    }
    .gm-plate-layer--dark {
      background: #0A1628;
    }
    .gm-plate-layer--light {
      background: linear-gradient(135deg, #F6F3EB 0%, #EFEAE0 58%, #E8E1D3 100%);
    }
    .gm-plate-clip {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      -webkit-mask-image: linear-gradient(
        180deg,
        rgba(0, 0, 0, 0) 0%,
        rgba(0, 0, 0, 0) 28%,
        rgba(0, 0, 0, 0.58) 36%,
        rgba(0, 0, 0, 1) 43%,
        rgba(0, 0, 0, 1) 89%,
        rgba(0, 0, 0, 0) 97%
      );
      mask-image: linear-gradient(
        180deg,
        rgba(0, 0, 0, 0) 0%,
        rgba(0, 0, 0, 0) 28%,
        rgba(0, 0, 0, 0.58) 36%,
        rgba(0, 0, 0, 1) 43%,
        rgba(0, 0, 0, 1) 89%,
        rgba(0, 0, 0, 0) 97%
      );
    }
    .gm-plate-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center bottom;
      transform: translateY(var(--plate-offset-y, 0px));
      filter: none !important;
      display: block;
    }
    .gm-scrim-footer-dark {
      position: absolute;
      inset: 0;
      z-index: 2;
      background: linear-gradient(
        180deg,
        rgba(10, 22, 40, 0) 0%,
        rgba(10, 22, 40, 0) 84%,
        rgba(10, 22, 40, 0.80) 91%,
        rgba(10, 22, 40, 0.97) 98%,
        rgba(10, 22, 40, 1) 100%
      );
    }
    .gm-scrim-footer-light {
      position: absolute;
      inset: 0;
      z-index: 2;
      background: linear-gradient(
        180deg,
        rgba(239, 234, 224, 0) 0%,
        rgba(239, 234, 224, 0) 83%,
        rgba(240, 234, 222, 0.82) 90%,
        rgba(235, 228, 214, 0.97) 96%,
        rgba(232, 225, 211, 1) 100%
      );
    }

    /* Golden-Middle Upper Editorial Typography (No double left-padding) */
    .gm-upper-stage {
      position: relative;
      z-index: 5;
      margin-top: var(--gm-stage-mt, 42px);
      margin-bottom: auto;
      width: 100%;
      display: flex;
      flex-direction: column;
    }
    .gm-head-block {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }
    .gm-head-block--anchored-dark {
      border-right: 3px solid #E5C168;
      padding-right: 22px;
    }
    .gm-h1 {
      margin: 0;
      max-width: var(--gm-h1-max-w, 836px);
      font-family: var(--font-heading);
      font-size: var(--gm-h1-size, 62px);
      font-weight: 700;
      line-height: var(--gm-h1-lh, 1.25);
      text-wrap: balance;
    }
    .gm-lead {
      margin: var(--gm-lead-mt, 22px) 0 0 0;
      max-width: var(--gm-lead-max-w, 810px);
      font-size: var(--gm-lead-size, 29px);
      font-weight: 500;
      line-height: var(--gm-lead-lh, 1.54);
      text-wrap: pretty;
    }
    .gm-monocle-strip {
      margin-top: var(--gm-monocle-mt, 28px);
      padding: var(--gm-monocle-pad-y, 16px) 0;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 14px;
      width: 100%;
      font-family: var(--font-heading);
      font-size: var(--gm-monocle-size, 25.5px);
      font-weight: 600;
      line-height: var(--gm-monocle-lh, 1.4);
      white-space: nowrap;
    }
    .gm-interior-stage {
      position: relative;
      z-index: 5;
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 32px;
    }
    .gm-interior-h1 {
      margin: 0;
      max-width: 845px;
      font-family: var(--font-heading);
      font-size: 64px;
      font-weight: 700;
      line-height: 1.24;
      text-wrap: balance;
    }
  `;
}

export function renderGoldenPlateLayer(params: {
  mediaUrl: string;
  isLight: boolean;
  plateOffsetY?: number;
  extraClass?: string;
}): string {
  const { mediaUrl, isLight, plateOffsetY = 0, extraClass = '' } = params;
  const clampedOffset = Math.max(0, Math.min(120, Math.round(plateOffsetY)));
  const layerClass = isLight ? 'gm-plate-layer--light' : 'gm-plate-layer--dark';
  const scrimClass = isLight ? 'gm-scrim-footer-light' : 'gm-scrim-footer-dark';
  const cls = extraClass ? `gm-plate-layer ${layerClass} ${extraClass}` : `gm-plate-layer ${layerClass}`;

  return `
    <div class="${cls}" style="--plate-offset-y:${clampedOffset}px;" aria-hidden="true">
      <div class="gm-plate-clip">
        <img class="gm-plate-img" src="${mediaUrl}" alt="" />
      </div>
      <div class="${scrimClass}"></div>
    </div>
  `;
}
