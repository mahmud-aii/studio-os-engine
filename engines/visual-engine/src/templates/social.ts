import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser } from 'playwright';
import { createStudioContext, loadHtmlReady } from '../browser.js';
import { renderVectorIcon } from '../icons.js';
import {
  buildBaseStyles,
  computeGoldenH1Size,
  escapeHtml,
  formatBidiText,
  hexToRgba,
  resolveTheme,
  type ThemeTokens,
} from '../typography.js';
import { buildGoldenMiddleCss, renderGoldenPlateLayer } from './golden-middle.js';
import {
  FORMAT_DIMENSIONS,
  resolveBrandContext,
  type BentoCellData,
  type BrandTokens,
  type CarouselVisualItem,
  type Direction,
  type MetricData,
  type RenderedSlideCapture,
  type ResolvedBrandContext,
  type SingleVisualItem,
  type SocialBatchOrder,
} from '../types.js';

function renderBrandHeader(
  brand: ResolvedBrandContext,
  theme: ThemeTokens,
  options: {
    pillText?: string;
    editorialFolio?: string;
    seriesCode?: string;
    editorialStyle?: boolean;
  } = {}
): string {
  const dir = brand.direction;
  const isEditorial = options.editorialStyle ?? false;
  const logoSrc = theme.isLight ? brand.logoOnLightUrl : brand.logoOnDarkUrl;

  const rightSlot = isEditorial
    ? `
      <div style="display:flex;align-items:center;gap:14px;">
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
          <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.ink};letter-spacing:0.08em;">${escapeHtml(options.editorialFolio ?? 'EDITION · 01')}</span>
          <span class="studio-mono" style="font-size:11px;color:${theme.muted};letter-spacing:0.08em;">${escapeHtml(brand.locale.toUpperCase())} · ${escapeHtml(dir.toUpperCase())}</span>
        </div>
        <span style="width:7px;height:7px;background:${theme.accent};display:inline-block;flex-shrink:0;"></span>
      </div>
    `
    : options.pillText || options.seriesCode
      ? `
      <div style="display:flex;align-items:center;gap:12px;">
        ${
          options.seriesCode
            ? `<span class="studio-mono" style="font-size:13px;font-weight:600;color:${theme.muted};">${escapeHtml(options.seriesCode)}</span>`
            : ''
        }
        ${
          options.pillText
            ? `<div style="display:inline-flex;align-items:center;gap:9px;padding:8px 16px;border-radius:999px;border:1px solid ${theme.cardBorder};background:${theme.badgeBg};color:${theme.badgeText};font-size:15px;font-weight:600;white-space:nowrap;">
                 <span style="width:7px;height:7px;border-radius:999px;background:${theme.accent};display:inline-block;flex-shrink:0;"></span>
                 <span>${formatBidiText(options.pillText, dir)}</span>
               </div>`
            : ''
        }
      </div>
    `
      : '';

  const brandIdentitySlot = brand.logoIncludesWordmark
    ? `
      <div style="display:flex;align-items:center;gap:16px;min-width:0;">
        <img src="${logoSrc}" alt="${escapeHtml(brand.officialName)}" style="height:52px;max-width:340px;width:auto;display:block;object-fit:contain;flex-shrink:0;" />
      </div>
    `
    : `
      <div style="display:flex;align-items:center;gap:16px;min-width:0;">
        <img src="${logoSrc}" alt="${escapeHtml(brand.officialName)}" style="height:46px;width:auto;display:block;object-fit:contain;flex-shrink:0;" />
        <div style="display:flex;flex-direction:column;gap:3px;min-width:0;">
          <span class="studio-heading" style="font-size:22px;font-weight:700;color:${theme.ink};line-height:1.2;">${formatBidiText(brand.officialName, dir)}</span>
          ${
            brand.tagline
              ? `<span style="font-size:14px;font-weight:500;color:${theme.muted};line-height:1.3;">${formatBidiText(brand.tagline, dir)}</span>`
              : ''
          }
        </div>
      </div>
    `;

  return `
    <header style="display:flex;align-items:center;justify-content:space-between;gap:24px;width:100%;${isEditorial ? `padding-bottom:22px;border-bottom:1px solid ${theme.hairline};` : ''}">
      ${brandIdentitySlot}
      ${rightSlot}
    </header>
  `;
}

function renderBrandFooter(
  brand: ResolvedBrandContext,
  theme: ThemeTokens,
  note: string,
  indexLabel: string
): string {
  const dir = brand.direction;
  return `
    <footer style="display:flex;align-items:center;justify-content:space-between;gap:20px;padding-top:22px;border-top:1px solid ${theme.hairline};width:100%;">
      <span style="font-size:17px;font-weight:500;color:${theme.muted};">${formatBidiText(note || brand.officialName, dir)}</span>
      <span class="studio-mono" style="font-size:14px;font-weight:700;color:${theme.accent};white-space:nowrap;">${escapeHtml(indexLabel)}</span>
    </footer>
  `;
}

function resolveSingleFamily(
  item: SingleVisualItem
): 'editorial-luxury' | 'saas-showcase' | 'infographic-bento' {
  const t = item.template;
  if (t === 'editorial-luxury' || t === 'editorial-statement' || t === 'announcement') {
    return 'editorial-luxury';
  }
  if (t === 'saas-showcase' || t === 'metric-spotlight') {
    return 'saas-showcase';
  }
  if (t === 'infographic-bento' || t === 'split-feature') {
    return 'infographic-bento';
  }
  if (item.kind === 'saas-showcase') return 'saas-showcase';
  if (item.kind === 'infographic-bento') return 'infographic-bento';
  return 'editorial-luxury';
}

function renderEditorialLuxury(
  brand: ResolvedBrandContext,
  item: SingleVisualItem,
  theme: ThemeTokens,
  width: number,
  height: number
): string {
  const dir = brand.direction;
  const isStory = item.format === 'story';
  const isSquare = item.format === 'post-square';
  const mediaUrl = item.media ? `http://studio.local/media/${item.media}` : null;

  const issueNumberMatch = item.issueCode?.match(/\d+/);
  const issueIndex = issueNumberMatch ? issueNumberMatch[0].padStart(2, '0') : '01';
  const formatCode = isStory ? 'STORY · 9:16' : isSquare ? 'SQUARE · 1:1' : 'PORTRAIT · 4:5';
  const metricsList: MetricData[] = item.metrics?.length
    ? item.metrics.slice(0, 3)
    : item.metric
      ? [item.metric]
      : [];
  const highlights = item.highlights?.slice(0, isStory ? 4 : 3) ?? [];

  const headlineSize = isStory ? 64 : isSquare ? 50 : computeGoldenH1Size(item.headline);
  const pullQuoteText = item.pullQuote ?? item.subheadline;

  if (item.format === 'post-portrait' && mediaUrl) {
    const monocleTerms = (item.footerNote ?? '')
      .split(/\s+\/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const monocleHtml =
      monocleTerms.length > 0
        ? `<div class="gm-monocle-strip" style="border-top:1px solid ${theme.hairline};border-bottom:1px solid ${theme.hairline};color:${theme.ink};">
             ${monocleTerms
               .map((t) => `<span>${formatBidiText(t, dir)}</span>`)
               .join(`<span style="color:${theme.accent};font-weight:700;">/</span>`)}
           </div>`
        : '';

    return `
      ${renderGoldenPlateLayer({
        mediaUrl,
        isLight: theme.isLight,
        plateOffsetY: item.plateOffsetY ?? 0,
      })}
      <div style="position:relative;z-index:5;">
        ${renderBrandHeader(brand, theme, {
          editorialStyle: true,
          editorialFolio: item.issueCode ?? item.tag ?? 'EDITION · 01',
        })}
      </div>
      <section class="gm-upper-stage" style="--gm-h1-size:${headlineSize}px;">
        <div class="gm-head-block${theme.isLight ? '' : ' gm-head-block--anchored-dark'}">
          <h1 class="studio-heading gm-h1" style="color:${theme.ink};">${formatBidiText(item.headline, dir)}</h1>
          ${
            pullQuoteText
              ? `<p class="studio-body gm-lead" style="color:${theme.muted};">${formatBidiText(pullQuoteText, dir)}</p>`
              : ''
          }
        </div>
        ${monocleHtml}
      </section>
      <div style="position:relative;z-index:5;">
        ${renderBrandFooter(brand, theme, brand.officialName, `${width}×${height} · EDITORIAL`)}
      </div>
    `;
  }

  const backdropSvg = `
    <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="position:absolute;inset:0;pointer-events:none;z-index:0;">
      <line x1="88" y1="0" x2="88" y2="${height}" stroke="${theme.ink}" stroke-opacity="0.06" stroke-width="1"/>
      <line x1="${width - 88}" y1="0" x2="${width - 88}" y2="${height}" stroke="${theme.ink}" stroke-opacity="0.06" stroke-width="1"/>
      <circle cx="${dir === 'rtl' ? 150 : width - 150}" cy="${height - 190}" r="240" fill="none" stroke="${theme.ink}" stroke-opacity="0.05" stroke-width="1"/>
      <circle cx="${dir === 'rtl' ? 150 : width - 150}" cy="${height - 190}" r="168" fill="none" stroke="${theme.accent}" stroke-opacity="0.12" stroke-width="1"/>
    </svg>
  `;

  const ledgerBlock =
    metricsList.length > 0
      ? `
      <div style="display:grid;grid-template-columns:repeat(${metricsList.length},minmax(0,1fr));border-top:1px solid ${theme.hairline};border-bottom:1px solid ${theme.hairline};margin-top:8px;">
        ${metricsList
          .map(
            (m, i) => `
          <div style="padding:20px ${i === 0 ? '0px' : '20px'} 20px ${i === metricsList.length - 1 ? '0px' : '20px'};${
            i > 0 ? `border-inline-start:1px solid ${theme.hairline};` : ''
          }display:flex;flex-direction:column;gap:6px;">
            <span class="studio-mono" style="font-size:38px;font-weight:700;line-height:1.05;color:${theme.ink};">${escapeHtml(m.value)}</span>
            <span style="font-size:17px;font-weight:500;color:${theme.muted};line-height:1.35;">${formatBidiText(m.label, dir)}</span>
          </div>`
          )
          .join('')}
      </div>`
      : highlights.length > 0
        ? `
      <div style="border-top:1px solid ${theme.hairline};margin-top:6px;">
        ${highlights
          .map(
            (h, idx) => `
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:18px;padding:15px 0;border-bottom:1px solid ${theme.hairline};">
            <span style="font-size:21px;font-weight:500;color:${theme.ink};line-height:1.4;">${formatBidiText(h, dir)}</span>
            <span class="studio-mono" style="font-size:14px;font-weight:700;color:${theme.accent};flex-shrink:0;">0${idx + 1}</span>
          </div>`
          )
          .join('')}
      </div>`
        : '';

  return `
    ${backdropSvg}
    <div style="position:relative;z-index:2;">
      ${renderBrandHeader(brand, theme, {
        editorialStyle: true,
        editorialFolio: item.issueCode ?? item.tag ?? 'SERIES I · NO. 01',
      })}
    </div>
    <section style="position:relative;z-index:2;margin:auto 0;padding:${isStory ? '28px 0' : '16px 0'};">
      <div style="display:grid;grid-template-columns:112px minmax(0,1fr);align-items:stretch;">
        <aside style="display:flex;flex-direction:column;justify-content:space-between;padding-inline-end:24px;padding-top:4px;padding-bottom:4px;">
          <div style="display:flex;flex-direction:column;gap:18px;">
            <span class="studio-mono" style="font-size:44px;font-weight:300;line-height:1;color:${theme.muted};opacity:0.65;">${escapeHtml(issueIndex)}</span>
            <span style="width:32px;height:2px;background:${theme.accent};display:inline-block;"></span>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <span class="studio-mono" style="font-size:11px;font-weight:700;color:${theme.ink};opacity:0.7;">${escapeHtml(formatCode)}</span>
              ${
                item.tag
                  ? `<span style="font-size:13px;font-weight:600;color:${theme.muted};line-height:1.35;">${formatBidiText(item.tag, dir)}</span>`
                  : ''
              }
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;padding-top:24px;">
            <span style="width:1px;height:48px;background:${theme.hairline};display:inline-block;"></span>
            <span class="studio-mono" style="font-size:11px;color:${theme.muted};">${escapeHtml(brand.brandId.toUpperCase())}</span>
          </div>
        </aside>
        <div style="border-inline-start:1px solid ${theme.hairline};padding-inline-start:38px;display:flex;flex-direction:column;gap:${isStory ? 30 : isSquare ? 20 : 26}px;">
          ${
            item.eyebrow
              ? `<div style="display:inline-flex;align-items:center;gap:14px;">
                   <span style="width:28px;height:2px;background:${theme.accent};display:inline-block;flex-shrink:0;"></span>
                   <span style="font-size:19px;font-weight:600;color:${theme.accent};">${formatBidiText(item.eyebrow, dir)}</span>
                 </div>`
              : ''
          }
          <h1 class="studio-heading" style="margin:0;font-size:${headlineSize}px;font-weight:${dir === 'rtl' ? 700 : 800};line-height:1.2;color:${theme.ink};">${formatBidiText(item.headline, dir)}</h1>
          ${
            pullQuoteText
              ? `<blockquote style="margin:0;border-inline-start:2px solid ${theme.accent};padding-inline-start:22px;font-size:${isStory ? 29 : 26}px;font-weight:600;line-height:1.48;color:${theme.ink};opacity:0.92;">${formatBidiText(pullQuoteText, dir)}</blockquote>`
              : ''
          }
          ${
            mediaUrl
              ? `<div style="width:100%;height:${isStory ? 360 : isSquare ? 210 : 270}px;border:1px solid ${theme.hairline};border-radius:2px;overflow:hidden;background:${theme.surfaceBg};">
                   <img src="${mediaUrl}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" />
                 </div>`
              : ''
          }
          ${
            item.body
              ? `<p class="studio-body" style="margin:0;font-size:${isStory ? 26 : 24}px;font-weight:400;line-height:1.68;color:${theme.muted};">${formatBidiText(item.body, dir)}</p>`
              : ''
          }
          ${ledgerBlock}
        </div>
      </div>
    </section>
    <div style="position:relative;z-index:2;">
      ${renderBrandFooter(brand, theme, item.footerNote ?? brand.officialName, `${width}×${height} · EDITORIAL`)}
    </div>
  `;
}

function highlightCodeLine(line: string, accent: string): string {
  const escaped = escapeHtml(line);
  return escaped
    .replace(
      /\b(const|export|async|await|return|type|interface|true|false|status|latency|locale|engine)\b/g,
      `<span style="color:${accent};font-weight:600;">$1</span>`
    )
    .replace(
      /(&#39;[^&#]*&#39;|&quot;[^&]*&quot;)/g,
      `<span style="color:#93C5FD;">$1</span>`
    );
}

function renderSaasShowcase(
  brand: ResolvedBrandContext,
  item: SingleVisualItem,
  theme: ThemeTokens,
  width: number,
  height: number
): string {
  const dir = brand.direction;
  const isSquare = item.format === 'post-square';
  const isStory = item.format === 'story';

  const metrics: MetricData[] = item.metrics?.length
    ? item.metrics.slice(0, 3)
    : item.metric
      ? [
          item.metric,
          {
            value: '0px',
            label: dir === 'rtl' ? 'تباعد الحروف العربية' : 'Arabic Tracking Lock',
            delta: 'PASS',
          },
        ]
      : [
          {
            value: '99.98%',
            label: dir === 'rtl' ? 'دقة المعالجة' : 'Pipeline Reliability',
            delta: '+14%',
          },
          {
            value: '2160px',
            label: dir === 'rtl' ? 'جودة الإخراج Retina' : 'Retina @2x Output',
            delta: '2X',
          },
        ];

  const defaultCodeLines = [
    `const pipeline = await studio.render({`,
    `  brand: "${brand.brandId}", locale: "${brand.locale}",`,
    `  retinaScale: 2, letterSpacing: "${brand.arabicLetterSpacing}",`,
    `  status: "VERIFIED_QA"`,
    `});`,
  ];

  const codeTitle = item.codeSnippet?.title ?? `${brand.brandId}-pipeline.ts`;
  const codeStatus = item.codeSnippet?.status ?? 'LIVE · @2x';
  const codeLines = (item.codeSnippet?.lines ?? defaultCodeLines).slice(0, isSquare ? 4 : 6);
  const highlights = (item.highlights ?? []).slice(0, isSquare ? 2 : 4);

  const backdropSvg = `
    <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="position:absolute;inset:0;pointer-events:none;z-index:0;">
      <defs>
        <pattern id="saas-dots" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="${theme.ink}" fill-opacity="0.09"/>
        </pattern>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#saas-dots)"/>
      <circle cx="${dir === 'rtl' ? 120 : width - 120}" cy="180" r="240" fill="none" stroke="${theme.accent}" stroke-opacity="0.14" stroke-width="1"/>
      <circle cx="${dir === 'rtl' ? width - 90 : 90}" cy="${height - 150}" r="180" fill="none" stroke="${theme.ink}" stroke-opacity="0.06" stroke-width="1"/>
    </svg>
  `;

  const sparklinePaths = [
    'M2 22 L14 18 L26 20 L38 11 L50 13 L62 4',
    'M2 20 L14 14 L26 16 L38 9 L50 11 L62 3',
    'M2 21 L14 17 L26 12 L38 15 L50 8 L62 5',
  ];

  const shadow = theme.isLight
    ? '0 22px 48px rgba(15, 23, 42, 0.08), 0 2px 10px rgba(15, 23, 42, 0.04)'
    : '0 26px 60px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06)';

  return `
    ${backdropSvg}
    <div style="position:relative;z-index:2;">
      ${renderBrandHeader(brand, theme, {
        pillText: item.tag ?? (dir === 'rtl' ? 'منظومة تقنية' : 'PLATFORM TELEMETRY'),
      })}
    </div>
    <section style="position:relative;z-index:2;margin:auto 0;display:flex;flex-direction:column;gap:${isSquare ? 18 : isStory ? 30 : 24}px;">
      <div style="display:flex;flex-direction:column;gap:${isSquare ? 10 : 14}px;">
        ${
          item.eyebrow
            ? `<div style="display:inline-flex;align-items:center;gap:10px;">
                 <span style="width:22px;height:2px;background:${theme.accent};display:inline-block;"></span>
                 <span style="font-size:18px;font-weight:600;color:${theme.accent};">${formatBidiText(item.eyebrow, dir)}</span>
               </div>`
            : ''
        }
        <h1 class="studio-heading" style="margin:0;font-size:${isSquare ? 42 : isStory ? 56 : 48}px;font-weight:${dir === 'rtl' ? 700 : 800};line-height:1.18;color:${theme.ink};">${formatBidiText(item.headline, dir)}</h1>
        ${
          item.body || item.subheadline
            ? `<p class="studio-body" style="margin:0;font-size:${isSquare ? 20 : 22}px;font-weight:400;line-height:1.52;color:${theme.muted};">${formatBidiText(item.body ?? item.subheadline ?? '', dir)}</p>`
            : ''
        }
      </div>

      <!-- Layered Micro-UI Terminal + Metrics Window -->
      <div style="background:${theme.elevatedBg};border:1px solid ${theme.cardBorder};border-radius:24px;padding:${isSquare ? 18 : 24}px;box-shadow:${shadow};display:flex;flex-direction:column;gap:${isSquare ? 14 : 18}px;backdrop-filter:blur(12px);">
        <div dir="ltr" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:12px;border-bottom:1px solid ${theme.hairline};">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="width:9px;height:9px;border-radius:999px;background:${theme.accent};opacity:0.9;"></span>
            <span style="width:9px;height:9px;border-radius:999px;background:${theme.muted};opacity:0.35;"></span>
            <span style="width:9px;height:9px;border-radius:999px;background:${theme.muted};opacity:0.35;"></span>
            <span class="studio-mono" style="margin-left:8px;font-size:13px;font-weight:600;color:${theme.ink};opacity:0.85;">${escapeHtml(codeTitle)}</span>
          </div>
          <span class="studio-mono" style="font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;background:${theme.accentSoft};color:${theme.accent};border:1px solid ${hexToRgba(theme.accent, 0.25)};">${escapeHtml(codeStatus)}</span>
        </div>

        <div dir="ltr" style="background:#0B101B;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:${isSquare ? '14px 18px' : '18px 20px'};display:flex;flex-direction:column;gap:${isSquare ? 6 : 8}px;">
          ${codeLines
            .map(
              (ln, i) => `
            <div style="display:flex;align-items:baseline;gap:16px;">
              <span class="studio-mono" style="font-size:13px;color:#64748B;user-select:none;min-width:22px;">0${i + 1}</span>
              <code class="studio-mono" style="font-size:${isSquare ? 14 : 15}px;line-height:1.45;color:#E2E8F0;white-space:pre-wrap;">${highlightCodeLine(ln, theme.accent)}</code>
            </div>`
            )
            .join('')}
        </div>

        <div style="display:grid;grid-template-columns:repeat(${metrics.length},minmax(0,1fr));gap:12px;">
          ${metrics
            .map(
              (m, idx) => `
            <div style="background:${theme.cardBg};border:1px solid ${theme.cardBorder};border-radius:16px;padding:${isSquare ? '14px 16px' : '18px 18px'};display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:14px;font-weight:600;color:${theme.muted};line-height:1.3;">${formatBidiText(m.label, dir)}</span>
                ${
                  m.delta
                    ? `<span class="studio-mono" style="font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;background:${theme.accentSoft};color:${theme.accent};white-space:nowrap;">${escapeHtml(m.delta)}</span>`
                    : ''
                }
              </div>
              <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px;">
                <span class="studio-mono" style="font-size:${metrics.length === 3 ? 28 : 34}px;font-weight:800;line-height:1;color:${theme.ink};">${escapeHtml(m.value)}</span>
                <svg width="64" height="24" viewBox="0 0 64 24" fill="none" style="flex-shrink:0;">
                  <path d="${sparklinePaths[idx % sparklinePaths.length]}" stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>

      ${
        highlights.length > 0
          ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;">
               ${highlights
                 .map(
                   (h, idx) => `
                 <div style="background:${theme.cardBg};border:1px solid ${theme.cardBorder};border-radius:14px;padding:${isSquare ? '12px 16px' : '14px 18px'};display:flex;align-items:center;gap:12px;">
                   <div style="width:32px;height:32px;border-radius:9px;background:${theme.accentSoft};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                     ${renderVectorIcon(undefined, theme.accent, 18, idx)}
                   </div>
                   <span style="font-size:${isSquare ? 17 : 18}px;font-weight:600;color:${theme.ink};line-height:1.35;">${formatBidiText(h, dir)}</span>
                 </div>`
                 )
                 .join('')}
             </div>`
          : ''
      }
    </section>
    <div style="position:relative;z-index:2;">
      ${renderBrandFooter(brand, theme, item.footerNote ?? brand.displayName, `${width}×${height} · SAAS`)}
    </div>
  `;
}

function normalizeBentoCells(item: SingleVisualItem, dir: Direction): BentoCellData[] {
  if (item.bentoCells?.length) {
    return item.bentoCells.slice(0, 6);
  }
  const derived: BentoCellData[] = [];
  if (item.metric) {
    derived.push({
      title: item.metric.label,
      value: item.metric.value,
      tag: item.metric.delta ?? 'CORE',
      icon: 'chart',
      span: 6,
      accent: true,
    });
  }
  const hl = item.highlights ?? [];
  hl.slice(0, 4).forEach((text, i) => {
    derived.push({
      title: text,
      tag: `0${i + 1}`,
      span: 6,
    });
  });
  if (derived.length === 0) {
    derived.push(
      {
        title: dir === 'rtl' ? 'معايير موحدة' : 'Unified Standards',
        body: item.body ?? '',
        tag: '01',
        icon: 'layers',
        span: 6,
      },
      {
        title: dir === 'rtl' ? 'تحقق تلقائي' : 'Automated QA',
        tag: '02',
        icon: 'shield',
        span: 6,
      }
    );
  }
  return derived;
}

function computeAutoSpans(cells: BentoCellData[]): number[] {
  const explicit = cells.every((c) => typeof c.span === 'number');
  if (explicit) return cells.map((c) => c.span as number);
  const count = cells.length;
  if (count === 1) return [12];
  if (count === 2) return [7, 5];
  if (count === 3) return [12, 6, 6];
  if (count === 4) return [7, 5, 5, 7];
  if (count === 5) return [7, 5, 4, 4, 4];
  return [6, 6, 4, 4, 4, 12];
}

function renderInfographicBento(
  brand: ResolvedBrandContext,
  item: SingleVisualItem,
  theme: ThemeTokens,
  width: number,
  height: number
): string {
  const dir = brand.direction;
  const isSquare = item.format === 'post-square';
  const isStory = item.format === 'story';
  const variant = item.bentoVariant ?? (item.comparisonRows?.length || item.roadmapSteps?.length ? 'hybrid' : 'grid');

  const cells = normalizeBentoCells(item, dir);
  const spans = computeAutoSpans(cells);
  const hasComparison = Boolean(item.comparisonRows?.length);
  const hasRoadmap = Boolean(item.roadmapSteps?.length);
  const maxCells = isSquare && (hasComparison || hasRoadmap) ? 2 : isSquare ? 4 : cells.length;
  const visibleCells = cells.slice(0, maxCells);
  const visibleSpans =
    visibleCells.length === cells.length ? spans : computeAutoSpans(visibleCells);

  const bentoGridHtml =
    variant !== 'roadmap' && variant !== 'comparison' || visibleCells.length > 0
      ? `
      <div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:${isSquare ? 12 : 14}px;">
        ${visibleCells
          .map((cell, idx) => {
            const span = visibleSpans[idx] ?? 6;
            const isHeroSpan = span >= 7 && Boolean(cell.value);
            return `
            <div style="
              grid-column:span ${span};
              background:${cell.accent ? theme.elevatedBg : theme.cardBg};
              border:1px solid ${cell.accent ? hexToRgba(theme.accent, 0.35) : theme.cardBorder};
              border-radius:18px;
              padding:${isSquare ? '16px 18px' : '20px 22px'};
              display:flex;
              flex-direction:column;
              justify-content:space-between;
              gap:10px;
            ">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="width:36px;height:36px;border-radius:10px;background:${theme.accentSoft};display:flex;align-items:center;justify-content:center;">
                  ${renderVectorIcon(cell.icon, theme.accent, 19, idx)}
                </div>
                ${
                  cell.tag
                    ? `<span class="studio-mono" style="font-size:12px;font-weight:700;color:${theme.accent};">${escapeHtml(cell.tag)}</span>`
                    : `<span class="studio-mono" style="font-size:12px;font-weight:700;color:${theme.muted};">0${idx + 1}</span>`
                }
              </div>
              <div style="display:flex;flex-direction:column;gap:5px;">
                ${
                  cell.value
                    ? `<div class="studio-mono" style="font-size:${isHeroSpan ? 36 : 30}px;font-weight:800;line-height:1.05;color:${cell.accent ? theme.accent : theme.ink};">${escapeHtml(cell.value)}</div>`
                    : ''
                }
                <div class="studio-heading" style="font-size:${isSquare ? 19 : 21}px;font-weight:700;line-height:1.3;color:${theme.ink};">${formatBidiText(cell.title, dir)}</div>
                ${
                  cell.body
                    ? `<div style="font-size:${isSquare ? 15 : 16}px;font-weight:400;line-height:1.48;color:${theme.muted};">${formatBidiText(cell.body, dir)}</div>`
                    : ''
                }
              </div>
            </div>`;
          })
          .join('')}
      </div>`
      : '';

  const headers = item.comparisonHeaders ?? [
    dir === 'rtl' ? 'المعيار' : 'Criterion',
    dir === 'rtl' ? 'التقليدي' : 'Legacy',
    brand.officialName,
  ];
  const compRows = (item.comparisonRows ?? []).slice(0, isSquare ? 3 : 4);
  const comparisonHtml =
    compRows.length > 0
      ? `
      <div style="background:${theme.cardBg};border:1px solid ${theme.cardBorder};border-radius:18px;overflow:hidden;">
        <div style="display:grid;grid-template-columns:1.15fr 0.85fr 1fr;gap:12px;padding:12px 20px;background:${theme.badgeBg};border-bottom:1px solid ${theme.hairline};font-size:14px;font-weight:700;color:${theme.muted};">
          <span>${formatBidiText(headers[0] ?? '', dir)}</span>
          <span>${formatBidiText(headers[1] ?? '', dir)}</span>
          <span style="color:${theme.accent};">${formatBidiText(headers[2] ?? '', dir)}</span>
        </div>
        ${compRows
          .map(
            (row, idx) => `
          <div style="display:grid;grid-template-columns:1.15fr 0.85fr 1fr;gap:12px;align-items:center;padding:12px 20px;${
            idx < compRows.length - 1 ? `border-bottom:1px solid ${theme.hairline};` : ''
          }">
            <span style="font-size:17px;font-weight:600;color:${theme.ink};">${formatBidiText(row.label, dir)}</span>
            <span style="font-size:16px;color:${theme.muted};">${formatBidiText(row.standard, dir)}</span>
            <div style="display:flex;align-items:center;gap:8px;">
              ${renderVectorIcon('check', theme.accent, 16, idx)}
              <span style="font-size:16px;font-weight:700;color:${theme.ink};">${formatBidiText(row.benchmark, dir)}</span>
            </div>
          </div>`
          )
          .join('')}
      </div>`
      : '';

  const roadmapSteps = (item.roadmapSteps ?? []).slice(0, 4);
  const roadmapHtml =
    roadmapSteps.length > 0
      ? `
      <div style="background:${theme.cardBg};border:1px solid ${theme.cardBorder};border-radius:18px;padding:16px 20px;display:grid;grid-template-columns:repeat(${roadmapSteps.length},minmax(0,1fr));gap:14px;position:relative;">
        ${roadmapSteps
          .map(
            (step, idx) => `
          <div style="display:flex;flex-direction:column;gap:8px;position:relative;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="studio-mono" style="font-size:12px;font-weight:700;padding:4px 9px;border-radius:999px;background:${theme.accentSoft};color:${theme.accent};">${escapeHtml(step.step ?? `0${idx + 1}`)}</span>
              ${idx < roadmapSteps.length - 1 ? `<span style="flex:1;height:1px;background:${theme.hairline};"></span>` : ''}
            </div>
            <div style="font-size:17px;font-weight:700;color:${theme.ink};line-height:1.3;">${formatBidiText(step.title, dir)}</div>
            ${
              step.detail
                ? `<div style="font-size:14px;color:${theme.muted};line-height:1.45;">${formatBidiText(step.detail, dir)}</div>`
                : ''
            }
          </div>`
          )
          .join('')}
      </div>`
      : '';

  const backdropSvg = `
    <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="position:absolute;inset:0;pointer-events:none;z-index:0;">
      <line x1="88" y1="0" x2="88" y2="${height}" stroke="${theme.ink}" stroke-opacity="0.05" stroke-width="1"/>
      <line x1="${width - 88}" y1="0" x2="${width - 88}" y2="${height}" stroke="${theme.ink}" stroke-opacity="0.05" stroke-width="1"/>
    </svg>
  `;

  return `
    ${backdropSvg}
    <div style="position:relative;z-index:2;">
      ${renderBrandHeader(brand, theme, {
        pillText: item.tag ?? (dir === 'rtl' ? 'دليل مرجعي' : 'BLUEPRINT'),
      })}
    </div>
    <section style="position:relative;z-index:2;margin:auto 0;display:flex;flex-direction:column;gap:${isSquare ? 14 : isStory ? 24 : 18}px;">
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${
          item.eyebrow
            ? `<div style="display:inline-flex;align-items:center;gap:10px;">
                 <span style="width:24px;height:2px;background:${theme.accent};display:inline-block;"></span>
                 <span style="font-size:18px;font-weight:600;color:${theme.accent};">${formatBidiText(item.eyebrow, dir)}</span>
               </div>`
            : ''
        }
        <h1 class="studio-heading" style="margin:0;font-size:${isSquare ? 40 : isStory ? 54 : 46}px;font-weight:${dir === 'rtl' ? 700 : 800};line-height:1.2;color:${theme.ink};">${formatBidiText(item.headline, dir)}</h1>
        ${
          item.body || item.subheadline
            ? `<p class="studio-body" style="margin:0;font-size:${isSquare ? 19 : 21}px;line-height:1.5;color:${theme.muted};">${formatBidiText(item.body ?? item.subheadline ?? '', dir)}</p>`
            : ''
        }
      </div>
      ${bentoGridHtml}
      ${comparisonHtml}
      ${roadmapHtml}
    </section>
    <div style="position:relative;z-index:2;">
      ${renderBrandFooter(brand, theme, item.footerNote ?? brand.officialName, `${width}×${height} · BENTO`)}
    </div>
  `;
}

function buildSingleHtml(
  brand: ResolvedBrandContext,
  item: SingleVisualItem,
  overridesCss: string
): { html: string; width: number; height: number } {
  const { width, height } = FORMAT_DIMENSIONS[item.format];
  const theme = resolveTheme(brand.palette, item.themeVariant ?? 'dark');
  const isStory = item.format === 'story';
  const isSquare = item.format === 'post-square';
  const padX = 88;
  const padTop = isStory ? 192 : isSquare ? 78 : 88;
  const padBottom = isStory ? 200 : isSquare ? 76 : 84;
  const dir = brand.direction;

  const family = resolveSingleFamily(item);
  let innerHtml = '';
  if (family === 'saas-showcase') {
    innerHtml = renderSaasShowcase(brand, item, theme, width, height);
  } else if (family === 'infographic-bento') {
    innerHtml = renderInfographicBento(brand, item, theme, width, height);
  } else {
    innerHtml = renderEditorialLuxury(brand, item, theme, width, height);
  }

  const html = `<!doctype html>
  <html lang="${brand.locale}" dir="${dir}">
  <head>
    <meta charset="utf-8" />
    ${buildBaseStyles(brand, '')}
    <style id="golden-middle-base">${buildGoldenMiddleCss()}</style>
    ${overridesCss ? `<style id="order-overrides">${overridesCss}</style>` : ''}
  </head>
  <body>
    <main id="canvas" class="studio-root" dir="${dir}" style="
      position:relative;
      width:${width}px;
      height:${height}px;
      background:${theme.canvasBg};
      color:${theme.ink};
      padding:${padTop}px ${padX}px ${padBottom}px ${padX}px;
      display:flex;
      flex-direction:column;
      justify-content:space-between;
      overflow:hidden;
    ">
      ${innerHtml}
    </main>
  </body>
  </html>`;

  return { html, width, height };
}

function buildPanoramicSvgLayer(
  totalWidth: number,
  slideWidth: number,
  slideHeight: number,
  totalSlides: number,
  theme: ThemeTokens
): string {
  const baseWaveY = Math.round(slideHeight * 0.56);
  const amplitude = 76;

  // Build continuous C1 cubic Bezier path across all N slides
  const primaryWaveSegs: string[] = [`M 0 ${baseWaveY}`];
  const secondaryWaveSegs: string[] = [`M 0 ${baseWaveY + 34}`];
  for (let i = 0; i < totalSlides; i++) {
    const x0 = i * slideWidth;
    const x1 = x0 + slideWidth;
    const cp1x = x0 + slideWidth * 0.35;
    const cp2x = x0 + slideWidth * 0.65;
    const sign = i % 2 === 0 ? -1 : 1;
    const yPeak = baseWaveY + sign * amplitude;
    primaryWaveSegs.push(`C ${cp1x} ${yPeak}, ${cp2x} ${baseWaveY - sign * amplitude * 0.55}, ${x1} ${baseWaveY}`);
    secondaryWaveSegs.push(
      `C ${cp1x} ${yPeak + 34}, ${cp2x} ${baseWaveY + 34 - sign * amplitude * 0.55}, ${x1} ${baseWaveY + 34}`
    );
  }

  // Seam-straddling geometric nodes at exact boundaries x = k * slideWidth (k = 1..N-1)
  const seamNodes = Array.from({ length: totalSlides - 1 }, (_, k) => {
    const seamX = (k + 1) * slideWidth;
    return `
      <g transform="translate(${seamX}, ${baseWaveY})">
        <circle cx="0" cy="0" r="144" fill="none" stroke="${theme.ink}" stroke-opacity="0.06" stroke-width="1"/>
        <circle cx="0" cy="0" r="88" fill="none" stroke="${theme.accent}" stroke-opacity="0.24" stroke-width="1.5"/>
        <line x1="-116" y1="0" x2="116" y2="0" stroke="${theme.accent}" stroke-opacity="0.4" stroke-width="1.5"/>
        <polygon points="0,-16 16,0 0,16 -16,0" fill="${theme.canvasBg}" stroke="${theme.accent}" stroke-width="1.8" stroke-opacity="0.72"/>
        <circle cx="0" cy="0" r="4.5" fill="${theme.accent}" fill-opacity="0.85"/>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${totalWidth} ${slideHeight}" width="${totalWidth}" height="${slideHeight}" style="position:absolute;inset:0;pointer-events:none;z-index:1;">
      <line x1="0" y1="62" x2="${totalWidth}" y2="62" stroke="${theme.ink}" stroke-opacity="0.06" stroke-width="1"/>
      <line x1="0" y1="${slideHeight - 134}" x2="${totalWidth}" y2="${slideHeight - 134}" stroke="${theme.ink}" stroke-opacity="0.08" stroke-width="1"/>
      <path d="${primaryWaveSegs.join(' ')}" fill="none" stroke="${theme.accent}" stroke-width="2" stroke-opacity="0.32"/>
      <path d="${secondaryWaveSegs.join(' ')}" fill="none" stroke="${theme.ink}" stroke-width="1" stroke-opacity="0.09"/>
      ${seamNodes}
    </svg>
  `;
}

function buildCarouselHtml(
  brand: ResolvedBrandContext,
  item: CarouselVisualItem,
  overridesCss: string
): { html: string; slideWidth: number; slideHeight: number; totalWidth: number } {
  const { width: slideWidth, height: slideHeight } = FORMAT_DIMENSIONS[item.slideFormat];
  const totalSlides = item.slides.length;
  const totalWidth = slideWidth * totalSlides;
  const theme = resolveTheme(brand.palette, item.themeVariant ?? 'dark');
  const dir = brand.direction;

  const slidesHtml = item.slides
    .map((slide, idx) => {
      const slideNum = String(idx + 1).padStart(2, '0');
      const totalStr = String(totalSlides).padStart(2, '0');
      const mediaUrl = slide.media ? `http://studio.local/media/${slide.media}` : null;
      const isLast = idx === totalSlides - 1;
      const isGoldenPhotoCover = Boolean(mediaUrl && item.slideFormat === 'post-portrait');

      const progressPills = Array.from({ length: totalSlides }, (_, segIdx) => {
        const active = segIdx === idx;
        return `<span style="width:${active ? 34 : 12}px;height:5px;border-radius:999px;background:${active ? theme.accent : theme.hairline};display:inline-block;"></span>`;
      }).join('');

      const swipeIndicatorSvg = isLast
        ? renderVectorIcon('check', theme.accent, 18, 0)
        : dir === 'rtl'
          ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>`
          : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>`;

      if (isGoldenPhotoCover && mediaUrl) {
        const coverH1Size = computeGoldenH1Size(slide.headline);
        return `
          <article data-slide-index="${idx}" dir="${dir}" style="
            position:relative;
            width:${slideWidth}px;
            height:${slideHeight}px;
            flex:0 0 ${slideWidth}px;
            padding:50px 88px 50px 88px;
            display:flex;
            flex-direction:column;
            justify-content:space-between;
            overflow:hidden;
          ">
            ${renderGoldenPlateLayer({
              mediaUrl,
              isLight: theme.isLight,
              plateOffsetY: slide.plateOffsetY ?? 0,
            })}
            <div style="position:relative;z-index:5;">
              ${renderBrandHeader(brand, theme, {
                pillText: slide.tag ?? slide.badge ?? item.ribbonText,
                seriesCode: item.seriesCode,
              })}
            </div>
            <section class="gm-upper-stage" style="--gm-h1-size:${coverH1Size}px;">
              <div class="gm-head-block${theme.isLight ? '' : ' gm-head-block--anchored-dark'}">
                <h2 class="studio-heading gm-h1" style="color:${theme.ink};">${formatBidiText(slide.headline, dir)}</h2>
                ${
                  slide.subheadline
                    ? `<p class="studio-body gm-lead" style="color:${theme.muted};">${formatBidiText(slide.subheadline, dir)}</p>`
                    : ''
                }
              </div>
            </section>
            <footer style="position:relative;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:20px;padding-top:16px;border-top:1px solid ${theme.hairline};width:100%;">
              <span style="font-size:19px;font-weight:500;color:${theme.muted};">${formatBidiText(item.ribbonText ?? brand.officialName, dir)}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                ${progressPills}
              </div>
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="studio-mono" style="font-size:16px;font-weight:700;color:${theme.accent};">${slideNum} / ${totalStr}</span>
                ${swipeIndicatorSvg}
              </div>
            </footer>
          </article>
        `;
      }

      const headlineFontSize = idx === 0 ? computeGoldenH1Size(slide.headline) : 62;
      const headlineLineHeight = idx === 0 ? 1.25 : 1.24;

      return `
        <article data-slide-index="${idx}" dir="${dir}" style="
          position:relative;
          width:${slideWidth}px;
          height:${slideHeight}px;
          flex:0 0 ${slideWidth}px;
          padding:50px 88px 50px 88px;
          display:flex;
          flex-direction:column;
          justify-content:space-between;
        ">
          <div style="position:relative;z-index:2;">
            ${renderBrandHeader(brand, theme, {
              pillText: slide.tag ?? slide.badge ?? item.ribbonText,
              seriesCode: item.seriesCode,
            })}
          </div>

          <div style="position:relative;z-index:2;display:flex;flex-direction:column;gap:30px;margin:auto 0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;">
              ${
                slide.eyebrow
                  ? `<div style="display:inline-flex;align-items:center;gap:12px;">
                       <span style="width:28px;height:2px;background:${theme.accent};display:inline-block;"></span>
                       <span style="font-size:21px;font-weight:600;color:${theme.accent};">${formatBidiText(slide.eyebrow, dir)}</span>
                     </div>`
                  : `<span class="studio-mono" style="font-size:16px;font-weight:700;color:${theme.accent};">${slideNum} / ${totalStr}</span>`
              }
              ${
                slide.icon
                  ? `<div style="width:44px;height:44px;border-radius:12px;background:${theme.accentSoft};border:1px solid ${hexToRgba(theme.accent, 0.28)};display:flex;align-items:center;justify-content:center;">
                       ${renderVectorIcon(slide.icon, theme.accent, 22, idx)}
                     </div>`
                  : ''
              }
            </div>

            ${
              slide.metric
                ? `<div style="padding:30px 32px;border-radius:22px;background:${theme.elevatedBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:10px;">
                     <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;">
                       <span class="studio-mono" style="font-size:78px;font-weight:800;line-height:1;color:${theme.accent};">${escapeHtml(slide.metric.value)}</span>
                       ${
                         slide.metric.delta
                           ? `<span class="studio-mono" style="font-size:14px;font-weight:700;padding:5px 12px;border-radius:999px;background:${theme.accentSoft};color:${theme.accent};">${escapeHtml(slide.metric.delta)}</span>`
                           : ''
                       }
                     </div>
                     <span class="studio-heading" style="font-size:28px;font-weight:700;color:${theme.ink};">${formatBidiText(slide.metric.label, dir)}</span>
                   </div>`
                : ''
            }

            <h2 class="studio-heading" style="margin:0;font-size:${headlineFontSize}px;font-weight:${dir === 'rtl' ? 700 : 800};line-height:${headlineLineHeight};color:${theme.ink};">${formatBidiText(slide.headline, dir)}</h2>

            ${
              slide.subheadline
                ? `<p class="studio-heading" style="margin:0;font-size:29px;font-weight:500;line-height:1.54;color:${theme.ink};opacity:0.9;">${formatBidiText(slide.subheadline, dir)}</p>`
                : ''
            }

            ${
              mediaUrl
                ? `<div style="width:100%;height:260px;border-radius:18px;overflow:hidden;border:1px solid ${theme.cardBorder};">
                     <img src="${mediaUrl}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" />
                   </div>`
                : ''
            }

            ${
              slide.body
                ? `<p class="studio-body" style="margin:0;font-size:28px;font-weight:400;line-height:1.52;color:${theme.muted};">${formatBidiText(slide.body, dir)}</p>`
                : ''
            }

            ${
              slide.highlights && slide.highlights.length > 0
                ? `<div style="display:flex;flex-direction:column;gap:14px;">
                     ${slide.highlights
                       .map(
                         (hl, hIdx) => `
                       <div style="display:flex;align-items:center;gap:14px;padding:16px 20px;border-radius:14px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};">
                         ${renderVectorIcon('check', theme.accent, 20, hIdx)}
                         <span style="font-size:28px;font-weight:500;line-height:1.5;color:${theme.ink};">${formatBidiText(hl, dir)}</span>
                       </div>`
                       )
                       .join('')}
                   </div>`
                : ''
            }
          </div>

          <footer style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:20px;padding-top:16px;border-top:1px solid ${theme.hairline};width:100%;">
            <span style="font-size:19px;font-weight:500;color:${theme.muted};">${formatBidiText(item.ribbonText ?? brand.officialName, dir)}</span>
            <div style="display:flex;align-items:center;gap:6px;">
              ${progressPills}
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="studio-mono" style="font-size:16px;font-weight:700;color:${theme.accent};">${slideNum} / ${totalStr}</span>
              ${swipeIndicatorSvg}
            </div>
          </footer>
        </article>
      `;
    })
    .join('');

  const html = `<!doctype html>
  <html lang="${brand.locale}" dir="${dir}">
  <head>
    <meta charset="utf-8" />
    ${buildBaseStyles(brand, '')}
    <style id="golden-middle-base">${buildGoldenMiddleCss()}</style>
    ${overridesCss ? `<style id="order-overrides">${overridesCss}</style>` : ''}
  </head>
  <body>
    <main id="carousel-strip" class="studio-root" dir="ltr" style="
      position:relative;
      width:${totalWidth}px;
      height:${slideHeight}px;
      background:${theme.canvasBg};
      color:${theme.ink};
      display:flex;
      flex-direction:row;
      overflow:hidden;
    ">
      ${buildPanoramicSvgLayer(totalWidth, slideWidth, slideHeight, totalSlides, theme)}
      ${slidesHtml}
    </main>
  </body>
  </html>`;

  return { html, slideWidth, slideHeight, totalWidth };
}

export interface BespokeCarouselRenderContext {
  brand: ResolvedBrandContext;
  item: CarouselVisualItem;
  theme: ThemeTokens;
  slideWidth: number;
  slideHeight: number;
  totalWidth: number;
  overridesCss: string;
  formatBidiText: typeof formatBidiText;
  escapeHtml: typeof escapeHtml;
  buildBaseStyles: typeof buildBaseStyles;
  renderVectorIcon: typeof renderVectorIcon;
  computeGoldenH1Size: typeof computeGoldenH1Size;
  buildGoldenMiddleCss: typeof buildGoldenMiddleCss;
  renderGoldenPlateLayer: typeof renderGoldenPlateLayer;
}

export interface BespokeSingleRenderContext {
  brand: ResolvedBrandContext;
  item: SingleVisualItem;
  theme: ThemeTokens;
  width: number;
  height: number;
  overridesCss: string;
  formatBidiText: typeof formatBidiText;
  escapeHtml: typeof escapeHtml;
  buildBaseStyles: typeof buildBaseStyles;
  renderVectorIcon: typeof renderVectorIcon;
  computeGoldenH1Size: typeof computeGoldenH1Size;
  buildGoldenMiddleCss: typeof buildGoldenMiddleCss;
  renderGoldenPlateLayer: typeof renderGoldenPlateLayer;
}

interface BespokeVisualModule {
  renderBespokeCarousel?: (ctx: BespokeCarouselRenderContext) => string | Promise<string>;
  renderBespokeSingle?: (ctx: BespokeSingleRenderContext) => string | Promise<string>;
}

async function loadBespokeModule(
  repoRoot: string,
  componentFile: string,
  cache: Map<string, BespokeVisualModule>
): Promise<BespokeVisualModule> {
  const activeDir = path.resolve(repoRoot, 'orders', 'active', 'visual');
  const absPath = path.resolve(activeDir, componentFile);
  if (!absPath.startsWith(activeDir + path.sep)) {
    throw new Error(`Invalid bespoke component path outside orders/active/visual: ${componentFile}`);
  }
  const existing = cache.get(absPath);
  if (existing) return existing;

  const modUrl = `${pathToFileURL(absPath).href}?t=${Date.now()}`;
  const loaded = (await import(modUrl)) as BespokeVisualModule;
  cache.set(absPath, loaded);
  return loaded;
}

export async function renderSocialBatch(params: {
  browser: Browser;
  repoRoot: string;
  order: SocialBatchOrder;
  brand: ResolvedBrandContext;
  overridesCss: string;
}): Promise<RenderedSlideCapture[]> {
  const { browser, repoRoot, order, brand, overridesCss } = params;
  const captures: RenderedSlideCapture[] = [];
  const tokensCache = new Map<string, BrandTokens>([[brand.brandId, brand.tokens]]);
  const bespokeCache = new Map<string, BespokeVisualModule>();
  let slideSeq = 1;

  for (const item of order.items) {
    if (item.kind === 'brand-book') {
      continue;
    }

    const targetBrandId = item.brand ?? brand.brandId;
    let targetTokens = tokensCache.get(targetBrandId);
    if (!targetTokens) {
      const tokensRaw = await readFile(
        path.join(repoRoot, 'brands', targetBrandId, 'tokens.json'),
        'utf8'
      );
      targetTokens = JSON.parse(tokensRaw) as BrandTokens;
      tokensCache.set(targetBrandId, targetTokens);
    }

    const itemLocale = item.locale ?? (item.brand ? targetTokens.defaultLocale : brand.locale);
    const itemDivision = item.brand ? item.division : (item.division ?? brand.divisionId);
    const itemBrand =
      item.brand || item.locale || item.division
        ? resolveBrandContext(targetTokens, itemLocale, itemDivision)
        : brand;

    if (item.kind === 'seamless-carousel') {
      const { width: slideWidth, height: slideHeight } = FORMAT_DIMENSIONS[item.slideFormat];
      const totalWidth = slideWidth * item.slides.length;
      const theme = resolveTheme(itemBrand.palette, item.themeVariant ?? 'dark');

      let html = '';
      let isBespoke = false;
      if (item.component) {
        const mod = await loadBespokeModule(repoRoot, item.component, bespokeCache);
        if (typeof mod.renderBespokeCarousel === 'function') {
          html = await mod.renderBespokeCarousel({
            brand: itemBrand,
            item,
            theme,
            slideWidth,
            slideHeight,
            totalWidth,
            overridesCss,
            formatBidiText,
            escapeHtml,
            buildBaseStyles,
            renderVectorIcon,
            computeGoldenH1Size,
            buildGoldenMiddleCss,
            renderGoldenPlateLayer,
          });
          isBespoke = true;
        }
      }
      if (!html) {
        html = buildCarouselHtml(itemBrand, item, overridesCss).html;
      }

      const context = await createStudioContext(browser, repoRoot, {
        width: totalWidth,
        height: slideHeight,
      });
      try {
        const page = await context.newPage();
        await loadHtmlReady(page, html);
        for (let i = 0; i < item.slides.length; i++) {
          const buffer = await page.screenshot({
            type: 'png',
            clip: {
              x: i * slideWidth,
              y: 0,
              width: slideWidth,
              height: slideHeight,
            },
          });
          const slideNo = String(i + 1).padStart(2, '0');
          captures.push({
            index: slideSeq++,
            filename: `${item.id}_slide-${slideNo}.png`,
            label: `${item.id} #${slideNo} [${itemBrand.locale}/${itemBrand.direction}]`,
            formatLabel: `${isBespoke ? 'hero-bespoke · ' : ''}seamless-carousel (${slideWidth * 2}×${slideHeight * 2} @2x)`,
            logicalWidth: slideWidth,
            logicalHeight: slideHeight,
            pixelWidth: slideWidth * 2,
            pixelHeight: slideHeight * 2,
            buffer,
          });
        }
      } finally {
        await context.close();
      }
    } else {
      const family = resolveSingleFamily(item);
      const { width, height } = FORMAT_DIMENSIONS[item.format];
      const theme = resolveTheme(itemBrand.palette, item.themeVariant ?? 'dark');

      let html = '';
      let isBespoke = false;
      if (item.component) {
        const mod = await loadBespokeModule(repoRoot, item.component, bespokeCache);
        if (typeof mod.renderBespokeSingle === 'function') {
          html = await mod.renderBespokeSingle({
            brand: itemBrand,
            item,
            theme,
            width,
            height,
            overridesCss,
            formatBidiText,
            escapeHtml,
            buildBaseStyles,
            renderVectorIcon,
            computeGoldenH1Size,
            buildGoldenMiddleCss,
            renderGoldenPlateLayer,
          });
          isBespoke = true;
        }
      }
      if (!html) {
        html = buildSingleHtml(itemBrand, item, overridesCss).html;
      }

      const context = await createStudioContext(browser, repoRoot, { width, height });
      try {
        const page = await context.newPage();
        await loadHtmlReady(page, html);
        const buffer = await page.locator('#canvas').screenshot({ type: 'png' });
        captures.push({
          index: slideSeq++,
          filename: `${item.id}.png`,
          label: `${item.id} [${itemBrand.locale}/${itemBrand.direction}]`,
          formatLabel: `${isBespoke ? 'hero-bespoke' : family} · ${item.format} (${width * 2}×${height * 2} @2x)`,
          logicalWidth: width,
          logicalHeight: height,
          pixelWidth: width * 2,
          pixelHeight: height * 2,
          buffer,
        });
      } finally {
        await context.close();
      }
    }
  }

  return captures;
}
