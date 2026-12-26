import type { IconName } from './types.js';

const ICON_FALLBACK_ORDER: IconName[] = [
  'shield',
  'layers',
  'compass',
  'chart',
  'globe',
  'sparkles',
  'cpu',
  'check',
];

const ICON_PATHS: Record<IconName, string> = {
  shield:
    '<path d="M12 2.5l7.5 3.2v5.8c0 4.9-3.2 9.1-7.5 10.5-4.3-1.4-7.5-5.6-7.5-10.5V5.7L12 2.5z"/><path d="M9.5 12l1.8 1.8 3.6-3.8"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 1 0 18"/><path d="M12 3a13.5 13.5 0 0 0 0 18"/>',
  sparkles:
    '<path d="M12 3l1.7 4.6L18.3 9.3l-4.6 1.7L12 15.6l-1.7-4.6L5.7 9.3l4.6-1.7L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>',
  layers:
    '<path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z"/><path d="M3 12l9 4.5 9-4.5"/><path d="M3 16.5l9 4.5 9-4.5"/>',
  chart:
    '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  compass:
    '<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.8"/><path d="M9 2.5v3.5M15 2.5v3.5M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>',
  building:
    '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M16 9h2a2 2 0 0 1 2 2v10"/><path d="M2 21h20"/><path d="M8 7h2M12 7h2M8 11h2M12 11h2M8 15h2M12 15h2"/>',
  scale:
    '<path d="M12 3v18"/><path d="M6 21h12"/><path d="M5 7h14"/><path d="M5 7l-2.5 5.5a3 3 0 0 0 5 0L5 7z"/><path d="M19 7l-2.5 5.5a3 3 0 0 0 5 0L19 7z"/>',
  'file-check':
    '<path d="M14 2.5H6.5A2 2 0 0 0 4.5 4.5v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8l-5.5-5.5z"/><path d="M14 2.5V8h5.5"/><path d="M9 14.2l2 2 4.2-4.2"/>',
  zap: '<polygon points="13 2 4.5 13.5 11.5 13.5 10.5 22 19.5 10.5 12.5 10.5 13 2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.2"/>',
  users:
    '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle cx="16.5" cy="9.5" r="2.4"/><path d="M16.5 14a4.5 4.5 0 0 1 4.5 4.5"/>',
  'trend-up':
    '<path d="M3 17l6.2-6.2 4 4L21 7"/><path d="M15.5 7H21v5.5"/>',
  award:
    '<circle cx="12" cy="8.5" r="5.5"/><path d="M8.8 13.2L7.5 21.5l4.5-2.3 4.5 2.3-1.3-8.3"/>',
  target:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.5"/>',
};

export function renderVectorIcon(
  name: IconName | undefined,
  color: string,
  size = 22,
  fallbackIndex = 0
): string {
  const resolvedName =
    name && ICON_PATHS[name]
      ? name
      : ICON_FALLBACK_ORDER[fallbackIndex % ICON_FALLBACK_ORDER.length];
  const inner = ICON_PATHS[resolvedName];

  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;">${inner}</svg>`;
}
