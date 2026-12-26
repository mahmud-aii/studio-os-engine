import type { Browser } from 'playwright';
import { escapeHtml } from '../typography.js';
import type { RenderedSlideCapture, ResolvedBrandContext } from '../types.js';

export async function buildVisualContactSheet(params: {
  browser: Browser;
  orderId: string;
  mode: string;
  brand: ResolvedBrandContext;
  captures: RenderedSlideCapture[];
}): Promise<Buffer> {
  const { browser, orderId, mode, brand, captures } = params;
  const cols = captures.length === 1 ? 1 : captures.length === 2 ? 2 : 3;
  const cellWidth = 540;
  const sheetWidth = Math.max(1280, cols * cellWidth + (cols + 1) * 32);

  const thumbContext = await browser.newContext({
    viewport: { width: 800, height: 1000 },
    deviceScaleFactor: 1,
  });
  const thumbUrls: string[] = [];
  try {
    await thumbContext.route('http://thumb.local/**', async (route) => {
      const m = new URL(route.request().url()).pathname.match(/^\/slide-(\d+)\.png$/);
      const cap = m ? captures[Number(m[1])] : undefined;
      if (!cap) {
        await route.fulfill({ status: 404, body: 'Not found' });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'image/png', body: cap.buffer });
    });

    const thumbPage = await thumbContext.newPage();
    await thumbPage.setContent('<!doctype html><html><body></body></html>', { waitUntil: 'load' });
    for (let i = 0; i < captures.length; i++) {
      const dataUri = await thumbPage.evaluate(async (idx: number) => {
        const res = await fetch(`http://thumb.local/slide-${idx}.png`);
        const blob = await res.blob();
        const bmp = await createImageBitmap(blob);
        const maxSide = 920;
        const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
        const tw = Math.max(1, Math.round(bmp.width * scale));
        const th = Math.max(1, Math.round(bmp.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          ctx2d.imageSmoothingEnabled = true;
          ctx2d.imageSmoothingQuality = 'high';
          ctx2d.drawImage(bmp, 0, 0, tw, th);
        }
        bmp.close();
        return canvas.toDataURL('image/webp', 0.92);
      }, i);
      thumbUrls.push(dataUri);
    }
  } finally {
    await thumbContext.close();
  }

  const cardsHtml = captures
    .map((cap, idx) => {
      const num = String(cap.index).padStart(2, '0');
      return `
        <div style="
          background:#131924;
          border:1px solid rgba(255,255,255,0.1);
          border-radius:16px;
          padding:18px;
          display:flex;
          flex-direction:column;
          gap:12px;
        ">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <span style="font-family:monospace;font-size:14px;font-weight:700;color:#38BDF8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">#${num} · ${escapeHtml(cap.label)}</span>
            <span style="font-family:monospace;font-size:13px;color:#94A3B8;white-space:nowrap;">${cap.pixelWidth}×${cap.pixelHeight}px</span>
          </div>
          <div style="
            background:#080B11;
            border-radius:12px;
            padding:10px;
            display:flex;
            align-items:center;
            justify-content:center;
            height:460px;
            overflow:hidden;
          ">
            <img src="http://sheet.local/thumb-${idx}.webp" alt="${escapeHtml(cap.label)}" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:6px;" />
          </div>
          <div style="font-family:monospace;font-size:12px;color:#CBD5E1;display:flex;justify-content:space-between;gap:10px;">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(cap.filename)}</span>
            <span style="color:#94A3B8;white-space:nowrap;">${escapeHtml(cap.formatLabel)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  const html = `<!doctype html>
  <html lang="en">
  <head><meta charset="utf-8" /></head>
  <body style="margin:0;padding:32px;background:#0A0E17;color:#F8FAFC;font-family:system-ui,-apple-system,sans-serif;">
    <div id="sheet" style="width:${sheetWidth - 64}px;display:flex;flex-direction:column;gap:24px;">
      <header style="display:flex;align-items:center;justify-content:space-between;padding:20px 24px;border-radius:16px;background:#131924;border:1px solid rgba(255,255,255,0.1);">
        <div style="display:flex;flex-direction:column;gap:6px;">
          <span style="font-family:monospace;font-size:14px;color:#38BDF8;">STUDIO-OS · VISUAL QA CONTACT SHEET (@2x RETINA)</span>
          <strong style="font-size:22px;">Order: ${escapeHtml(orderId)} · Brand: ${escapeHtml(brand.brandId)}${brand.divisionId ? `/${escapeHtml(brand.divisionId)}` : ''}</strong>
        </div>
        <div style="font-family:monospace;font-size:14px;color:#CBD5E1;text-align:right;line-height:1.6;">
          <div>mode=${escapeHtml(mode)} · defaultLocale=${escapeHtml(brand.locale)} (${escapeHtml(brand.direction.toUpperCase())})</div>
          <div>assets=${captures.length} · arabicLetterSpacing=${escapeHtml(brand.arabicLetterSpacing)}</div>
        </div>
      </header>
      <div style="display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:24px;">
        ${cardsHtml}
      </div>
    </div>
  </body>
  </html>`;

  const context = await browser.newContext({
    viewport: { width: sheetWidth, height: 1000 },
    deviceScaleFactor: 1,
  });
  try {
    await context.route('http://sheet.local/**', async (route) => {
      const m = new URL(route.request().url()).pathname.match(/^\/thumb-(\d+)\.webp$/);
      const dataUri = m ? thumbUrls[Number(m[1])] : undefined;
      if (!dataUri) {
        await route.fulfill({ status: 404, body: 'Not found' });
        return;
      }
      const b64 = dataUri.slice(dataUri.indexOf(',') + 1);
      await route.fulfill({
        status: 200,
        contentType: 'image/webp',
        body: Buffer.from(b64, 'base64'),
      });
    });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    return await page.locator('#sheet').screenshot({ type: 'png' });
  } finally {
    await context.close();
  }
}
