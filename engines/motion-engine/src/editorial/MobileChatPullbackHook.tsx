import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { Direction, ResolvedMotionBrand } from '../types.js';
import {
  ARCHIVAL_PAPER,
  SOVEREIGN_NAVY,
  createSeededRandom,
  lerp,
  resolveEditorialSpring,
  type EditorialPhysicsTier,
} from './editorial-physics.js';
import {
  hexToRgba,
  resolveEditorialFonts,
  resolveEditorialPalette,
  type EditorialResolvedFonts,
} from './editorial-tokens.js';

/**
 * MobileChatPullbackHook (خطاف السحب ثلاثي الأبعاد من المحادثة)
 * Holds full-bleed (0.0s–3.5s) inside a focal client inquiry / hero message card,
 * then executes a smooth 1400px 3D perspective camera pullback revealing the card
 * sits inside a realistic messaging / WhatsApp thread on a tilted smartphone frame.
 */

export type MobileChatPullbackVariant =
  | 'executive-inquiry'
  | 'saas-whatsapp-kanban';

export interface MobileChatPullbackCameraState {
  pullProgress: number;
  cameraScale: number;
  cameraTx: number;
  cameraTy: number;
  tiltXDeg: number;
  tiltYDeg: number;
  tiltZDeg: number;
  isFullBleedPhase: boolean;
}

export interface MobileChatPullbackHookProps {
  variant?: MobileChatPullbackVariant;
  /** Defaults: executive-inquiry -> institutional, saas-whatsapp-kanban -> apple-ui. */
  physics?: EditorialPhysicsTier;
  startFrame?: number;
  /** Seconds held full-bleed inside the hero inquiry card before 3D pullback (default 3.5s). */
  pullbackStartSecond?: number;
  /** Optional explicit frame override for pullback start (overrides pullbackStartSecond). */
  pullbackStartFrame?: number;
  pullbackDurationInFrames?: number;
  /** Focal hero client inquiry text shown full-bleed first, then inside the thread. */
  inquiryText?: string;
  senderName?: string;
  senderBadge?: string;
  timestamp?: string;
  attachmentOrTicketLabel?: string;
  kanbanStages?: [string, string, string];
  threadTitle?: string;
  threadSubtitle?: string;
  priorMessageText?: string;
  replyMessageText?: string;
  replyMetricBadge?: string;
  stageKicker?: string;
  stageCaption?: string;
  /** Fixed integer seed for deterministic audio/signal bars & wallpaper micro-pattern. */
  seed?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

const CANVAS_W = 1080;
const CANVAS_H = 1920;

// Smartphone inner screen dimensions: 756x1344 hero viewport scales by exact 10/7 -> 1080x1920
const PHONE_W = 756;
const PHONE_H = 1512;
const PHONE_LEFT = (CANVAS_W - PHONE_W) / 2; // 162
const PHONE_TOP = 244;
const BEZEL = 18;
const HERO_FULL_BLEED_TOP = 84;
const HERO_FULL_BLEED_H = 1344; // 756 / 1344 === 1080 / 1920 (exact 9:16)
const FULL_BLEED_SCALE = CANVAS_W / PHONE_W; // 10 / 7 = 1.4285714

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export function computePullbackCameraState(params: {
  frame: number;
  fps: number;
  startFrame?: number;
  pullbackStartFrame: number;
  pullbackDurationInFrames?: number;
  direction?: Direction;
  physics: EditorialPhysicsTier;
}): MobileChatPullbackCameraState {
  const {
    frame,
    fps,
    startFrame = 0,
    pullbackStartFrame,
    pullbackDurationInFrames = 64,
    direction = 'rtl',
    physics,
  } = params;

  const local = frame - startFrame;
  const dirSign = direction === 'rtl' ? -1 : 1;
  const isFullBleedPhase = local < pullbackStartFrame;

  const pullProgress = isFullBleedPhase
    ? 0
    : spring({
        frame: local - pullbackStartFrame,
        fps,
        config: resolveEditorialSpring(physics),
        durationInFrames: Math.max(1, pullbackDurationInFrames),
      });

  const heroCenterCanvasX = PHONE_LEFT + PHONE_W / 2; // 540
  const heroCenterCanvasY = PHONE_TOP + HERO_FULL_BLEED_TOP + HERO_FULL_BLEED_H / 2; // 1000

  const cameraScale = lerp(FULL_BLEED_SCALE, 1, pullProgress);
  const focalX = heroCenterCanvasX;
  const focalY = lerp(heroCenterCanvasY, CANVAS_H / 2, pullProgress);

  const cameraTx = CANVAS_W / 2 - cameraScale * focalX;
  const cameraTy = CANVAS_H / 2 - cameraScale * focalY;

  return {
    pullProgress,
    cameraScale,
    cameraTx,
    cameraTy,
    tiltXDeg: 8.2 * pullProgress,
    tiltYDeg: -14 * dirSign * pullProgress,
    tiltZDeg: 1.5 * dirSign * pullProgress,
    isFullBleedPhase,
  };
}

interface VariantCopyDefaults {
  senderName: string;
  senderBadge: string;
  inquiryText: string;
  attachmentOrTicketLabel: string;
  kanbanStages: [string, string, string];
  threadTitle: string;
  threadSubtitle: string;
  priorMessageText: string;
  replyMessageText: string;
  replyMetricBadge: string;
  stageKicker: string;
  stageCaption: string;
}

function resolveDefaultCopy(
  variant: MobileChatPullbackVariant,
  direction: Direction
): VariantCopyDefaults {
  const isRtl = direction === 'rtl';
  if (variant === 'saas-whatsapp-kanban') {
    return isRtl
      ? {
          senderName: 'عميل مؤسسي · خط الأعمال',
          senderBadge: 'WhatsApp API · وارد',
          inquiryText:
            'نحتاج ربط طلبات العملاء بلوحة المتابعة تلقائياً دون إدخال يدوي أو تأخير في الرد.',
          attachmentOrTicketLabel: 'تذكرة #4821 · توجيه فوري',
          kanbanStages: ['وارد جديد', 'تأهيل تلقائي', 'مُسند للفريق'],
          threadTitle: 'مركز محادثات الأعمال',
          threadSubtitle: 'متصل الآن · أتمتة WhatsApp + Kanban',
          priorMessageText: 'مرحباً، كيف نساعد فريقكم في تسريع دورة الاستجابة اليوم؟',
          replyMessageText:
            'تم فتح البطاقة #4821 وإسنادها لمسار التنفيذ خلال 18 ثانية مع إشعار فوري.',
          replyMetricBadge: 'SLA < 30s · نشط',
          stageKicker: 'WHATSAPP THREAD -> LIVE KANBAN PIPELINE',
          stageCaption: 'كل رسالة عميل تتحول فوراً إلى بطاقة تنفيذ مُتابَعة',
        }
      : {
          senderName: 'Enterprise Lead · Operations',
          senderBadge: 'WhatsApp API · Inbound',
          inquiryText:
            'We need every client inquiry routed into our live Kanban board automatically with zero manual copy-paste.',
          attachmentOrTicketLabel: 'Ticket #4821 · Instant Routing',
          kanbanStages: ['Inbound', 'Auto-Qualified', 'Assigned'],
          threadTitle: 'Workspace Business Hub',
          threadSubtitle: 'Online · WhatsApp + Kanban Sync',
          priorMessageText: 'Welcome! Share your workflow requirements to start instant routing.',
          replyMessageText:
            'Card #4821 created, tagged, and assigned to Delivery Ops in 18s with full SLA tracking.',
          replyMetricBadge: 'SLA < 30s · Synced',
          stageKicker: 'WHATSAPP THREAD -> LIVE KANBAN PIPELINE',
          stageCaption: 'Every inbound message becomes a tracked execution card',
        };
  }

  return isRtl
    ? {
        senderName: 'مكتب الإدارة التنفيذية',
        senderBadge: 'VIP · استفسار استراتيجي',
        inquiryText:
          'هل يمكننا إعادة هيكلة التقارير التشغيلية وعقود الامتثال قبل إغلاق الربع القادم؟',
        attachmentOrTicketLabel: 'موجز الهيكلة التنفيذية · 2.4 MB',
        kanbanStages: ['استلام الملف', 'مراجعة قانونية', 'اعتماد نهائي'],
        threadTitle: 'القناة الاستشارية المباشرة',
        threadSubtitle: 'موثّق · استجابة تنفيذية مباشرة',
        priorMessageText: 'تم تفعيل غرفة المراجعة الخاصة لاستقبال ملفات الربع القادم.',
        replyMessageText:
          'تم استلام الموجز وجدولة جلسة التدقيق التنفيذية مع مسودة خارطة الطريق خلال 24 ساعة.',
        replyMetricBadge: 'معتمد · خلال 24h',
        stageKicker: 'EXECUTIVE CLIENT INQUIRY · DIRECT ADVISORY',
        stageCaption: 'من سؤال العميل الأول إلى خطة تنفيذ موثّقة',
      }
    : {
        senderName: 'Office of the Managing Partner',
        senderBadge: 'VIP · Executive Inquiry',
        inquiryText:
          'Can we restructure our quarterly compliance dossier and operating reports ahead of next month’s board close?',
        attachmentOrTicketLabel: 'Executive_Restructure_Brief.pdf · 2.4 MB',
        kanbanStages: ['Brief Logged', 'Audit Review', 'Board Ready'],
        threadTitle: 'Executive Advisory Desk',
        threadSubtitle: 'Verified · Direct Partner Channel',
        priorMessageText: 'Private review channel active for Q4 executive filings.',
        replyMessageText:
          'Brief logged. Audit review scheduled with a complete implementation roadmap ready within 24h.',
        replyMetricBadge: 'Confirmed · 24h SLA',
        stageKicker: 'EXECUTIVE CLIENT INQUIRY · DIRECT ADVISORY',
        stageCaption: 'From first client inquiry to an audited execution roadmap',
      };
}

interface ThreadPalette {
  stageBg: string;
  stageGlow: string;
  bezelOuter: string;
  bezelRim: string;
  chatWallpaper: string;
  headerBg: string;
  headerInk: string;
  headerSub: string;
  heroCardBg: string;
  heroCardInk: string;
  heroCardMuted: string;
  heroCardBorder: string;
  heroStripBg: string;
  priorBubbleBg: string;
  priorBubbleInk: string;
  replyBubbleBg: string;
  replyBubbleInk: string;
  composerBg: string;
  accent: string;
  tickColor: string;
}

function resolveThreadPalette(
  variant: MobileChatPullbackVariant,
  accentOverride: string | undefined,
  fallbackAccent: string
): ThreadPalette {
  if (variant === 'saas-whatsapp-kanban') {
    const accent = accentOverride ?? '#10B981';
    return {
      stageBg: '#071311',
      stageGlow: hexToRgba(accent, 0.22),
      bezelOuter: '#172126',
      bezelRim: 'rgba(255, 255, 255, 0.22)',
      chatWallpaper: '#0B141A',
      headerBg: '#1F2C34',
      headerInk: '#E9EDEF',
      headerSub: '#25D366',
      heroCardBg: '#F6FAF8',
      heroCardInk: '#0D1F1A',
      heroCardMuted: 'rgba(13, 31, 26, 0.62)',
      heroCardBorder: hexToRgba(accent, 0.34),
      heroStripBg: hexToRgba(accent, 0.11),
      priorBubbleBg: '#1F2C34',
      priorBubbleInk: '#D9E2E6',
      replyBubbleBg: '#005C4B',
      replyBubbleInk: '#F0FDF9',
      composerBg: '#1F2C34',
      accent,
      tickColor: '#53BDEB',
    };
  }

  const accent = accentOverride ?? fallbackAccent;
  return {
    stageBg: '#0B1017',
    stageGlow: hexToRgba(accent, 0.18),
    bezelOuter: '#1B2432',
    bezelRim: 'rgba(245, 241, 230, 0.24)',
    chatWallpaper: '#101722',
    headerBg: '#16202E',
    headerInk: ARCHIVAL_PAPER,
    headerSub: hexToRgba(ARCHIVAL_PAPER, 0.64),
    heroCardBg: ARCHIVAL_PAPER,
    heroCardInk: SOVEREIGN_NAVY,
    heroCardMuted: hexToRgba(SOVEREIGN_NAVY, 0.62),
    heroCardBorder: hexToRgba(SOVEREIGN_NAVY, 0.16),
    heroStripBg: hexToRgba(SOVEREIGN_NAVY, 0.06),
    priorBubbleBg: '#1A2636',
    priorBubbleInk: hexToRgba(ARCHIVAL_PAPER, 0.88),
    replyBubbleBg: SOVEREIGN_NAVY,
    replyBubbleInk: ARCHIVAL_PAPER,
    composerBg: '#16202E',
    accent,
    tickColor: accent,
  };
}

const DoubleCheckTicks: React.FC<{ color: string }> = ({ color }) => (
  <svg width={24} height={16} viewBox="0 0 24 16" style={{ flexShrink: 0 }}>
    <path
      d="M2 8.5 L6.2 12.5 L14.5 3.5"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 8.5 L12.7 12.5 L21.5 3.5"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const HeroAttachmentOrKanban: React.FC<{
  variant: MobileChatPullbackVariant;
  label: string;
  stages: [string, string, string];
  colors: ThreadPalette;
  fonts: EditorialResolvedFonts;
  direction: Direction;
  localFrame: number;
  compactT: number;
  seed: number;
}> = ({
  variant,
  label,
  stages,
  colors,
  fonts,
  direction,
  localFrame,
  compactT,
  seed,
}) => {
  const rand = createSeededRandom(seed ^ 0x3391);
  const bars = Array.from({ length: 20 }, () => 0.3 + rand() * 0.7);

  if (variant === 'saas-whatsapp-kanban') {
    const activeStageIdx = localFrame < 50 ? 0 : localFrame < 110 ? 1 : 2;
    return (
      <div
        style={{
          padding: `${lerp(24, 16, compactT).toFixed(1)}px ${lerp(28, 18, compactT).toFixed(1)}px`,
          borderRadius: lerp(22, 16, compactT),
          backgroundColor: colors.heroStripBg,
          border: `1px solid ${colors.heroCardBorder}`,
          display: 'flex',
          flexDirection: 'column',
          gap: lerp(18, 12, compactT),
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span
            style={{
              fontFamily: fonts.heading,
              fontSize: lerp(24, 18, compactT),
              fontWeight: 700,
              color: colors.heroCardInk,
              letterSpacing: fonts.letterSpacing,
            }}
          >
            <BidiText text={label} direction={direction} />
          </span>
          <bdi
            dir="ltr"
            style={{
              fontFamily: fonts.mono,
              fontSize: lerp(19, 14, compactT),
              fontWeight: 700,
              color: colors.accent,
              letterSpacing: '0px',
            }}
          >
            SYNC · LIVE
          </bdi>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {stages.map((stage, idx) => {
            const reached = idx <= activeStageIdx;
            const isCurrent = idx === activeStageIdx;
            return (
              <div
                key={`kanban-${idx}`}
                style={{
                  flex: 1,
                  padding: `${lerp(12, 8, compactT).toFixed(1)}px 10px`,
                  borderRadius: 10,
                  backgroundColor: isCurrent
                    ? colors.accent
                    : reached
                      ? hexToRgba(colors.accent, 0.18)
                      : 'rgba(255, 255, 255, 0.7)',
                  border: `1px solid ${reached ? colors.accent : 'rgba(0,0,0,0.1)'}`,
                  textAlign: 'center',
                  fontFamily: fonts.heading,
                  fontSize: lerp(20, 15, compactT),
                  fontWeight: 700,
                  color: isCurrent ? '#FFFFFF' : colors.heroCardInk,
                  letterSpacing: fonts.letterSpacing,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                <BidiText text={stage} direction={direction} />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Executive dossier brief row + deterministic signal bars
  return (
    <div
      style={{
        padding: `${lerp(24, 15, compactT).toFixed(1)}px ${lerp(28, 18, compactT).toFixed(1)}px`,
        borderRadius: lerp(20, 14, compactT),
        backgroundColor: colors.heroStripBg,
        border: `1px solid ${colors.heroCardBorder}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
        <div
          style={{
            width: lerp(52, 38, compactT),
            height: lerp(52, 38, compactT),
            borderRadius: 10,
            backgroundColor: SOVEREIGN_NAVY,
            color: ARCHIVAL_PAPER,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: fonts.mono,
            fontSize: lerp(17, 13, compactT),
            fontWeight: 800,
            flexShrink: 0,
          }}
        >
          <bdi dir="ltr" style={{ letterSpacing: '0px' }}>
            PDF
          </bdi>
        </div>
        <span
          style={{
            fontFamily: fonts.body,
            fontSize: lerp(23, 17, compactT),
            fontWeight: 600,
            color: colors.heroCardInk,
            letterSpacing: fonts.letterSpacing,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <BidiText text={label} direction={direction} />
        </span>
      </div>

      <svg
        width={116}
        height={34}
        viewBox="0 0 116 34"
        style={{ flexShrink: 0 }}
        aria-hidden="true"
      >
        {bars.map((amp, i) => {
          const pulse = 0.55 + 0.45 * Math.abs(Math.sin(localFrame * 0.08 + i * 0.65));
          const h = Math.max(5, 28 * amp * pulse);
          const x = direction === 'rtl' ? (bars.length - 1 - i) * 5.8 : i * 5.8;
          return (
            <rect
              key={`sig-${i}`}
              x={x}
              y={(34 - h) / 2}
              width={3.4}
              height={h}
              rx={1.7}
              fill={i < 13 ? colors.accent : hexToRgba(colors.heroCardInk, 0.28)}
            />
          );
        })}
      </svg>
    </div>
  );
};

export const MobileChatPullbackHook: React.FC<MobileChatPullbackHookProps> = ({
  variant = 'executive-inquiry',
  physics,
  startFrame = 0,
  pullbackStartSecond = 3.5,
  pullbackStartFrame,
  pullbackDurationInFrames = 64,
  inquiryText,
  senderName,
  senderBadge,
  timestamp = '09:41',
  attachmentOrTicketLabel,
  kanbanStages,
  threadTitle,
  threadSubtitle,
  priorMessageText,
  replyMessageText,
  replyMetricBadge,
  stageKicker,
  stageCaption,
  seed = 42,
  brand,
  accentColor,
  zIndex = 22,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const direction = palette.direction;
  const isRtl = direction === 'rtl';
  const tier: EditorialPhysicsTier =
    physics ?? (variant === 'executive-inquiry' ? 'institutional' : 'apple-ui');
  const springConfig = resolveEditorialSpring(tier);

  const resolvedPullbackFrame =
    pullbackStartFrame ?? Math.round(pullbackStartSecond * fps);

  const defaults = resolveDefaultCopy(variant, direction);
  const colors = resolveThreadPalette(variant, accentColor, palette.accent);

  const local = Math.max(0, frame - startFrame);
  const heroEnter = spring({ frame: local, fps, config: springConfig });
  const quoteEnter = spring({ frame: local - 8, fps, config: springConfig });
  const stripEnter = spring({ frame: local - 18, fps, config: springConfig });

  const cam = computePullbackCameraState({
    frame,
    fps,
    startFrame,
    pullbackStartFrame: resolvedPullbackFrame,
    pullbackDurationInFrames,
    direction,
    physics: tier,
  });

  const t = clamp01(cam.pullProgress);
  const chromeOpacity = interpolate(t, [0.06, 0.55], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const stageHeaderOpacity = interpolate(t, [0.72, 0.98], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Incoming bubble sits on inline-start (right in RTL, left in LTR); reply on inline-end.
  const settledCardW = 652;
  const settledCardH = 492;
  const settledCardX = isRtl ? PHONE_W - 28 - settledCardW : 28;
  const settledCardY = 390;

  const cardLeft = lerp(0, settledCardX, t);
  const cardTop = lerp(HERO_FULL_BLEED_TOP, settledCardY, t);
  const cardWidth = lerp(PHONE_W, settledCardW, t);
  const cardHeight = lerp(HERO_FULL_BLEED_H, settledCardH, t);
  const cardRadius = lerp(0, 28, t);
  const replyTop = cardTop + cardHeight + 28;

  const replyEnter = spring({
    frame: local - (resolvedPullbackFrame + 32),
    fps,
    config: springConfig,
  });
  const replyClamped = clamp01(replyEnter);

  // Deterministic wallpaper micro-dots inside phone chat thread
  const wallRand = createSeededRandom(seed ^ 0x7712);
  const wallpaperDots = Array.from({ length: 28 }, () => ({
    x: Math.round(wallRand() * PHONE_W),
    y: Math.round(170 + wallRand() * 1180),
    r: 1.5 + wallRand() * 2,
  }));

  const resolvedSender = senderName ?? defaults.senderName;
  const resolvedBadge = senderBadge ?? defaults.senderBadge;
  const resolvedInquiry = inquiryText ?? defaults.inquiryText;
  const resolvedAttachment =
    attachmentOrTicketLabel ?? defaults.attachmentOrTicketLabel;
  const resolvedStages = kanbanStages ?? defaults.kanbanStages;
  const resolvedThreadTitle = threadTitle ?? defaults.threadTitle;
  const resolvedThreadSub = threadSubtitle ?? defaults.threadSubtitle;
  const resolvedPrior = priorMessageText ?? defaults.priorMessageText;
  const resolvedReply = replyMessageText ?? defaults.replyMessageText;
  const resolvedReplyBadge = replyMetricBadge ?? defaults.replyMetricBadge;
  const resolvedStageKicker = stageKicker ?? defaults.stageKicker;
  const resolvedStageCaption = stageCaption ?? defaults.stageCaption;

  return (
    <AbsoluteFill
      dir={direction}
      data-editorial-stage="mobile-chat-pullback"
      data-editorial-variant={variant}
      data-pullback-phase={cam.isFullBleedPhase ? 'full-bleed-card' : 'tilted-phone-thread'}
      style={{
        zIndex,
        overflow: 'hidden',
        backgroundColor: colors.stageBg,
      }}
    >
      {/* Ambient studio backdrop revealed during 3D pullback */}
      <AbsoluteFill
        style={{
          opacity: chromeOpacity,
          background: `radial-gradient(circle at ${isRtl ? '34%' : '66%'} 48%, ${colors.stageGlow} 0%, rgba(0,0,0,0) 64%)`,
          pointerEvents: 'none',
        }}
      />

      {/* Stage editorial header revealed once the tilted 3D smartphone pulls clear */}
      <div
        dir={direction}
        style={{
          position: 'absolute',
          top: 76,
          left: 76,
          right: 76,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 10,
          opacity: stageHeaderOpacity,
          transform: `translateY(${((1 - stageHeaderOpacity) * -18).toFixed(2)}px)`,
          pointerEvents: 'none',
        }}
      >
        <bdi
          dir="ltr"
          style={{
            fontFamily: fonts.mono,
            fontSize: 18,
            fontWeight: 700,
            color: colors.accent,
            letterSpacing: '0px',
          }}
        >
          {resolvedStageKicker}
        </bdi>
        <div
          style={{
            fontFamily: fonts.heading,
            fontSize: 38,
            fontWeight: 800,
            color: ARCHIVAL_PAPER,
            letterSpacing: fonts.letterSpacing,
            lineHeight: 1.28,
          }}
        >
          <BidiText text={resolvedStageCaption} direction={direction} />
        </div>
      </div>

      {/* Camera pullback rig (10/7 exact full-bleed -> 1.0 studio framing) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '0 0',
          transform: `translate(${cam.cameraTx.toFixed(3)}px, ${cam.cameraTy.toFixed(3)}px) scale(${cam.cameraScale.toFixed(5)})`,
        }}
      >
        {/* 1400px 3D perspective stage */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            perspective: '1400px',
            perspectiveOrigin: `${CANVAS_W / 2}px ${PHONE_TOP + PHONE_H / 2}px`,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: PHONE_LEFT - BEZEL,
              top: PHONE_TOP - BEZEL,
              width: PHONE_W + BEZEL * 2,
              height: PHONE_H + BEZEL * 2,
              transformOrigin: '50% 50%',
              transform: `rotateX(${cam.tiltXDeg.toFixed(3)}deg) rotateY(${cam.tiltYDeg.toFixed(3)}deg) rotateZ(${cam.tiltZDeg.toFixed(3)}deg)`,
            }}
          >
            {/* Smartphone outer titanium/obsidian chassis (fades in with pullback) */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: 68 * t,
                backgroundColor: colors.bezelOuter,
                border: `${(2 * t).toFixed(2)}px solid ${colors.bezelRim}`,
                opacity: chromeOpacity,
                boxShadow: `0 64px 140px rgba(0, 0, 0, ${(0.68 * chromeOpacity).toFixed(3)}), 0 18px 48px ${hexToRgba(colors.accent, 0.16 * chromeOpacity)}`,
              }}
            />
            {/* Physical side buttons */}
            <div
              style={{
                position: 'absolute',
                [isRtl ? 'left' : 'right']: -5,
                top: 340,
                width: 5,
                height: 112,
                borderRadius: 3,
                backgroundColor: colors.bezelRim,
                opacity: chromeOpacity,
              }}
            />
            <div
              style={{
                position: 'absolute',
                [isRtl ? 'right' : 'left']: -5,
                top: 290,
                width: 5,
                height: 72,
                borderRadius: 3,
                backgroundColor: colors.bezelRim,
                opacity: chromeOpacity,
              }}
            />

            {/* Smartphone inner OLED screen */}
            <div
              style={{
                position: 'absolute',
                left: BEZEL,
                top: BEZEL,
                width: PHONE_W,
                height: PHONE_H,
                borderRadius: 52 * t,
                backgroundColor: t < 0.02 ? colors.heroCardBg : colors.chatWallpaper,
                overflow: 'hidden',
              }}
            >
              {/* Subtle deterministic chat wallpaper pattern */}
              <svg
                width={PHONE_W}
                height={PHONE_H}
                style={{
                  position: 'absolute',
                  inset: 0,
                  opacity: 0.12 * chromeOpacity,
                  pointerEvents: 'none',
                }}
              >
                {wallpaperDots.map((d, idx) => (
                  <circle key={`wd-${idx}`} cx={d.x} cy={d.y} r={d.r} fill="#FFFFFF" />
                ))}
              </svg>

              {/* Top smartphone status bar + Messaging / WhatsApp thread header */}
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 170,
                  backgroundColor: colors.headerBg,
                  borderBottom: '1px solid rgba(255,255,255,0.08)',
                  opacity: chromeOpacity,
                  padding: '16px 28px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                {/* Status bar + Dynamic Island */}
                <div
                  dir="ltr"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    height: 36,
                  }}
                >
                  <bdi
                    dir="ltr"
                    style={{
                      fontFamily: fonts.mono,
                      fontSize: 17,
                      fontWeight: 700,
                      color: colors.headerInk,
                      letterSpacing: '0px',
                    }}
                  >
                    {timestamp}
                  </bdi>
                  <div
                    style={{
                      width: 168,
                      height: 32,
                      borderRadius: 999,
                      backgroundColor: '#05070A',
                    }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 99,
                        backgroundColor: colors.accent,
                      }}
                    />
                    <bdi
                      dir="ltr"
                      style={{
                        fontFamily: fonts.mono,
                        fontSize: 15,
                        fontWeight: 700,
                        color: colors.headerInk,
                        letterSpacing: '0px',
                      }}
                    >
                      5G · 98%
                    </bdi>
                  </div>
                </div>

                {/* Contact / Channel identity bar */}
                <div
                  dir={direction}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 999,
                        backgroundColor: colors.accent,
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: fonts.heading,
                        fontSize: 24,
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {variant === 'saas-whatsapp-kanban' ? 'WA' : '24'}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span
                        style={{
                          fontFamily: fonts.heading,
                          fontSize: 25,
                          fontWeight: 800,
                          color: colors.headerInk,
                          letterSpacing: fonts.letterSpacing,
                        }}
                      >
                        <BidiText text={resolvedThreadTitle} direction={direction} />
                      </span>
                      <span
                        style={{
                          fontFamily: fonts.body,
                          fontSize: 17,
                          fontWeight: 600,
                          color: colors.headerSub,
                          letterSpacing: fonts.letterSpacing,
                        }}
                      >
                        <BidiText text={resolvedThreadSub} direction={direction} />
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      padding: '7px 14px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      fontFamily: fonts.mono,
                      fontSize: 14,
                      fontWeight: 700,
                      color: colors.headerInk,
                    }}
                  >
                    <bdi dir="ltr" style={{ letterSpacing: '0px' }}>
                      TLS · E2E
                    </bdi>
                  </div>
                </div>
              </div>

              {/* Date chip + preceding context message above Hero Card */}
              <div
                dir={direction}
                style={{
                  position: 'absolute',
                  top: 190,
                  left: 28,
                  right: 28,
                  opacity: chromeOpacity,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                }}
              >
                <div
                  style={{
                    alignSelf: 'center',
                    padding: '6px 18px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(255,255,255,0.09)',
                    fontFamily: fonts.body,
                    fontSize: 16,
                    color: 'rgba(255,255,255,0.75)',
                    letterSpacing: fonts.letterSpacing,
                  }}
                >
                  <BidiText
                    text={isRtl ? 'اليوم · محادثة موثّقة' : 'Today · Verified Thread'}
                    direction={direction}
                  />
                </div>

                <div
                  style={{
                    alignSelf: isRtl ? 'flex-end' : 'flex-start',
                    maxWidth: 560,
                    padding: '18px 22px',
                    borderRadius: 22,
                    backgroundColor: colors.priorBubbleBg,
                    color: colors.priorBubbleInk,
                    fontFamily: fonts.body,
                    fontSize: 21,
                    lineHeight: 1.45,
                    letterSpacing: fonts.letterSpacing,
                    border: '1px solid rgba(255,255,255,0.07)',
                  }}
                >
                  <BidiText text={resolvedPrior} direction={direction} />
                </div>
              </div>

              {/* FOCAL HERO CLIENT INQUIRY CARD (Full-bleed 0.0s-3.5s -> Thread Bubble 3.5s+) */}
              <div
                data-focal-card="client-inquiry"
                dir={direction}
                style={{
                  position: 'absolute',
                  left: cardLeft,
                  top: cardTop,
                  width: cardWidth,
                  height: cardHeight,
                  borderRadius: cardRadius,
                  backgroundColor: colors.heroCardBg,
                  color: colors.heroCardInk,
                  border: t > 0.02 ? `1.5px solid ${colors.heroCardBorder}` : 'none',
                  borderInlineStart: `${lerp(10, 6, t).toFixed(1)}px solid ${colors.accent}`,
                  boxShadow:
                    t > 0.05
                      ? `0 22px 48px rgba(0, 0, 0, ${(0.32 * t).toFixed(3)})`
                      : 'none',
                  padding: `${lerp(120, 26, t).toFixed(1)}px ${lerp(62, 28, t).toFixed(1)}px`,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: lerp(42, 18, t),
                  overflow: 'hidden',
                }}
              >
                {/* Sender + badge + timestamp row */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                    opacity: clamp01(heroEnter),
                    transform: `translateY(${((1 - clamp01(heroEnter)) * 18).toFixed(2)}px)`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <span
                      style={{
                        width: lerp(16, 11, t),
                        height: lerp(16, 11, t),
                        borderRadius: 99,
                        backgroundColor: colors.accent,
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        fontFamily: fonts.heading,
                        fontSize: lerp(28, 20, t),
                        fontWeight: 800,
                        color: colors.heroCardInk,
                        letterSpacing: fonts.letterSpacing,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      <BidiText text={resolvedSender} direction={direction} />
                    </span>
                  </div>

                  <span
                    style={{
                      padding: `${lerp(9, 5, t).toFixed(1)}px ${lerp(18, 12, t).toFixed(1)}px`,
                      borderRadius: 999,
                      backgroundColor: hexToRgba(colors.accent, 0.14),
                      color: variant === 'saas-whatsapp-kanban' ? '#0B5D46' : colors.heroCardInk,
                      fontFamily: fonts.heading,
                      fontSize: lerp(20, 15, t),
                      fontWeight: 700,
                      letterSpacing: fonts.letterSpacing,
                      flexShrink: 0,
                    }}
                  >
                    <BidiText text={resolvedBadge} direction={direction} />
                  </span>
                </div>

                {/* Authoritative Hero Inquiry Quote */}
                <div
                  style={{
                    fontFamily: fonts.cairoDisplay,
                    fontSize: lerp(46, 28, t),
                    fontWeight: 800,
                    lineHeight: 1.34,
                    color: colors.heroCardInk,
                    letterSpacing: fonts.letterSpacing,
                    opacity: clamp01(quoteEnter),
                    transform: `translateY(${((1 - clamp01(quoteEnter)) * 24).toFixed(2)}px)`,
                  }}
                >
                  <BidiText text={resolvedInquiry} direction={direction} />
                </div>

                {/* Attachment brief or live WhatsApp-to-Kanban pipeline strip */}
                <div
                  style={{
                    opacity: clamp01(stripEnter),
                    transform: `translateY(${((1 - clamp01(stripEnter)) * 20).toFixed(2)}px)`,
                  }}
                >
                  <HeroAttachmentOrKanban
                    variant={variant}
                    label={resolvedAttachment}
                    stages={resolvedStages}
                    colors={colors}
                    fonts={fonts}
                    direction={direction}
                    localFrame={local}
                    compactT={t}
                    seed={seed}
                  />
                </div>

                {/* Timestamp & inquiry status footer */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderTop: `1px solid ${colors.heroCardBorder}`,
                    paddingTop: lerp(20, 10, t),
                    opacity: clamp01(stripEnter),
                  }}
                >
                  <span
                    style={{
                      fontFamily: fonts.body,
                      fontSize: lerp(21, 15, t),
                      color: colors.heroCardMuted,
                      letterSpacing: fonts.letterSpacing,
                    }}
                  >
                    <BidiText
                      text={
                        isRtl
                          ? 'طلب عميل مباشر · أولوية قصوى'
                          : 'Direct Client Inquiry · Priority P1'
                      }
                      direction={direction}
                    />
                  </span>
                  <bdi
                    dir="ltr"
                    style={{
                      fontFamily: fonts.mono,
                      fontSize: lerp(20, 15, t),
                      fontWeight: 700,
                      color: colors.heroCardMuted,
                      letterSpacing: '0px',
                    }}
                  >
                    {timestamp}
                  </bdi>
                </div>
              </div>

              {/* Outgoing Reply / Automated Dispatch Bubble below Hero Card */}
              <div
                dir={direction}
                style={{
                  position: 'absolute',
                  top: replyTop,
                  [isRtl ? 'left' : 'right']: 28,
                  width: 636,
                  padding: '24px 26px',
                  borderRadius: 26,
                  backgroundColor: colors.replyBubbleBg,
                  color: colors.replyBubbleInk,
                  boxShadow: '0 20px 44px rgba(0, 0, 0, 0.34)',
                  border: `1px solid ${hexToRgba(colors.accent, 0.35)}`,
                  opacity: chromeOpacity * replyClamped,
                  transform: `translateY(${((1 - replyClamped) * 34).toFixed(2)}px)`,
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
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      padding: '5px 14px',
                      borderRadius: 999,
                      backgroundColor: hexToRgba(colors.accent, 0.24),
                      fontFamily: fonts.heading,
                      fontSize: 16,
                      fontWeight: 700,
                      color: '#FFFFFF',
                      letterSpacing: fonts.letterSpacing,
                    }}
                  >
                    <BidiText text={resolvedReplyBadge} direction={direction} />
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <bdi
                      dir="ltr"
                      style={{
                        fontFamily: fonts.mono,
                        fontSize: 15,
                        color: 'rgba(255,255,255,0.72)',
                        letterSpacing: '0px',
                      }}
                    >
                      09:42
                    </bdi>
                    <DoubleCheckTicks color={colors.tickColor} />
                  </div>
                </div>

                <div
                  style={{
                    fontFamily: fonts.body,
                    fontSize: 23,
                    fontWeight: 600,
                    lineHeight: 1.48,
                    color: colors.replyBubbleInk,
                    letterSpacing: fonts.letterSpacing,
                  }}
                >
                  <BidiText text={resolvedReply} direction={direction} />
                </div>
              </div>

              {/* Bottom messaging / WhatsApp input composer bar */}
              <div
                dir={direction}
                style={{
                  position: 'absolute',
                  bottom: 34,
                  left: 24,
                  right: 24,
                  height: 76,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  opacity: chromeOpacity,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    height: 68,
                    borderRadius: 34,
                    backgroundColor: colors.composerBg,
                    border: '1px solid rgba(255,255,255,0.09)',
                    padding: '0 26px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span
                    style={{
                      fontFamily: fonts.body,
                      fontSize: 20,
                      color: 'rgba(255,255,255,0.45)',
                      letterSpacing: fonts.letterSpacing,
                    }}
                  >
                    <BidiText
                      text={isRtl ? 'اكتب رداً أو ملاحظة تنفيذية...' : 'Write a reply or action note...'}
                      direction={direction}
                    />
                  </span>
                  <bdi
                    dir="ltr"
                    style={{
                      fontFamily: fonts.mono,
                      fontSize: 15,
                      color: 'rgba(255,255,255,0.38)',
                      letterSpacing: '0px',
                    }}
                  >
                    +
                  </bdi>
                </div>
                <div
                  style={{
                    width: 68,
                    height: 68,
                    borderRadius: 999,
                    backgroundColor: colors.accent,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <svg
                    width={26}
                    height={26}
                    viewBox="0 0 26 26"
                    style={{ transform: isRtl ? 'scaleX(-1)' : undefined }}
                  >
                    <path
                      d="M4 13 L21 5 L16 21 L12 15 Z"
                      fill="#FFFFFF"
                    />
                  </svg>
                </div>
              </div>

              {/* Smartphone home indicator */}
              <div
                style={{
                  position: 'absolute',
                  bottom: 12,
                  left: (PHONE_W - 210) / 2,
                  width: 210,
                  height: 5,
                  borderRadius: 99,
                  backgroundColor: 'rgba(255,255,255,0.35)',
                  opacity: chromeOpacity,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
