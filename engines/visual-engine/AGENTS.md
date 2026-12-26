# visual-engine Rules

- Render all raster assets at `deviceScaleFactor: 2` (@2x Retina) in headless Chromium.
- Always enforce explicit `dir="rtl" | "ltr"` and wrap embedded LTR tokens in `<bdi>`.
- Enforce `letter-spacing: 0px` on all Arabic text; prevent orphan words on headlines/bodies.
- Maintain >= `80px` side margins (`>= 180px` top/bottom safe zones on `1080x1920` stories).
- Respect `palette.maxAccentRatio` (`<= 5%` accent surface coverage).
- Always generate `.cache/previews/visual-contact-sheet.png` with numbered slides and pixel dimensions.
