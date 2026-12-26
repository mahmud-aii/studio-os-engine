import type { Browser } from 'playwright';
import { createStudioContext, loadHtmlReady } from '../browser.js';
import { renderVectorIcon } from '../icons.js';
import {
  buildBaseStyles,
  escapeHtml,
  formatBidiText,
  hexToRgba,
  resolveTheme,
} from '../typography.js';
import type { BrandBookOrder, RenderedSlideCapture, ResolvedBrandContext } from '../types.js';

const PAGE_W = 1600;
const PAGE_H = 1131;
const TOTAL_PAGES = 6;

function parseArtDirectionCoreRules(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const rules: string[] = [];
  let inCore = false;
  for (const line of lines) {
    if (line.startsWith('## Core Rules')) {
      inCore = true;
      continue;
    }
    if (line.startsWith('## ')) {
      inCore = false;
      continue;
    }
    if (inCore && line.trim().startsWith('- ')) {
      rules.push(line.trim().slice(2).replace(/`/g, ''));
    }
  }
  return rules;
}

function isNegativeRule(rule: string): boolean {
  return /^(never|do not|don't|avoid|prohibit)\b/i.test(rule.trim());
}

function renderRuleText(rule: string): { ruleDir: 'rtl' | 'ltr'; html: string } {
  const clean = rule.replace(/`/g, '').trim();
  const hasArabic = /[\u0600-\u06FF]/.test(clean);
  if (!hasArabic) {
    return { ruleDir: 'ltr', html: escapeHtml(clean) };
  }
  return { ruleDir: 'rtl', html: formatBidiText(clean, 'rtl') };
}

function buildBrandBookHtml(
  brand: ResolvedBrandContext,
  order: BrandBookOrder,
  artDirectionMd: string,
  overridesCss: string
): string {
  const theme = resolveTheme(brand.palette, order.themeVariant ?? 'dark');
  const dir = brand.direction;
  const isAr = brand.direction === 'rtl';
  const version = order.version ?? 'v2.0';
  const activeLogoUrl = theme.isLight ? brand.logoOnLightUrl : brand.logoOnDarkUrl;
  const activeMarkUrl = theme.isLight ? brand.markOnLightUrl : brand.markOnDarkUrl;
  // When the lockup already carries the wordmark, pair the bare mark with live text instead.
  const headerLogoUrl = brand.logoIncludesWordmark ? activeMarkUrl : activeLogoUrl;
  const comparisonAccent = brand.palette.comparisonAccent;
  const comparisonSoft =
    brand.palette.comparisonSoft ?? (comparisonAccent ? hexToRgba(comparisonAccent, 0.1) : undefined);

  const coreRules = parseArtDirectionCoreRules(artDirectionMd);
  const parsedDos = coreRules.filter((r) => !isNegativeRule(r));
  const parsedDonts = coreRules.filter((r) => isNegativeRule(r));

  const dos = (order.sections?.dos?.length ? order.sections.dos : parsedDos).slice(0, 5);
  if (dos.length === 0) {
    dos.push(
      'Enforce letter-spacing: 0px on all Arabic script headlines and body text.',
      'Bind every deliverable to its exact locale SVG lockup (*-ar.svg vs *-ltr.svg).',
      'Maintain >= 80px horizontal margins and >= 180px safe zones on 9:16 stories.',
      'Wrap embedded Latin tokens, handles, and metrics inside <bdi dir="ltr">.'
    );
  }

  const defaultDonts = [
    ...parsedDonts,
    'Never apply positive letter-spacing or loose tracking to Arabic cursive glyphs.',
    'Do not exceed palette maxAccentRatio surface cap (<= 5%).',
    'Never place fake web CTA buttons or promotional stickers on editorial graphics.',
    'Never mix RTL Arabic SVG lockups into LTR English or Turkish layouts.',
  ];
  const uniqueDonts = Array.from(new Set(defaultDonts.map((s) => s.trim())));
  const donts = (order.sections?.donts?.length ? order.sections.donts : uniqueDonts).slice(0, 5);

  const arFallbackHeadline = brand.tokens.glossary.ar?.tagline
    ? `${brand.tokens.glossary.ar.officialName} — ${brand.tokens.glossary.ar.tagline}`
    : brand.tokens.glossary.ar?.officialName ?? 'معيار الهوية البصرية الموحّد';

  const sampleHeadlines = order.sections?.sampleHeadlines?.length
    ? order.sections.sampleHeadlines
    : [
        arFallbackHeadline,
        `${brand.displayName} Global Architecture`,
      ];

  const defaultChapters = isAr
    ? [
        'الغلاف والمنظومة',
        'جوهر العلامة والمسرد الرسمي',
        'الشعارات وشبكة المساحة الآمنة',
        'هندسة الألوان ونسب الاستخدام',
        'مقياس الخطوط متعدد اللغات',
        'قواعد التوجيه الفني والتدقيق',
      ]
    : [
        'Cover & Identity Architecture',
        'Brand Essence & Multilingual Glossary',
        'Primary & Division Lockups + Clearspace',
        'Color Architecture & Usage Ratios',
        'Multilingual Typography Scale',
        'Art Direction Do’s & Don’ts',
      ];
  const chapters =
    order.sections?.chapters?.length === TOTAL_PAGES ? order.sections.chapters : defaultChapters;

  const pageShell = (pageIndex: number, titleText: string, bodyHtml: string) => `
    <section class="book-page" data-page-index="${pageIndex}" dir="${dir}" style="
      width:${PAGE_W}px;
      height:${PAGE_H}px;
      background:${theme.canvasBg};
      color:${theme.ink};
      padding:62px 84px;
      display:flex;
      flex-direction:column;
      justify-content:space-between;
      position:relative;
      overflow:hidden;
      page-break-after:always;
    ">
      <svg viewBox="0 0 ${PAGE_W} ${PAGE_H}" width="${PAGE_W}" height="${PAGE_H}" style="position:absolute;inset:0;pointer-events:none;z-index:0;">
        <line x1="84" y1="0" x2="84" y2="${PAGE_H}" stroke="${theme.ink}" stroke-opacity="0.045" stroke-width="1"/>
        <line x1="${PAGE_W - 84}" y1="0" x2="${PAGE_W - 84}" y2="${PAGE_H}" stroke="${theme.ink}" stroke-opacity="0.045" stroke-width="1"/>
      </svg>

      <header style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid ${theme.hairline};padding-bottom:20px;">
        <div style="display:flex;align-items:center;gap:14px;">
          <img src="${headerLogoUrl}" alt="" style="height:36px;width:auto;display:block;" />
          <span class="studio-heading" style="font-size:21px;font-weight:700;color:${theme.ink};">${formatBidiText(brand.officialName, dir)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:16px;">
          <span style="font-size:17px;font-weight:600;color:${theme.muted};">${formatBidiText(titleText, dir)}</span>
          <span style="width:6px;height:6px;background:${theme.accent};display:inline-block;"></span>
          <span class="studio-mono" style="font-size:15px;font-weight:700;color:${theme.accent};">0${pageIndex + 1} / 0${TOTAL_PAGES}</span>
        </div>
      </header>

      <div style="position:relative;z-index:2;flex:1;display:flex;flex-direction:column;justify-content:center;padding:26px 0;">
        ${bodyHtml}
      </div>

      <footer style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;border-top:1px solid ${theme.hairline};padding-top:16px;font-size:15px;color:${theme.muted};">
        <span>${formatBidiText(order.title, dir)}</span>
        <span class="studio-mono">${escapeHtml(brand.brandId.toUpperCase())}${brand.divisionId ? ` / ${escapeHtml(brand.divisionId.toUpperCase())}` : ''} · A4 LANDSCAPE · ${escapeHtml(version)}</span>
      </footer>
    </section>
  `;

  // Page 1: Cover
  const page1 = pageShell(
    0,
    chapters[0],
    `
      <div style="display:grid;grid-template-columns:1.32fr 0.68fr;gap:48px;align-items:center;">
        <div style="display:flex;flex-direction:column;gap:24px;">
          <div style="display:inline-flex;align-items:center;gap:12px;">
            <span style="width:32px;height:2px;background:${theme.accent};display:inline-block;"></span>
            <span class="studio-mono" style="font-size:15px;font-weight:700;color:${theme.accent};">BRAND IDENTITY SYSTEM · ${escapeHtml(version)}</span>
          </div>
          <h1 class="studio-heading" style="margin:0;font-size:66px;font-weight:${dir === 'rtl' ? 700 : 800};line-height:1.14;color:${theme.ink};">${formatBidiText(order.title, dir)}</h1>
          ${
            order.subtitle
              ? `<p style="margin:0;font-size:25px;color:${theme.muted};line-height:1.5;">${formatBidiText(order.subtitle, dir)}</p>`
              : ''
          }
          ${
            order.sections?.mission
              ? `<p style="margin:0;font-size:20px;color:${theme.ink};opacity:0.86;line-height:1.62;border-inline-start:2px solid ${theme.accent};padding-inline-start:18px;">${formatBidiText(order.sections.mission, dir)}</p>`
              : ''
          }
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding-top:10px;border-top:1px solid ${theme.hairline};">
            ${chapters
              .map(
                (ch, idx) => `
              <div style="display:flex;align-items:baseline;gap:8px;">
                <span class="studio-mono" style="font-size:12px;font-weight:700;color:${theme.accent};">0${idx + 1}</span>
                <span style="font-size:14px;font-weight:500;color:${theme.muted};">${formatBidiText(ch, dir)}</span>
              </div>`
              )
              .join('')}
          </div>
        </div>
        <div style="padding:52px 44px;border-radius:26px;background:${theme.elevatedBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;">
          <img src="${activeLogoUrl}" alt="" style="height:${brand.logoIncludesWordmark ? 84 : 108}px;width:auto;max-width:100%;display:block;" />
          <div style="width:48px;height:2px;background:${theme.accent};"></div>
          <div style="text-align:center;display:flex;flex-direction:column;gap:8px;">
            ${
              brand.logoIncludesWordmark
                ? ''
                : `<div class="studio-heading" style="font-size:30px;font-weight:700;color:${theme.ink};">${formatBidiText(brand.officialName, dir)}</div>`
            }
            <div style="font-size:17px;color:${theme.muted};">${formatBidiText(brand.tagline, dir)}</div>
          </div>
        </div>
      </div>
    `
  );

  // Page 2: Brand Essence & Official Multilingual Glossary
  const pillars = order.sections?.pillars?.length
    ? order.sections.pillars
    : isAr
      ? [
          'دقة مؤسسية عابرة للحدود',
          'اتساق بصري ثنائي الاتجاه RTL/LTR',
          'انضباط طباعي وهندسي صارم',
        ]
      : [
          'Cross-Border Institutional Precision',
          'Bilingual RTL / LTR Visual Parity',
          'Token-Driven Editorial Discipline',
        ];

  const essenceText =
    order.sections?.essence ??
    order.sections?.mission ??
    brand.tagline ??
    brand.officialName;

  const divisionEntries = Object.entries(brand.tokens.divisions ?? {});
  const glossaryRows = [
    {
      key: brand.tokens.brandId.toUpperCase(),
      ar: brand.tokens.glossary.ar?.officialName ?? '—',
      tr: brand.tokens.glossary.tr?.officialName ?? '—',
      en: brand.tokens.glossary.en?.officialName ?? '—',
      accent: brand.tokens.palette.accent,
      isTagline: false,
    },
    ...divisionEntries.map(([divKey, divVal]) => ({
      key: divKey.toUpperCase(),
      ar: divVal.glossary?.ar?.officialName ?? brand.tokens.glossary.ar?.officialName ?? '—',
      tr: divVal.glossary?.tr?.officialName ?? divVal.displayName,
      en: divVal.glossary?.en?.officialName ?? divVal.displayName,
      accent: divVal.palette?.accent ?? brand.tokens.palette.accent,
      isTagline: false,
    })),
  ].slice(0, 6);
  const g = brand.tokens.glossary;
  if (divisionEntries.length === 0 && (g.ar?.tagline || g.tr?.tagline || g.en?.tagline)) {
    glossaryRows.push({
      key: 'TAGLINE',
      ar: g.ar?.tagline ?? '—',
      tr: g.tr?.tagline ?? '—',
      en: g.en?.tagline ?? '—',
      accent: brand.tokens.palette.lightAccent ?? brand.tokens.palette.accent,
      isTagline: true,
    });
  }

  const page2 = pageShell(
    1,
    chapters[1],
    `
      <div style="display:flex;flex-direction:column;gap:24px;">
        <div style="display:grid;grid-template-columns:1.1fr 0.9fr;gap:22px;">
          <div style="padding:26px 30px;border-radius:20px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:12px;">
            <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">BRAND ESSENCE &amp; POSITIONING</span>
            <p style="margin:0;font-size:21px;font-weight:600;line-height:1.55;color:${theme.ink};">${formatBidiText(essenceText, dir)}</p>
          </div>
          <div style="padding:26px 30px;border-radius:20px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:12px;">
            <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">STRATEGIC PILLARS</span>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${pillars
                .slice(0, 3)
                .map(
                  (p, idx) => `
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">0${idx + 1}</span>
                  <span style="font-size:17px;font-weight:500;color:${theme.ink};">${formatBidiText(p, dir)}</span>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>

        <div style="border-radius:20px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};overflow:hidden;">
          <div dir="ltr" style="display:grid;grid-template-columns:180px 1.15fr 1fr 1fr;gap:16px;padding:14px 26px;background:${theme.badgeBg};border-bottom:1px solid ${theme.hairline};font-size:13px;font-weight:700;color:${theme.muted};">
            <span class="studio-mono">${escapeHtml(order.sections?.glossaryHeader ?? 'UNIT / DIVISION')}</span>
            <span>ARABIC (AR · RTL)</span>
            <span>TURKISH (TR · LTR)</span>
            <span>ENGLISH (EN · LTR)</span>
          </div>
          ${glossaryRows
            .map(
              (row, i) => `
            <div dir="ltr" style="display:grid;grid-template-columns:180px 1.15fr 1fr 1fr;gap:16px;align-items:center;padding:14px 26px;${
              i < glossaryRows.length - 1 ? `border-bottom:1px solid ${theme.hairline};` : ''
            }">
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="width:9px;height:9px;border-radius:999px;background:${escapeHtml(row.accent)};flex-shrink:0;"></span>
                <span class="studio-mono" style="font-size:14px;font-weight:700;color:${theme.ink};">${escapeHtml(row.key)}</span>
              </div>
              <span dir="rtl" style="font-family:'${escapeHtml(brand.tokens.typography.scripts.arabic.heading)}',sans-serif;letter-spacing:0px;font-size:${row.isTagline ? 17 : 19}px;font-weight:${row.isTagline ? 500 : 700};line-height:1.5;color:${theme.ink};text-align:right;padding-right:28px;">${formatBidiText(row.ar, 'rtl')}</span>
              <span style="font-size:${row.isTagline ? 15 : 17}px;font-weight:${row.isTagline ? 500 : 600};line-height:1.45;color:${theme.ink};">${escapeHtml(row.tr)}</span>
              <span style="font-size:${row.isTagline ? 15 : 17}px;font-weight:${row.isTagline ? 500 : 600};line-height:1.45;color:${theme.muted};">${escapeHtml(row.en)}</span>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `
  );

  // Page 3: Primary & Division Logo Lockups + Clearspace Grid
  const lockupItems =
    divisionEntries.length > 0
      ? divisionEntries.slice(0, 6).map(([divKey, divVal]) => ({
          label: divVal.displayName,
          accent: divVal.palette?.accent ?? brand.palette.accent,
          arLogo: divVal.glossary?.ar?.logo ?? brand.tokens.glossary.ar?.logo ?? brand.logoRelativePath,
          ltrLogo: divVal.glossary?.en?.logo ?? brand.tokens.glossary.en?.logo ?? brand.logoRelativePath,
          key: divKey.toUpperCase(),
        }))
      : [
          {
            label: brand.officialName,
            accent: brand.palette.accent,
            arLogo: brand.tokens.glossary.ar?.logo ?? brand.logoRelativePath,
            ltrLogo: brand.tokens.glossary.en?.logo ?? brand.logoRelativePath,
            key: brand.brandId.toUpperCase(),
          },
        ];

  const singleBrandMarkMode = divisionEntries.length === 0 && brand.logoIncludesWordmark;
  const darkSurfaceHex = brand.palette.background;
  const lightSurfaceHex = brand.palette.lightBackground ?? '#F8FAFC';
  const CLEAR_LOGO_H = 68;
  const markScale = [96, 48, 32, 24, 16];
  const markScaleRow = (url: string, bg: string, labelColor: string, border: string, label: string) => `
    <div dir="ltr" style="display:flex;flex-direction:column;gap:12px;padding:16px 22px;border-radius:14px;background:${bg};border:1px solid ${border};">
      <span class="studio-mono" style="font-size:11px;font-weight:700;color:${labelColor};">${escapeHtml(label)}</span>
      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;">
        ${markScale
          .map(
            (s) => `
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <img src="${url}" alt="" style="width:${s}px;height:${s}px;display:block;" />
          <span class="studio-mono" style="font-size:11px;color:${labelColor};">${s}px</span>
        </div>`
          )
          .join('')}
      </div>
    </div>`;

  const singleBrandColumn = `
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div style="padding:20px 22px;border-radius:18px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:14px;">
            <div dir="ltr" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">PRIMARY LOCKUP · ONE LATIN WORDMARK FOR ${escapeHtml(
                brand.tokens.supportedLocales.map((l) => l.toUpperCase()).join(' / ')
              )}</span>
            </div>
            <div dir="ltr" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div style="padding:26px 18px;border-radius:12px;background:${lightSurfaceHex};border:1px solid rgba(15,23,42,0.12);display:flex;flex-direction:column;align-items:center;gap:14px;">
                <img src="${brand.logoOnLightUrl}" alt="" style="height:56px;width:auto;max-width:100%;display:block;" />
                <span class="studio-mono" style="font-size:11px;color:#5B6B7C;">ON LIGHT · ${escapeHtml(lightSurfaceHex)}</span>
              </div>
              <div style="padding:26px 18px;border-radius:12px;background:${darkSurfaceHex};border:1px solid rgba(255,255,255,0.12);display:flex;flex-direction:column;align-items:center;gap:14px;">
                <img src="${brand.logoOnDarkUrl}" alt="" style="height:56px;width:auto;max-width:100%;display:block;" />
                <span class="studio-mono" style="font-size:11px;color:#8FA1B2;">ON DARK · ${escapeHtml(darkSurfaceHex)}</span>
              </div>
            </div>
          </div>
          <div style="padding:20px 22px;border-radius:18px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:12px;">
            <span dir="ltr" class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">MARK POLARITY &amp; SCALE TEST · 96 → 16px</span>
            ${markScaleRow(brand.markOnLightUrl, lightSurfaceHex, '#5B6B7C', 'rgba(15,23,42,0.12)', 'MARK ON LIGHT')}
            ${markScaleRow(brand.markOnDarkUrl, darkSurfaceHex, '#8FA1B2', 'rgba(255,255,255,0.12)', 'MARK ON DARK')}
          </div>
        </div>`;

  const page3 = pageShell(
    2,
    chapters[2],
    `
      <div style="display:grid;grid-template-columns:0.86fr 1.14fr;gap:28px;align-items:stretch;">
        <!-- Clearspace Construction Blueprint -->
        <div style="padding:28px;border-radius:22px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;justify-content:space-between;gap:20px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">CLEARSPACE BLUEPRINT · 0.5x MODULE</span>
            <span class="studio-mono" style="font-size:12px;color:${theme.muted};">MIN WIDTH: 120px</span>
          </div>

          <div style="position:relative;padding:44px 24px;border-radius:16px;background:${theme.canvasBg};display:flex;align-items:center;justify-content:center;">
            <div style="position:relative;padding:${CLEAR_LOGO_H / 2}px ${CLEAR_LOGO_H / 2 + 16}px;border:1px dashed ${hexToRgba(theme.accent, 0.6)};background:${hexToRgba(theme.accent, 0.04)};">
              <span class="studio-mono" style="position:absolute;top:0;height:${CLEAR_LOGO_H / 2}px;left:0;right:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:${theme.accent};">0.5x</span>
              <span class="studio-mono" style="position:absolute;bottom:0;height:${CLEAR_LOGO_H / 2}px;left:0;right:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:${theme.accent};">0.5x</span>
              <span class="studio-mono" style="position:absolute;left:0;width:${CLEAR_LOGO_H / 2 + 16}px;top:0;bottom:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:${theme.accent};">0.5x</span>
              <span class="studio-mono" style="position:absolute;right:0;width:${CLEAR_LOGO_H / 2 + 16}px;top:0;bottom:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:${theme.accent};">0.5x</span>
              <img src="${activeLogoUrl}" alt="" style="height:${CLEAR_LOGO_H}px;width:auto;display:block;outline:1px solid ${theme.hairline};" />
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div style="padding:16px 20px;border-radius:14px;background:#0B0F17;border:1px solid rgba(255,255,255,0.12);display:flex;flex-direction:column;gap:10px;align-items:center;">
              <img src="${brand.logoOnDarkUrl}" alt="" style="height:36px;width:auto;display:block;" />
              <span class="studio-mono" style="font-size:11px;color:#9CA3AF;">ON DARK SURFACE</span>
            </div>
            <div style="padding:16px 20px;border-radius:14px;background:#F8FAFC;border:1px solid rgba(15,23,42,0.12);display:flex;flex-direction:column;gap:10px;align-items:center;">
              <img src="${brand.logoOnLightUrl}" alt="" style="height:36px;width:auto;display:block;" />
              <span class="studio-mono" style="font-size:11px;color:#334155;">ON LIGHT SURFACE</span>
            </div>
          </div>
        </div>

        ${singleBrandMarkMode ? singleBrandColumn : `
        <!-- Primary & Division Lockups Grid -->
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;">
          ${lockupItems
            .map((item, idx) => {
              const spanTwo = lockupItems.length % 2 === 1 && idx === lockupItems.length - 1;
              return `
            <div style="${spanTwo ? 'grid-column:span 2;' : ''}padding:20px 22px;border-radius:18px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <span style="font-size:17px;font-weight:700;color:${theme.ink};">${escapeHtml(item.label)}</span>
                <span style="width:10px;height:10px;border-radius:999px;background:${escapeHtml(item.accent)};flex-shrink:0;"></span>
              </div>
              <div dir="ltr" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div style="padding:12px;border-radius:12px;background:${theme.canvasBg};border:1px solid ${theme.hairline};display:flex;flex-direction:column;align-items:center;gap:8px;">
                  <img src="http://studio.local/brands/${brand.brandId}/${escapeHtml(item.arLogo)}" alt="" style="height:34px;width:auto;display:block;" />
                  <span class="studio-mono" style="font-size:11px;color:${theme.muted};">AR · RTL</span>
                </div>
                <div style="padding:12px;border-radius:12px;background:${theme.canvasBg};border:1px solid ${theme.hairline};display:flex;flex-direction:column;align-items:center;gap:8px;">
                  <img src="http://studio.local/brands/${brand.brandId}/${escapeHtml(item.ltrLogo)}" alt="" style="height:34px;width:auto;display:block;" />
                  <span class="studio-mono" style="font-size:11px;color:${theme.muted};">TR / EN · LTR</span>
                </div>
              </div>
            </div>`;
            })
            .join('')}
        </div>`}
      </div>
    `
  );

  // Page 4: Color Architecture & Usage Ratios
  const swatchMeta: Array<{ key: keyof typeof brand.palette; role: string }> = [
    { key: 'background', role: 'Primary Canvas' },
    { key: 'primary', role: 'Brand Surface' },
    { key: 'secondary', role: 'Elevated Frame' },
    { key: 'surface', role: 'UI Card Fill' },
    { key: 'ink', role: 'Primary Ink' },
    { key: 'muted', role: 'Secondary Copy' },
    { key: 'accent', role: 'Surgical Accent' },
  ];

  const swatches = swatchMeta
    .map(({ key, role }) => {
      const val = String(brand.palette[key]);
      return `
        <div style="border-radius:18px;overflow:hidden;border:1px solid ${theme.cardBorder};background:${theme.cardBg};">
          <div style="height:112px;background:${val};border-bottom:1px solid ${theme.cardBorder};"></div>
          <div dir="ltr" style="padding:16px 18px;display:flex;flex-direction:column;gap:4px;">
            <span style="font-size:16px;font-weight:700;text-transform:capitalize;color:${theme.ink};">${escapeHtml(key)}</span>
            <span class="studio-mono" style="font-size:14px;color:${theme.accent};">${escapeHtml(val)}</span>
            <span style="font-size:12px;color:${theme.muted};">${escapeHtml(role)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  const accentPct = Math.round(brand.palette.maxAccentRatio * 100);
  const divisionAccents = divisionEntries.map(([divKey, divVal]) => ({
    name: divKey,
    hex: divVal.palette?.accent ?? brand.palette.accent,
  }));

  const lightFirst = theme.isLight && Boolean(brand.palette.lightBackground);
  const swatchCard = (name: string, hex: string, role: string) => `
        <div style="border-radius:16px;overflow:hidden;border:1px solid ${theme.cardBorder};background:${theme.cardBg};">
          <div style="height:78px;background:${escapeHtml(hex)};border-bottom:1px solid ${theme.cardBorder};"></div>
          <div dir="ltr" style="padding:12px 16px;display:flex;flex-direction:column;gap:3px;">
            <span style="font-size:15px;font-weight:700;color:${theme.ink};">${escapeHtml(name)}</span>
            <span class="studio-mono" style="font-size:13px;color:${theme.accent};">${escapeHtml(hex.toUpperCase())}</span>
            <span style="font-size:12px;color:${theme.muted};">${escapeHtml(role)}</span>
          </div>
        </div>`;
  const toSet = (rows: Array<[string, string | undefined, string]>) =>
    rows.filter((r): r is [string, string, string] => Boolean(r[1]));
  const lightSet = toSet([
    ['lightBackground', brand.palette.lightBackground, 'Canvas'],
    ['lightSurface', brand.palette.lightSurface, 'Surface / Card'],
    ['lightInk', brand.palette.lightInk, 'Primary Ink'],
    ['lightMuted', brand.palette.lightMuted, 'Secondary Copy'],
    ['lightAccent', brand.palette.lightAccent, 'Brand Accent'],
  ]);
  const darkSet = toSet([
    ['background', brand.palette.background, 'Dark Canvas'],
    ['surface', brand.palette.surface, 'Dark Surface'],
    ['ink', brand.palette.ink, 'Dark Ink'],
    ['muted', brand.palette.muted, 'Dark Muted'],
    ['accent', brand.palette.accent, 'Luminous Accent'],
  ]);
  const swatchRow = (label: string, set: Array<[string, string, string]>) => `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <span dir="ltr" class="studio-mono" style="font-size:12px;font-weight:700;color:${theme.muted};">${escapeHtml(label)}</span>
          <div dir="ltr" style="display:grid;grid-template-columns:repeat(${set.length},minmax(0,1fr));gap:14px;">
            ${set.map(([n, h, r]) => swatchCard(n, h, r)).join('')}
          </div>
        </div>`;

  const lightInkHex = brand.palette.lightInk ?? theme.ink;
  const lightAccentHex = brand.palette.lightAccent ?? brand.palette.accent;
  const deltaDemo = { self: 72, peers: 58 };
  const deltaValue = deltaDemo.self - deltaDemo.peers;
  const comparisonCard = comparisonAccent
    ? `
        <div style="padding:22px 28px;border-radius:18px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:grid;grid-template-columns:0.9fr 1.1fr;gap:28px;align-items:center;">
          <div style="display:flex;flex-direction:column;gap:12px;">
            <span dir="ltr" class="studio-mono" style="font-size:12px;font-weight:700;color:${comparisonAccent};">COMPARISON ACCENT · DELTA OVERLAYS ONLY</span>
            <div dir="ltr" style="display:flex;gap:12px;">
              <div style="display:flex;align-items:center;gap:10px;"><span style="width:34px;height:34px;border-radius:8px;background:${comparisonAccent};"></span><span class="studio-mono" style="font-size:13px;color:${theme.ink};">${escapeHtml(comparisonAccent)}</span></div>
              <div style="display:flex;align-items:center;gap:10px;"><span style="width:34px;height:34px;border-radius:8px;background:${comparisonSoft};border:1px solid ${theme.hairline};"></span><span class="studio-mono" style="font-size:13px;color:${theme.ink};">${escapeHtml(String(comparisonSoft))}</span></div>
            </div>
            <span style="font-size:15px;line-height:1.5;color:${theme.muted};">${formatBidiText(
              isAr
                ? 'يُستخدم لون المقارنة حصريًا لإبراز فروق المقارنة، ولا يدخل أبدًا في الشعار أو الأزرار أو الخلفيات.'
                : 'Reserved strictly for comparison delta overlays. Never inside logo lockups, CTAs, or surfaces.',
              dir
            )}</span>
          </div>
          <div dir="ltr" style="display:flex;flex-direction:column;gap:10px;">
            ${[
              { label: 'SELF', value: deltaDemo.self, color: lightAccentHex },
              { label: 'PEERS', value: deltaDemo.peers, color: lightInkHex },
            ]
              .map(
                (r) => `
            <div style="display:grid;grid-template-columns:64px 1fr 40px;gap:12px;align-items:center;">
              <span class="studio-mono" style="font-size:12px;font-weight:700;color:${theme.muted};">${r.label}</span>
              <div style="height:12px;border-radius:999px;background:${theme.badgeBg};overflow:hidden;"><div style="width:${r.value}%;height:100%;background:${r.color};border-radius:999px;"></div></div>
              <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.ink};text-align:right;">${r.value}</span>
            </div>`
              )
              .join('')}
            <div style="display:grid;grid-template-columns:64px 1fr 40px;gap:12px;align-items:center;">
              <span class="studio-mono" style="font-size:12px;font-weight:700;color:${comparisonAccent};">DELTA</span>
              <div style="position:relative;height:12px;border-radius:999px;background:${theme.badgeBg};">
                <div style="position:absolute;left:${deltaDemo.peers}%;width:${deltaValue}%;top:0;bottom:0;background:${comparisonAccent};border-radius:3px;"></div>
              </div>
              <span class="studio-mono" style="font-size:12px;font-weight:700;color:${comparisonAccent};background:${comparisonSoft};border-radius:999px;padding:2px 6px;text-align:center;">+${deltaValue}</span>
            </div>
            <span class="studio-mono" style="font-size:11px;color:${theme.muted};">SCALE 0–100 · BAR WIDTH = VALUE % (PROPORTIONAL DATA INTEGRITY)</span>
          </div>
        </div>`
    : '';

  const page4 = lightFirst
    ? pageShell(
        3,
        chapters[3],
        `
      <div style="display:flex;flex-direction:column;gap:20px;">
        ${swatchRow('LIGHT · PRIMARY SYSTEM', lightSet)}
        ${swatchRow('DARK · COMPANION SYSTEM', darkSet)}
        <div style="padding:18px 28px;border-radius:18px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;">
            <span style="font-size:18px;font-weight:700;color:${theme.ink};">${formatBidiText(
              isAr
                ? `ميزانية توازن الألوان — الحد الأقصى للون التمييز ${accentPct}%`
                : `Surface Ratio Governance — Max Accent Budget ${accentPct}%`,
              dir
            )}</span>
            <span class="studio-mono" style="font-size:13px;color:${theme.muted};">75% CANVAS · 20% INK/MUTED · &lt;= ${accentPct}% ACCENT</span>
          </div>
          <div dir="ltr" style="width:100%;height:16px;border-radius:999px;overflow:hidden;display:flex;border:1px solid ${theme.hairline};">
            <div style="width:75%;height:100%;background:${theme.canvasBg};border-right:1px solid ${theme.hairline};"></div>
            <div style="width:20%;height:100%;background:${lightInkHex};"></div>
            <div style="width:${accentPct}%;height:100%;background:${lightAccentHex};"></div>
          </div>
        </div>
        ${comparisonCard}
      </div>
    `
      )
    : pageShell(
    3,
    chapters[3],
    `
      <div style="display:flex;flex-direction:column;gap:24px;">
        <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;">
          ${swatches}
          <div style="border-radius:18px;border:1px solid ${theme.cardBorder};background:${theme.cardBg};padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <span class="studio-mono" style="font-size:12px;font-weight:700;color:${theme.accent};">DIVISION ACCENTS</span>
            <div style="display:flex;flex-direction:column;gap:9px;">
              ${
                divisionAccents.length > 0
                  ? divisionAccents
                      .slice(0, 5)
                      .map(
                        (d) => `
                  <div dir="ltr" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span style="width:14px;height:14px;border-radius:4px;background:${escapeHtml(d.hex)};"></span>
                      <span style="font-size:13px;font-weight:600;text-transform:capitalize;color:${theme.ink};">${escapeHtml(d.name)}</span>
                    </div>
                    <span class="studio-mono" style="font-size:12px;color:${theme.muted};">${escapeHtml(d.hex)}</span>
                  </div>`
                      )
                      .join('')
                  : `<span style="font-size:14px;color:${theme.muted};">Single-brand unified accent system.</span>`
              }
            </div>
          </div>
        </div>

        <div style="padding:24px 28px;border-radius:18px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;">
            <span style="font-size:20px;font-weight:700;color:${theme.ink};">${formatBidiText(
              isAr
                ? `ميزانية توازن الألوان — الحد الأقصى للون التمييز ${accentPct}%`
                : `Surface Ratio Governance — Max Accent Budget ${accentPct}%`,
              dir
            )}</span>
            <span class="studio-mono" style="font-size:14px;color:${theme.muted};">75% CANVAS · 20% INK/MUTED · &lt;= ${accentPct}% ACCENT</span>
          </div>
          <div dir="ltr" style="width:100%;height:18px;border-radius:999px;overflow:hidden;display:flex;border:1px solid ${theme.hairline};">
            <div style="width:75%;height:100%;background:${brand.palette.background};border-right:1px solid ${theme.hairline};"></div>
            <div style="width:20%;height:100%;background:${brand.palette.secondary};border-right:1px solid ${theme.hairline};"></div>
            <div style="width:${Math.max(accentPct, 5)}%;height:100%;background:${brand.palette.accent};"></div>
          </div>
        </div>
      </div>
    `
  );

  // Page 5: Multilingual Typography Scale
  const spec = order.sections?.typeSpecimens;
  const monoSpec = spec?.mono;
  const monoIsSingle = typeof monoSpec === 'string';
  const monoPair = typeof monoSpec === 'object' && monoSpec !== null ? monoSpec : undefined;
  const typeScaleRows = [
    {
      role: 'H1 Display',
      size: '64px',
      weight: '800',
      arSample: spec?.h1?.ar ?? 'هوية رقمية موحّدة',
      enSample: spec?.h1?.en ?? 'Unified Design Architecture',
      monoMode: 'none' as const,
    },
    {
      role: 'H2 Editorial',
      size: '48px',
      weight: '700',
      arSample: spec?.h2?.ar ?? 'معايير التنفيذ المؤسسي',
      enSample: spec?.h2?.en ?? 'Institutional Execution',
      monoMode: 'none' as const,
    },
    {
      role: 'H3 Section',
      size: '30px',
      weight: '700',
      arSample: spec?.h3?.ar ?? 'حوكمة العلامات التجارية',
      enSample: spec?.h3?.en ?? 'Multi-Division Governance',
      monoMode: 'none' as const,
    },
    {
      role: 'Body Copy',
      size: '24px',
      weight: '400',
      arSample: spec?.body?.ar ?? 'تباعد الحروف العربية مضبوط على 0px لضمان الاتصال.',
      enSample: spec?.body?.en ?? 'Balanced optical tracking across every screen.',
      monoMode: 'none' as const,
    },
    {
      role: 'Mono / Telemetry',
      size: '16px',
      weight: '600',
      arSample: monoIsSingle
        ? '<bdi dir="ltr">'
        : (monoPair?.ar ?? `${brand.brandId.toUpperCase()} · 2160×2700 · @2x`),
      enSample: monoIsSingle
        ? monoSpec
        : (monoPair?.en ?? 'RETINA @2X · 99.98% SLA'),
      monoMode: monoIsSingle ? ('single' as const) : monoPair ? ('pair' as const) : ('default' as const),
    },
  ];

  const page5 = pageShell(
    4,
    chapters[4],
    `
      <div style="display:flex;flex-direction:column;gap:22px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
          <div style="padding:26px 30px;border-radius:20px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:14px;">
            <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">ARABIC SCRIPT · letter-spacing: ${escapeHtml(brand.arabicLetterSpacing)}</span>
            <div dir="rtl" style="font-family:'${escapeHtml(brand.tokens.typography.scripts.arabic.heading)}',sans-serif;letter-spacing:0px;font-size:38px;font-weight:700;line-height:1.3;color:${theme.ink};">${formatBidiText(sampleHeadlines[0] ?? brand.officialName, 'rtl')}</div>
            <div dir="rtl" style="font-family:'${escapeHtml(brand.tokens.typography.scripts.arabic.body)}',sans-serif;letter-spacing:0px;font-size:19px;color:${theme.muted};line-height:1.55;">العناوين: ${escapeHtml(brand.tokens.typography.scripts.arabic.heading)} · النصوص: ${escapeHtml(brand.tokens.typography.scripts.arabic.body)}</div>
          </div>
          <div style="padding:26px 30px;border-radius:20px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:14px;">
            <span class="studio-mono" style="font-size:13px;font-weight:700;color:${theme.accent};">LATIN &amp; MONOSPACE · &lt;bdi dir="ltr"&gt;</span>
            <div dir="ltr" style="font-family:'${escapeHtml(brand.tokens.typography.scripts.latin.heading)}',sans-serif;font-size:38px;font-weight:800;line-height:1.2;color:${theme.ink};">${escapeHtml(sampleHeadlines[1] ?? brand.displayName)}</div>
            ${
              sampleHeadlines[2]
                ? `<div dir="ltr" lang="tr" style="font-family:'${escapeHtml(brand.tokens.typography.scripts.latin.body)}',sans-serif;font-size:24px;font-weight:600;line-height:1.35;color:${theme.ink};">${escapeHtml(sampleHeadlines[2])}</div>`
                : ''
            }
            <div dir="ltr" class="studio-mono" style="font-size:17px;color:${theme.muted};">${escapeHtml(brand.tokens.typography.scripts.latin.heading)} · ${escapeHtml(brand.tokens.typography.scripts.latin.mono)} · 0123456789</div>
          </div>
        </div>

        <div style="border-radius:20px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};overflow:hidden;">
          <div dir="ltr" style="display:grid;grid-template-columns:160px 115px 1.25fr 1fr;gap:16px;padding:13px 26px;background:${theme.badgeBg};border-bottom:1px solid ${theme.hairline};font-size:13px;font-weight:700;color:${theme.muted};">
            <span class="studio-mono">SCALE ROLE</span>
            <span class="studio-mono">SPEC</span>
            <span>ARABIC SPECIMEN (0px)</span>
            <span>LATIN SPECIMEN</span>
          </div>
          ${typeScaleRows
            .map(
              (r, i) => `
            <div dir="ltr" style="display:grid;grid-template-columns:160px 115px 1.25fr 1fr;gap:16px;align-items:center;padding:13px 26px;${
              i < typeScaleRows.length - 1 ? `border-bottom:1px solid ${theme.hairline};` : ''
            }">
              <span style="font-size:15px;font-weight:700;color:${theme.ink};">${escapeHtml(r.role)}</span>
              <span class="studio-mono" style="font-size:13px;color:${theme.accent};">${escapeHtml(r.size)} / ${escapeHtml(r.weight)}</span>
              ${
                r.monoMode === 'single'
                  ? `<span dir="ltr" class="studio-mono" style="font-size:13px;font-weight:600;color:${theme.muted};text-align:right;">${escapeHtml(r.arSample)}</span>
                     <span dir="ltr" class="studio-mono" style="font-size:15px;font-weight:${r.weight};color:${theme.ink};">${escapeHtml(r.enSample)}</span>`
                  : r.monoMode === 'pair'
                    ? `<span dir="ltr" class="studio-mono" style="font-size:15px;font-weight:${r.weight};color:${theme.ink};text-align:right;">${escapeHtml(r.arSample)}</span>
                       <span dir="ltr" class="studio-mono" style="font-size:15px;font-weight:${r.weight};color:${theme.muted};">${escapeHtml(r.enSample)}</span>`
                    : r.monoMode === 'default'
                      ? `<span dir="rtl" style="font-family:'${escapeHtml(brand.tokens.typography.scripts.arabic.heading)}',sans-serif;letter-spacing:0px;font-size:18px;font-weight:${r.weight};color:${theme.ink};text-align:right;">${escapeHtml(r.arSample)}</span>
                         <span style="font-size:16px;font-weight:${r.weight};color:${theme.muted};">${escapeHtml(r.enSample)}</span>`
                      : `<span dir="rtl" style="font-family:'${escapeHtml(brand.tokens.typography.scripts.arabic.heading)}',sans-serif;letter-spacing:0px;font-size:18px;font-weight:${r.weight};color:${theme.ink};text-align:right;">${formatBidiText(r.arSample, 'rtl')}</span>
                         <span style="font-size:16px;font-weight:${r.weight};color:${theme.muted};">${escapeHtml(r.enSample)}</span>`
              }
            </div>`
            )
            .join('')}
        </div>
      </div>
    `
  );

  // Page 6: Art Direction Do's & Don'ts
  const page6 = pageShell(
    5,
    chapters[5],
    `
      <div style="display:flex;flex-direction:column;gap:22px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:26px;">
          <div style="padding:28px;border-radius:22px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:14px;">
            <div dir="ltr" style="display:flex;align-items:center;justify-content:space-between;">
              <span class="studio-mono" style="font-size:15px;font-weight:700;color:#10B981;">DO · PRODUCTION STANDARDS</span>
              ${renderVectorIcon('check', '#10B981', 20, 0)}
            </div>
            ${dos
              .map((r) => {
                const rendered = renderRuleText(r);
                return `
              <div dir="${rendered.ruleDir}" style="display:flex;align-items:flex-start;gap:12px;padding:13px 16px;border-radius:12px;background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.18);font-size:17px;line-height:1.45;color:${theme.ink};text-align:${rendered.ruleDir === 'rtl' ? 'right' : 'left'};">
                <span style="color:#10B981;font-weight:800;flex-shrink:0;">✓</span>
                <span>${rendered.html}</span>
              </div>`;
              })
              .join('')}
          </div>

          <div style="padding:28px;border-radius:22px;background:${theme.cardBg};border:1px solid ${theme.cardBorder};display:flex;flex-direction:column;gap:14px;">
            <div dir="ltr" style="display:flex;align-items:center;justify-content:space-between;">
              <span class="studio-mono" style="font-size:15px;font-weight:700;color:#F87171;">DON'T · HARD BANS</span>
              ${renderVectorIcon('shield', '#F87171', 20, 0)}
            </div>
            ${donts
              .map((r) => {
                const rendered = renderRuleText(r);
                return `
              <div dir="${rendered.ruleDir}" style="display:flex;align-items:flex-start;gap:12px;padding:13px 16px;border-radius:12px;background:rgba(248,113,113,0.08);border:1px solid rgba(248,113,113,0.18);font-size:17px;line-height:1.45;color:${theme.ink};text-align:${rendered.ruleDir === 'rtl' ? 'right' : 'left'};">
                <span style="color:#F87171;font-weight:800;flex-shrink:0;">✕</span>
                <span>${rendered.html}</span>
              </div>`;
              })
              .join('')}
          </div>
        </div>

        <div dir="ltr" style="padding:18px 26px;border-radius:16px;background:${theme.elevatedBg};border:1px solid ${theme.cardBorder};display:flex;align-items:center;justify-content:space-between;gap:16px;">
          <span class="studio-mono" style="font-size:14px;font-weight:700;color:${theme.accent};">MANDATORY VISUAL QA GATE</span>
          <span class="studio-mono" style="font-size:13px;color:${theme.muted};">RETINA @2x · ARABIC 0px TRACKING · &gt;= 80px MARGINS · &lt;= 5% ACCENT RATIO · SEAMLESS 0px OFFSET</span>
        </div>
      </div>
    `
  );

  return `<!doctype html>
  <html lang="${brand.locale}" dir="${dir}">
  <head>
    <meta charset="utf-8" />
    ${buildBaseStyles(brand, overridesCss)}
    <style>@page { size: ${PAGE_W}px ${PAGE_H}px; margin: 0; }</style>
  </head>
  <body class="studio-root" style="margin:0;padding:0;background:${theme.canvasBg};">
    ${page1}${page2}${page3}${page4}${page5}${page6}
  </body>
  </html>`;
}

export async function renderBrandBook(params: {
  browser: Browser;
  repoRoot: string;
  order: BrandBookOrder;
  brand: ResolvedBrandContext;
  artDirectionMd: string;
  overridesCss: string;
  startIndex?: number;
}): Promise<{ pdfBuffer: Buffer; captures: RenderedSlideCapture[] }> {
  const { browser, repoRoot, order, brand, artDirectionMd, overridesCss, startIndex = 1 } = params;
  const html = buildBrandBookHtml(brand, order, artDirectionMd, overridesCss);

  const context = await createStudioContext(browser, repoRoot, {
    width: PAGE_W,
    height: PAGE_H,
  });

  try {
    const page = await context.newPage();
    await loadHtmlReady(page, html);

    const pdfBuffer = await page.pdf({
      width: `${PAGE_W}px`,
      height: `${PAGE_H}px`,
      printBackground: true,
      margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
    });

    const captures: RenderedSlideCapture[] = [];
    for (let i = 0; i < TOTAL_PAGES; i++) {
      const pageLoc = page.locator(`[data-page-index="${i}"]`);
      const buffer = await pageLoc.screenshot({ type: 'png' });
      captures.push({
        index: startIndex + i,
        filename: i === 0 ? 'brand-book-cover.png' : `brand-book-page-0${i + 1}.png`,
        label:
          i === 0
            ? `brand-book · cover [${brand.locale}/${brand.direction}]`
            : `brand-book · page-0${i + 1} [${brand.locale}/${brand.direction}]`,
        formatLabel: `brand-book A4 (${PAGE_W * 2}×${PAGE_H * 2} @2x)`,
        logicalWidth: PAGE_W,
        logicalHeight: PAGE_H,
        pixelWidth: PAGE_W * 2,
        pixelHeight: PAGE_H * 2,
        buffer,
      });
    }

    return { pdfBuffer, captures };
  } finally {
    await context.close();
  }
}
