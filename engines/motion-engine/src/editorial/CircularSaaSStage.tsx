import React from 'react';
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  isEditorialVideoAsset,
  normalizeEditorialMediaPath,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';

export interface SmartZoomKeyframe {
  atFrame: number;
  zoom: number;
  focusX?: number;
  focusY?: number;
  translateX?: number;
  translateY?: number;
}

export interface SmartZoomPanProps {
  zoom?: number;
  focusX?: number;
  focusY?: number;
  translateX?: number;
  translateY?: number;
  keyframes?: SmartZoomKeyframe[];
  viewportWidth?: number;
  viewportHeight?: number;
  children: React.ReactNode;
}

export const SmartZoomPan: React.FC<SmartZoomPanProps> = ({
  zoom = 1.65,
  focusX = 0.5,
  focusY = 0.45,
  translateX,
  translateY,
  keyframes,
  viewportWidth = 1080,
  viewportHeight = 1440,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const clampZoom = (val: number) => Math.min(2.1, Math.max(1.4, val));

  const sortedKeyframes: SmartZoomKeyframe[] =
    keyframes && keyframes.length > 0
      ? [...keyframes].sort((a, b) => a.atFrame - b.atFrame)
      : [{ atFrame: 0, zoom, focusX, focusY, translateX, translateY }];

  const resolveTranslation = (
    z: number,
    fx: number,
    fy: number,
    txOverride?: number,
    tyOverride?: number
  ) => {
    const maxTx = ((z - 1) * viewportWidth) / 2;
    const maxTy = ((z - 1) * viewportHeight) / 2;
    const rawTx =
      typeof txOverride === 'number' ? txOverride : (0.5 - fx) * viewportWidth * z;
    const rawTy =
      typeof tyOverride === 'number' ? tyOverride : (0.5 - fy) * viewportHeight * z;
    return {
      tx: Math.min(maxTx, Math.max(-maxTx, rawTx)),
      ty: Math.min(maxTy, Math.max(-maxTy, rawTy)),
    };
  };

  const first = sortedKeyframes[0];
  let curZoom = clampZoom(first.zoom);
  const firstT = resolveTranslation(
    curZoom,
    first.focusX ?? focusX,
    first.focusY ?? focusY,
    first.translateX,
    first.translateY
  );
  let curTx = firstT.tx;
  let curTy = firstT.ty;

  for (let i = 1; i < sortedKeyframes.length; i++) {
    const kf = sortedKeyframes[i];
    if (frame < kf.atFrame) break;

    const p = spring({
      fps,
      frame: frame - kf.atFrame,
      config: { stiffness: 155, damping: 24, mass: 0.95 },
    });
    const targetZoom = clampZoom(kf.zoom);
    const targetT = resolveTranslation(
      targetZoom,
      kf.focusX ?? focusX,
      kf.focusY ?? focusY,
      kf.translateX,
      kf.translateY
    );
    curZoom = interpolate(p, [0, 1], [curZoom, targetZoom]);
    curTx = interpolate(p, [0, 1], [curTx, targetT.tx]);
    curTy = interpolate(p, [0, 1], [curTy, targetT.ty]);
  }

  return (
    <div
      style={{
        width: viewportWidth,
        height: viewportHeight,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: viewportWidth,
          height: viewportHeight,
          transformOrigin: 'center center',
          transform: `translate3d(${curTx.toFixed(2)}px, ${curTy.toFixed(2)}px, 0) scale(${curZoom.toFixed(4)})`,
        }}
      >
        {children}
      </div>
    </div>
  );
};

const SyntheticSaasShowcase: React.FC<{
  brand?: ResolvedMotionBrand;
  accentColor?: string;
}> = ({ brand, accentColor }) => {
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);

  return (
    <div
      dir={palette.direction}
      style={{
        width: 1080,
        height: 1440,
        backgroundColor: '#0A1517',
        color: '#F8FAFC',
        padding: '150px 184px 80px 184px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
        fontFamily: fonts.body,
      }}
    >
      {/* Top SaaS Window Chrome */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '18px 24px',
          borderRadius: 18,
          backgroundColor: '#102124',
          border: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 16,
              height: 16,
              borderRadius: 99,
              backgroundColor: palette.accent,
            }}
          />
          <span
            style={{
              fontFamily: fonts.heading,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: fonts.letterSpacing,
            }}
          >
            <BidiText text="لوحة المتابعة الذكية" direction={palette.direction} />
          </span>
        </div>
        <span
          style={{
            fontFamily: fonts.mono,
            fontSize: 15,
            color: palette.accent,
            direction: 'ltr',
            padding: '6px 14px',
            borderRadius: 999,
            backgroundColor: hexToRgba(palette.accent, 0.14),
          }}
        >
          LIVE · +98.4%
        </span>
      </div>

      {/* KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18 }}>
        {[
          { label: 'محادثات نشطة', value: '1,248', delta: '+24%' },
          { label: 'سرعة الاستجابة', value: '1.8s', delta: '-62%' },
          { label: 'تحويلات مؤكدة', value: '342', delta: '+19%' },
        ].map((kpi, idx) => (
          <div
            key={idx}
            style={{
              padding: '20px 22px',
              borderRadius: 18,
              backgroundColor: idx === 0 ? hexToRgba(palette.accent, 0.14) : '#0F1D20',
              border:
                idx === 0
                  ? `1.5px solid ${hexToRgba(palette.accent, 0.55)}`
                  : '1px solid rgba(255,255,255,0.09)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span
              style={{
                fontSize: 16,
                color: '#94A3B8',
                letterSpacing: fonts.letterSpacing,
              }}
            >
              <BidiText text={kpi.label} direction={palette.direction} />
            </span>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                direction: 'ltr',
              }}
            >
              <strong
                style={{
                  fontFamily: fonts.mono,
                  fontSize: 32,
                  fontWeight: 800,
                  color: '#FFFFFF',
                }}
              >
                {kpi.value}
              </strong>
              <span
                style={{
                  fontFamily: fonts.mono,
                  fontSize: 15,
                  fontWeight: 700,
                  color: palette.accent,
                }}
              >
                {kpi.delta}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Kanban Pipeline Columns */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18, flex: 1 }}>
        {[
          {
            colTitle: 'طلبات جديدة',
            count: '18',
            cards: [
              { title: 'مجموعة النور التجارية', tag: 'واتساب فوري', time: '09:42' },
              { title: 'شركة المدار العقارية', tag: 'رد تلقائي AI', time: '09:45' },
              { title: 'عيادة الرعاية الحديثة', tag: 'تأكيد حجز', time: '09:51' },
            ],
          },
          {
            colTitle: 'قيد المتابعة',
            count: '11',
            cards: [
              { title: 'أكاديمية المستقبل', tag: 'عرض سعر', time: '09:18' },
              { title: 'مكتب الأفق للاستشارات', tag: 'مستشار متاح', time: '09:27' },
              { title: 'متجر الريادة الإلكتروني', tag: 'دفع إلكتروني', time: '09:34' },
            ],
          },
          {
            colTitle: 'تم الإغلاق',
            count: '46',
            cards: [
              { title: 'مؤسسة البنيان الذكي', tag: 'اشتراك سنوي', time: '08:50' },
              { title: 'شركة الرواد اللوجستية', tag: 'باقة الأعمال', time: '09:05' },
              { title: 'مركز الثقة للتدريب', tag: 'مفعّل الآن', time: '09:12' },
            ],
          },
        ].map((col, colIdx) => (
          <div
            key={colIdx}
            style={{
              borderRadius: 20,
              backgroundColor: '#0E1B1E',
              border: '1px solid rgba(255,255,255,0.08)',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 10,
                borderBottom: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <span
                style={{
                  fontFamily: fonts.heading,
                  fontSize: 19,
                  fontWeight: 700,
                  letterSpacing: fonts.letterSpacing,
                }}
              >
                <BidiText text={col.colTitle} direction={palette.direction} />
              </span>
              <span
                style={{
                  fontFamily: fonts.mono,
                  fontSize: 14,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 99,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  color: palette.accent,
                  direction: 'ltr',
                }}
              >
                {col.count}
              </span>
            </div>

            {col.cards.map((card, cardIdx) => (
              <div
                key={cardIdx}
                style={{
                  padding: 16,
                  borderRadius: 16,
                  backgroundColor:
                    colIdx === 0 && cardIdx === 0
                      ? hexToRgba(palette.primary, 0.45)
                      : '#142529',
                  border:
                    colIdx === 0 && cardIdx === 0
                      ? `1.5px solid ${palette.accent}`
                      : '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <span
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: 18,
                    fontWeight: 700,
                    color: '#F8FAFC',
                    letterSpacing: fonts.letterSpacing,
                  }}
                >
                  <BidiText text={card.title} direction={palette.direction} />
                </span>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: palette.accent,
                      padding: '4px 10px',
                      borderRadius: 8,
                      backgroundColor: hexToRgba(palette.accent, 0.14),
                      letterSpacing: fonts.letterSpacing,
                    }}
                  >
                    <BidiText text={card.tag} direction={palette.direction} />
                  </span>
                  <span
                    style={{
                      fontFamily: fonts.mono,
                      fontSize: 13,
                      color: '#94A3B8',
                      direction: 'ltr',
                    }}
                  >
                    {card.time}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export interface CircularSaaSStageProps {
  featureIndex: string;
  title: string;
  subtitle: string;
  mediaSrc?: string;
  zoom?: number;
  focusX?: number;
  focusY?: number;
  translateX?: number;
  translateY?: number;
  zoomKeyframes?: SmartZoomKeyframe[];
  pipMirrorLeft?: boolean;
  hasPipCircle?: boolean;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  startFrame?: number;
  zIndex?: number;
  children?: React.ReactNode;
}

export const CircularSaaSStage: React.FC<CircularSaaSStageProps> = ({
  featureIndex,
  title,
  subtitle,
  mediaSrc,
  zoom = 1.68,
  focusX = 0.56,
  focusY = 0.34,
  translateX,
  translateY,
  zoomKeyframes,
  pipMirrorLeft = false,
  hasPipCircle = true,
  brand,
  accentColor,
  startFrame = 0,
  zIndex = 2,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);

  const bannerEnter = spring({
    fps,
    frame: Math.max(0, frame - startFrame),
    config: { stiffness: 190, damping: 24, mass: 0.88 },
  });

  const normalized = mediaSrc ? normalizeEditorialMediaPath(mediaSrc) : undefined;
  const resolvedAccent = accentColor ?? palette.accent;

  // PIP_BOTTOM_CIRCLE occupies x: 724..1012 (default) or x: 68..356 (mirrorLeft)
  const bannerPadding = !hasPipCircle
    ? '56px 68px 60px 68px'
    : pipMirrorLeft
      ? '56px 68px 60px 392px'
      : '56px 392px 60px 68px';

  return (
    <AbsoluteFill
      data-editorial-stage="circular-saas"
      style={{
        backgroundColor: '#071315',
        overflow: 'hidden',
        zIndex,
      }}
    >
      {/* Upper 75% (0..1440px) SmartZoomPan UI viewport */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: 1080,
          height: 1440,
          overflow: 'hidden',
        }}
      >
        <SmartZoomPan
          zoom={zoom}
          focusX={focusX}
          focusY={focusY}
          translateX={translateX}
          translateY={translateY}
          keyframes={zoomKeyframes}
          viewportWidth={1080}
          viewportHeight={1440}
        >
          {normalized ? (
            isEditorialVideoAsset(normalized) ? (
              <OffthreadVideo
                src={staticFile(normalized)}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <Img
                src={staticFile(normalized)}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )
          ) : (
            children ?? <SyntheticSaasShowcase brand={brand} accentColor={resolvedAccent} />
          )}
        </SmartZoomPan>

        {/* Subtle bottom edge vignette leading into feature banner */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 120,
            background: 'linear-gradient(180deg, rgba(7,19,21,0) 0%, rgba(7,19,21,0.7) 100%)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Lower 25% (1440..1920px) brand-gradient feature banner clear of PIP_BOTTOM_CIRCLE */}
      <div
        dir={palette.direction}
        style={{
          position: 'absolute',
          top: 1440,
          left: 0,
          width: 1080,
          height: 480,
          boxSizing: 'border-box',
          padding: bannerPadding,
          background: `linear-gradient(135deg, ${palette.primary} 0%, ${palette.secondary} 58%, ${palette.background} 100%)`,
          borderTop: '2px solid rgba(255, 255, 255, 0.28)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 18,
          opacity: bannerEnter,
          transform: `translateY(${interpolate(bannerEnter, [0, 1], [24, 0])}px)`,
        }}
      >
        {/* Subtle ambient accent glow inside banner */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 20% 25%, ${hexToRgba(resolvedAccent, 0.22)} 0%, transparent 58%)`,
            pointerEvents: 'none',
          }}
        />

        <div
          style={{
            position: 'relative',
            alignSelf: 'flex-start',
            padding: '8px 18px',
            borderRadius: 999,
            backgroundColor: hexToRgba(resolvedAccent, 0.18),
            border: `1.5px solid ${hexToRgba(resolvedAccent, 0.6)}`,
            fontFamily: fonts.mono,
            fontSize: 20,
            fontWeight: 700,
            color: resolvedAccent,
            direction: 'ltr',
          }}
        >
          {featureIndex}
        </div>

        <h2
          style={{
            position: 'relative',
            margin: 0,
            fontFamily: fonts.cairoDisplay,
            fontSize: 48,
            fontWeight: 800,
            lineHeight: 1.25,
            color: '#FFFFFF',
            letterSpacing: fonts.letterSpacing,
          }}
        >
          <BidiText text={title} direction={palette.direction} />
        </h2>

        <p
          style={{
            position: 'relative',
            margin: 0,
            fontFamily: fonts.body,
            fontSize: 27,
            fontWeight: 500,
            lineHeight: 1.48,
            color: 'rgba(248, 250, 252, 0.86)',
            letterSpacing: fonts.letterSpacing,
          }}
        >
          <BidiText text={subtitle} direction={palette.direction} />
        </p>
      </div>
    </AbsoluteFill>
  );
};
