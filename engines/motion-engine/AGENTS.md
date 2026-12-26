# motion-engine Rules

- Render reels strictly at `1080x1920`, `60fps` using Remotion v4.
- Drive all transitions with `spring()` / `interpolate()`; settle entrances before scene midpoint for crisp QA stills.
- Enforce `letterSpacing: "0px"` on all Arabic text and `<bdi>` isolation on embedded LTR numbers/handles.
- Size scenes by voiceover duration (`voiceover.durationInSeconds ?? durationInSeconds`) when VO is present.
- Apply `-22dB` (`~0.0794` linear gain) smooth ducking to BGM whenever voiceover is active.
- Always generate and visually inspect `.cache/previews/motion-qa-stills.png` before full MP4 render or delivery.
- **Quiet Luxury & Dynamic Presenter Kit (`engines/motion-engine/src/editorial/`)**: Import pre-tested `1080x1920` `@ 60fps` editorial components in one line from `@studio-os/motion-engine/editorial` (or `@motion-editorial`):
  - `DynamicSpeakerDock` (single persistent `<OffthreadVideo>` across 7 dock states + `normal`/`monochrome`/`rackFocus` filters)
  - `DirectionalGoboStage` (`sunlit`/`moonlit`, `-32deg` slats, `2.8%` grain, botanical shadows, `GOBO_TEXT_SHADOW`, `TintedMonochromeBrollCard`)
  - `MonochromePivot`, `CircularSaaSStage` (`SmartZoomPan` + `PIP_BOTTOM_CIRCLE`-safe banner), `GlassArchPair`, `FloatingEdgeGlassTab`, `RadialChapterDial`, `KashidaEditorialTitle` (`applySafeArabicKashida`), `DoubleExposureCut`, `ThreeTierCaptions` (`whisper`/`thesis`/`ghost`).
- **Creative Grammar Bricks** (same barrel): `CoDirector3DMonitorStage` (`executive-dossier`/`tech-pipeline`, 1400px tilt, 4 synced BTS panes, push-in → full-bleed Pane 4), `MonochromeCollageStage` (paper `#F5F1E6` + navy `#0F2442`, Slot-Mask headline, exactly ONE accent `circle|rule|arch|seal`), `SplitComparisonSlider` (`< >` keyframed wipe, audited side mirrors in RTL), `IrisPortalTransition` (r 0→2200), `OpticalDefocusMorph` (14f blur 0→10→0, hard cut at peak). Physics tiers via `resolveEditorialSpring('institutional' | 'apple-ui')`; randomness only via `createSeededRandom(<int>)`.
- Custom scenes (`type: "custom"`) default to `chrome: "none"` (full-bleed `1080x1920`, opt back into `SceneChrome` with `chrome: "studio"`) and support `qaCheckpoints` (`[{ id, atSecond, label }]`) for multi-frame QA contact-sheet sampling.
- Multi-reel batches (`mode: "motion-batch"` with `reels: [{ id, code, slug, cover?, audio?, scenes }]`) render every reel's optional `9:16` editorial `cover` poster and `qaCheckpoints` into `.cache/previews/motion-qa-stills.png`, and output `${reel.id}.mp4` + `${reel.id}_cover.png` under `out/motion/<orderId>/`.
