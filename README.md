# studio-os-engine

Open-source programmatic Arabic/RTL visual (`@2x` Retina) and Remotion (`1080x1920 @ 60fps`) motion rendering engine with zero-Colab cloud TTS synthesis, CPU word-timestamp alignment, and stateless Google Drive (`rclone`) hydration.

## Architecture

`studio-os-engine` contains **pure rendering, validation, and orchestration code only** (MIT licensed, zero proprietary brand assets or client data). At runtime, it hydrates brand tokens, vector SVG logos, media catalogs, and daily queues from a private cloud drive (`Studio-OS-Drive`) and pushes rendered deliverables directly back to cloud storage.

### Core Modules

- **`engines/visual-engine`**: Headless Playwright Chromium renderer (`deviceScaleFactor: 2`) for `@2x` Retina social posts, seamless carousels, Bento infographics, and multi-page A4 landscape brand books with automatic `<bdi dir="ltr">` bidi isolation and strict `letter-spacing: 0px` Arabic shaping.
- **`engines/motion-engine`**: Remotion v4 vertical video engine strictly locked to **`1080x1920 @ 60fps`**, featuring `-22dB` automatic BGM voiceover ducking, word-synced multi-tier captions, and the `@motion-editorial` component kit (`DynamicSpeakerDock`, `DirectionalGoboStage`, `CoDirector3DMonitorStage`, `MonochromeCollageStage`, `SplitComparisonSlider`, `IrisPortalTransition`, `OpticalDefocusMorph`, `ThreeTierCaptions`, and more).
- **`scripts/cloud-tts-align.py`**: Zero-Colab cloud audio pipeline using `google-genai` (`api_version="v1beta"`) with `gemini-3.8-flash-lite-tts` (Standard) and `gemini-3.8-flash-tts` (Hero), per-brand API key routing (`GEMINI_API_KEY_<BRAND_UPPER>` -> `GEMINI_API_KEY`), `faster-whisper` (`compute_type="int8"`, `word_timestamps=True`) Arabic pronunciation QA (`>= 90%` normalized match + required token checks), `auto-editor` silence trimming, and `.motion-order.json` compilation.
- **`scripts/brand-hydrate.mjs`**: Runtime hydration of `00-BRANDS/<slug>/` into `brands/<slug>/` (git-ignored except for the synthetic `brands/_demo/` fixture).
- **`scripts/build-publishing-hub.mjs`**: Zero-LLM standalone RTL `publishing-hub.html` compiler with canonical deduplication and timestamp-safe override preservation.
- **`.github/workflows/nightly-factory.yml`**: Multi-brand parallel nightly factory (`0 0 * * *` / `03:00` Istanbul + `workflow_dispatch`, `max-parallel: 10`, zero `.mp4` GitHub Artifacts, sanitized status-only logs).

## Drive Layout (`Studio-OS-Drive`)

```text
Studio-OS-Drive/
├── 00-BRANDS/<brand>/                 # Hydrated at runtime (tokens.json, logos/*.svg, media-catalog.json)
├── 01-INBOX/
│   ├── images/ & audio/ & videos/     # Incoming plates & pre-supplied audio
│   └── queue/
│       ├── pending/daily-*.json       # Schema v4.0 daily multi-brand queues
│       ├── ready/<batchId>/           # Compiled visual/motion orders & aligned 24kHz WAVs
│       ├── needs-review/<batchId>/    # Isolated reels failing 3 TTS QA attempts
│       └── done/<batchId>/            # Completed and archived queue batches
├── 02-DELIVERIES/<brand>/<YYYY-MM>/
│   ├── social-posts/                  # Rendered @2x PNG posts & carousels
│   ├── motion-reels/                  # Rendered 1080x1920 @ 60fps MP4 reels & 9:16 covers
│   ├── manifests/                     # JSON delivery manifests
│   └── publishing-hub.html            # Compiled standalone review & scheduling hub
└── 03-ARCHIVE/                        # Deduplicated reusable plate & media archive
```

## Quick Start (Local Validation with `_demo`)

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm order:check -- --all-brands
pnpm queue:validate templates/daily-queue.example.json
```

## GitHub Actions Secrets

Configure the following repository secrets in GitHub (`Settings -> Secrets and variables -> Actions`):

- `RCLONE_CONF_B64`: Base64-encoded `rclone.conf` pointing to the storage remote containing `Studio-OS-Drive`.
- `GEMINI_API_KEY`: Default fallback Google AI Studio API key for Gemini 3.8 TTS synthesis.
- `GEMINI_API_KEYS_JSON` *(optional)*: JSON object mapping brand slugs (`{"brand-a":"AIza...","brand-b":"AIza..."}`) to dedicated free-tier AI Studio API keys to isolate daily TTS quotas across brands without hardcoding brand names in public workflow YAML (local CLI also supports `GEMINI_API_KEY_<BRAND_UPPER>`).
- `HUB_API_URL` / `HUB_SYNC_TOKEN` *(optional)*: Live Cloud Hub sync endpoint and bearer token.

## License

MIT — see [LICENSE](./LICENSE).
