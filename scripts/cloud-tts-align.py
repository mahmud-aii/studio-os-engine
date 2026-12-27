#!/usr/bin/env python3
"""Zero-Colab Cloud TTS + CPU Word-Alignment Compiler for studio-os-engine.

Features:
- Per-brand Gemini API key routing (`GEMINI_API_KEY_<BRAND_UPPER>` -> `GEMINI_API_KEY`).
- Gemini 3.8 TTS (`gemini-3.8-flash-lite-tts` Standard default, `gemini-3.8-flash-tts` Hero)
  over `google-genai` `api_version="v1beta"` with voice `"Puck"`, 24kHz LINEAR16 WAV output,
  fail-fast on HTTP 400/client errors, and backoff retries on transient 429/5xx.
- Hard ban on deprecated `gemini-2.5-*-preview-tts` models.
- Lightweight CPU Arabic pronunciation QA (`>= 90%` normalized match + `requiredQaTokens`)
  and word-level timestamps via `faster-whisper` (`compute_type="int8"`, `word_timestamps=True`),
  plus optional `gemini-transcribe-1` mode.
- Silence trimming (`auto-editor` with `ffmpeg silenceremove` fallback) + EBU R128 loudness
  normalization (`-16 LUFS`, 24kHz mono `pcm_s16le`) and `1080x1920 @ 60fps` `.motion-order.json`
  compilation.
- Non-blocking QA failure isolation into `--needs-review-dir` (exit code 42 in single-reel mode).
- Strict public log hygiene: never prints raw scripts, transcripts, prompts, captions, or secrets.
"""

from __future__ import annotations

import argparse
import base64
import copy
import datetime
import difflib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time
import wave
from typing import Any

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent

ALLOWED_TTS_MODELS = ("gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts")
DEFAULT_TTS_MODEL = "gemini-3.8-flash-lite-tts"
BANNED_TTS_RE = re.compile(r"^gemini-2\.5-.*-preview-tts$", re.IGNORECASE)
DEFAULT_VOICE_NAME = "Puck"
DEFAULT_TEMPERATURES = [0.8, 0.75, 0.85]
DEFAULT_MIN_MATCH_SCORE = 0.90
AUTO_EDITOR_MARGIN_SEC = 0.35
EXIT_NEEDS_REVIEW = 42

ARABIC_DIACRITICS_RE = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]")
HTML_TAG_RE = re.compile(r"<[^>]+>")
NON_WORD_AR_RE = re.compile(r"[^\u0621-\u064A0-9a-zA-Z\s]+")
EASTERN_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
IMAGE_EXT_RE = re.compile(r"\.(png|jpg|jpeg|webp|svg)$", re.IGNORECASE)


def brand_env_suffix(brand: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", str(brand or "").strip()).strip("_")
    return cleaned.upper()


def resolve_brand_gemini_api_key(brand: str, environ: dict[str, str] | None = None) -> tuple[str, str]:
    """Resolve per-brand Gemini API key with fallback to `GEMINI_API_KEY`.

    Checks in order:
    1. Direct env var `GEMINI_API_KEY_<BRAND_UPPER>`
    2. Explicit JSON map secret `GEMINI_API_KEYS_JSON` (by `<brand>`, `<BRAND_UPPER>`, or `GEMINI_API_KEY_<BRAND_UPPER>`)
    3. Default fallback `GEMINI_API_KEY`
    Returns `(api_key, source_tag)` where `source_tag` is `'brand'` or `'fallback'`.
    """
    env = environ if environ is not None else os.environ
    keys_map: dict[str, Any] = {}
    raw_json = (env.get("GEMINI_API_KEYS_JSON") or "").strip()
    if raw_json:
        try:
            parsed = json.loads(raw_json)
            if isinstance(parsed, dict):
                keys_map = parsed
        except Exception:
            keys_map = {}

    suffix = brand_env_suffix(brand)
    clean_brand = str(brand or "").strip()
    if suffix:
        brand_var = f"GEMINI_API_KEY_{suffix}"
        brand_key = str(
            env.get(brand_var)
            or keys_map.get(clean_brand)
            or keys_map.get(suffix)
            or keys_map.get(brand_var)
            or ""
        ).strip()
        if brand_key:
            return brand_key, "brand"

    fallback_key = str(
        env.get("GEMINI_API_KEY") or keys_map.get("default") or keys_map.get("GEMINI_API_KEY") or ""
    ).strip()
    if fallback_key:
        return fallback_key, "fallback"

    expected_var = f"GEMINI_API_KEY_{suffix}" if suffix else "GEMINI_API_KEY"
    raise RuntimeError(f"Missing Gemini API key secret ({expected_var} or GEMINI_API_KEY)")


def assert_allowed_tts_model(model_name: str) -> str:
    cleaned = str(model_name or DEFAULT_TTS_MODEL).strip() or DEFAULT_TTS_MODEL
    if BANNED_TTS_RE.match(cleaned):
        raise ValueError(
            f"Deprecated TTS model '{cleaned}' is permanently banned; use {list(ALLOWED_TTS_MODELS)}"
        )
    if cleaned not in ALLOWED_TTS_MODELS:
        raise ValueError(
            f"Unsupported TTS model '{cleaned}'; allowed models: {list(ALLOWED_TTS_MODELS)}"
        )
    return cleaned


def resolve_brands_root() -> pathlib.Path:
    override = (os.environ.get("STUDIO_BRANDS_DIR") or "").strip()
    return (REPO_ROOT / override).resolve() if override else (REPO_ROOT / "brands")


def load_brand_meta(brand: str) -> dict[str, Any]:
    slug = str(brand or "").strip()
    if not slug or ".." in slug or "/" in slug:
        return {"divisionPrefixes": {}, "contact": {}, "complianceRules": []}
    meta_path = resolve_brands_root() / slug / "brand-meta.json"
    if not meta_path.exists():
        return {"divisionPrefixes": {}, "contact": {}, "complianceRules": []}
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        return {
            "divisionPrefixes": data.get("divisionPrefixes") or {},
            "contact": data.get("contact") or {},
            "complianceRules": data.get("complianceRules") or [],
        }
    except Exception:
        return {"divisionPrefixes": {}, "contact": {}, "complianceRules": []}


def load_media_catalog_index(brand: str) -> dict[str, str]:
    slug = str(brand or "").strip()
    cat_path = resolve_brands_root() / slug / "media-catalog.json"
    index: dict[str, str] = {}
    if not cat_path.exists():
        return index
    try:
        data = json.loads(cat_path.read_text(encoding="utf-8"))
        for plate in data.get("plates") or []:
            pid = str(plate.get("id") or "").strip()
            base = str(plate.get("baseName") or "").strip()
            if pid and base:
                index[pid] = base
            if base:
                index[base] = base
    except Exception:
        pass
    return index


def get_division_prefix(brand: str, division: str) -> str:
    prefixes = load_brand_meta(brand).get("divisionPrefixes") or {}
    if not prefixes:
        return ""
    if not division:
        return str(prefixes.get("group") or "")
    return str(prefixes.get(division) or prefixes.get("group") or "")


def sanitize_slug(raw: str, max_len: int = 12) -> str:
    s = re.sub(r"[^a-z0-9-]+", "-", str(raw or "").lower())
    s = re.sub(r"-+", "-", s).strip("-")
    if max_len > 0 and len(s) > max_len:
        s = s[:max_len].rstrip("-")
    return s or "batch"


def resolve_plate_media_path(raw_plate: str, catalog_index: dict[str, str]) -> str:
    cleaned = str(raw_plate or "").strip().replace("\\", "/").lstrip("/")
    if not cleaned or ".." in cleaned:
        raise ValueError("Invalid plate reference")
    if cleaned.startswith("images/") and IMAGE_EXT_RE.search(cleaned):
        return cleaned

    stem = IMAGE_EXT_RE.sub("", re.sub(r"^images/", "", cleaned))
    if cleaned in catalog_index or stem in catalog_index:
        base_name = catalog_index.get(cleaned) or catalog_index.get(stem)
        ext_match = IMAGE_EXT_RE.search(cleaned)
        ext = ext_match.group(0).lower() if ext_match else ".jpg"
        return f"images/{base_name}{ext}"

    if IMAGE_EXT_RE.search(cleaned):
        return f"images/{pathlib.PurePosixPath(cleaned).name}"
    return f"images/{stem}.jpg"


def normalize_arabic_for_qa(text: str) -> str:
    s = HTML_TAG_RE.sub(" ", str(text or ""))
    s = s.translate(EASTERN_DIGITS)
    s = ARABIC_DIACRITICS_RE.sub("", s)
    s = re.sub(r"[أإآٱ]", "ا", s)
    s = s.replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي").replace("ة", "ه")
    s = NON_WORD_AR_RE.sub(" ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def normalize_arabic_phonetic_asr(text: str) -> str:
    """Fold common faster-whisper Arabic orthographic homophones (emphatics & elided hamzat-al-wasl)."""
    s = normalize_arabic_for_qa(text)
    s = s.replace("ط", "ت").replace("ص", "س").replace("ض", "د").replace("ظ", "ز")
    s = re.sub(r"\b([بفولك])ا", r"\1", s)
    s = re.sub(r"\bا([ستدزكقبفجشخرلمنهويعغح])", r"\1", s)
    return s


def _strip_arabic_proclitics(word: str) -> str:
    w = re.sub(r"^(?:وال|بال|كال|فال|لل|ال)", "", word)
    if len(w) >= 5 and w[0] in "بفولك":
        w = w[1:]
    return w


ARABIC_NUMERAL_WORD_ALIASES: dict[str, tuple[str, ...]] = {
    "واحد": ("1",),
    "اثنين": ("2",),
    "ثلاث": ("3",),
    "ثلاثه": ("3",),
    "اربع": ("4",),
    "اربعه": ("4",),
    "خمس": ("5",),
    "خمسه": ("5",),
    "الخامس": ("5", "05"),
    "سبع": ("7",),
    "سبعه": ("7",),
    "عشر": ("10",),
    "عشره": ("10",),
    "عشرين": ("20", "24"),
    "عشرون": ("20", "24"),
    "ثلاثين": ("30",),
    "خمسين": ("50", "150"),
    "ستين": ("60", "+60"),
    "ستون": ("60", "+60"),
    "سبعين": ("70",),
    "ثمانين": ("80",),
    "تسعين": ("90",),
    "مئه": ("100", "150", "150000"),
    "ميه": ("100", "150", "150000"),
    "مائه": ("100", "150", "150000"),
    "الف": ("1000", "150000"),
}


def score_arabic_pronunciation(
    expected_script: str,
    transcript_text: str,
    required_tokens: list[str] | None,
) -> dict[str, Any]:
    norm_exp = normalize_arabic_for_qa(expected_script)
    norm_act = normalize_arabic_for_qa(transcript_text)

    char_ratio = (
        difflib.SequenceMatcher(None, norm_exp, norm_act, autojunk=False).ratio()
        if norm_exp
        else 0.0
    )
    word_ratio = (
        difflib.SequenceMatcher(None, norm_exp.split(), norm_act.split(), autojunk=False).ratio()
        if norm_exp
        else 0.0
    )
    match_score = round(max(char_ratio, (char_ratio * 0.65) + (word_ratio * 0.35)), 4)

    act_words = set(norm_act.split())
    phon_act = normalize_arabic_phonetic_asr(transcript_text)
    phon_words = set(phon_act.split())
    phon_roots = {_strip_arabic_proclitics(w) for w in phon_words if len(w) >= 3}
    matched_count = 0
    missing_indices: list[int] = []
    for idx, tok in enumerate(required_tokens or []):
        nt = normalize_arabic_for_qa(tok)
        if not nt:
            continue
        bare = nt[2:] if nt.startswith("ال") and len(nt) > 4 else nt
        pt = normalize_arabic_phonetic_asr(tok)
        pbare = _strip_arabic_proclitics(normalize_arabic_phonetic_asr(bare))
        num_aliases = ARABIC_NUMERAL_WORD_ALIASES.get(nt, ()) + ARABIC_NUMERAL_WORD_ALIASES.get(
            bare, ()
        )
        numeric_hit = any(alias in act_words or alias in norm_act for alias in num_aliases)
        exact_or_phon = (
            numeric_hit
            or nt in norm_act
            or bare in norm_act
            or nt in act_words
            or bare in act_words
            or (len(pt) >= 3 and (pt in phon_act or pt in phon_words))
            or (len(pbare) >= 3 and (pbare in phon_act or pbare in phon_words or pbare in phon_roots))
        )
        fuzzy_phon = False
        if not exact_or_phon and len(pbare) >= 4:
            min_fuzzy = 0.74 if len(pbare) == 4 else 0.80
            fuzzy_phon = any(
                abs(len(cand) - len(pbare)) <= 2
                and difflib.SequenceMatcher(None, pbare, cand, autojunk=False).ratio() >= min_fuzzy
                for cand in phon_roots
            )
        if exact_or_phon or fuzzy_phon:
            matched_count += 1
        else:
            missing_indices.append(idx)

    return {
        "matchScore": match_score,
        "charSimilarity": round(char_ratio, 4),
        "wordSimilarity": round(word_ratio, 4),
        "matchedTokenCount": matched_count,
        "missingTokenCount": len(missing_indices),
        "missingTokenIndices": missing_indices,
    }


def wav_duration_seconds(wav_path: pathlib.Path) -> float:
    try:
        import soundfile as sf

        return round(float(sf.info(str(wav_path)).duration), 3)
    except Exception:
        with wave.open(str(wav_path), "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate() or 24000
            return round(float(frames) / float(rate), 3)


def wrap_linear16_pcm_to_wav(
    raw_bytes: bytes,
    wav_path: pathlib.Path,
    sample_rate: int = 24000,
) -> float:
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    if raw_bytes[:4] == b"RIFF":
        wav_path.write_bytes(raw_bytes)
    else:
        if len(raw_bytes) % 2 != 0:
            raw_bytes = raw_bytes[:-1]
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)  # 16-bit signed LINEAR16 PCM
            wf.setframerate(sample_rate)
            wf.writeframes(raw_bytes)
    return wav_duration_seconds(wav_path)


def is_transient_tts_exception(err: Exception, api_error_cls: Any) -> tuple[bool, int, str]:
    if api_error_cls is not None and isinstance(err, api_error_cls):
        code = int(getattr(err, "code", 0) or 0)
        status = str(getattr(err, "status", "") or "").upper()
        # Fail fast immediately on HTTP 400 and all non-408/429 4xx client errors
        if 400 <= code < 500 and code not in (408, 429):
            return False, code, status or "CLIENT_ERROR"
        if code in (408, 429) or (500 <= code < 600) or status in (
            "RESOURCE_EXHAUSTED",
            "UNAVAILABLE",
            "INTERNAL",
            "DEADLINE_EXCEEDED",
        ):
            return True, code, status
        return False, code, status

    transient_names = (
        "Timeout",
        "Connect",
        "Network",
        "Transport",
        "Protocol",
        "Stream",
        "ReadError",
        "WriteError",
        "Chunked",
    )
    if isinstance(err, (ConnectionError, TimeoutError, OSError)) or any(
        tok in type(err).__name__ for tok in transient_names
    ):
        return True, 0, type(err).__name__
    return False, 0, type(err).__name__


def build_tts_request_payload(
    types_mod: Any,
    script_ar: str,
    style_prompt_en: str,
    voice_name: str,
) -> tuple[list[Any], Any]:
    clean_script = str(script_ar or "").strip()
    if not clean_script:
        raise ValueError("Voiceover script is empty")
    clean_style = str(style_prompt_en or "").strip().rstrip(":").strip()

    part_kwargs: dict[str, Any] = {"text": clean_script}
    if clean_style and hasattr(types_mod, "SpeechMetadata"):
        part_kwargs["speech_metadata"] = types_mod.SpeechMetadata(style=clean_style)
    elif clean_style:
        part_kwargs["text"] = f"{clean_style}: {clean_script}"

    contents = [
        types_mod.Content(
            role="user",
            parts=[types_mod.Part(**part_kwargs)],
        )
    ]

    if (
        str(voice_name).startswith(("voice_", "voicekey_"))
        and hasattr(types_mod.VoiceConfig, "model_fields")
        and "voice" in types_mod.VoiceConfig.model_fields
    ):
        voice_cfg = types_mod.VoiceConfig(voice=voice_name)
    else:
        voice_cfg = types_mod.VoiceConfig(
            prebuilt_voice_config=types_mod.PrebuiltVoiceConfig(voice_name=voice_name)
        )

    # Verified payload: Gemini 3.8 TTS rejects `temperature` in GenerateContentConfig with HTTP 400.
    cfg = types_mod.GenerateContentConfig(
        response_modalities=["AUDIO"],
        speech_config=types_mod.SpeechConfig(voice_config=voice_cfg),
    )
    return contents, cfg


def synthesize_puck_wav(
    genai_client: Any,
    types_mod: Any,
    api_error_cls: Any,
    script_ar: str,
    style_prompt_en: str,
    out_wav: pathlib.Path,
    model_name: str = DEFAULT_TTS_MODEL,
    voice_name: str = DEFAULT_VOICE_NAME,
) -> float:
    verified_model = assert_allowed_tts_model(model_name)
    contents, cfg = build_tts_request_payload(
        types_mod=types_mod,
        script_ar=script_ar,
        style_prompt_en=style_prompt_en,
        voice_name=voice_name,
    )
    last_err: Exception | None = None
    for net_try in range(1, 4):
        try:
            resp = genai_client.models.generate_content(
                model=verified_model,
                contents=contents,
                config=cfg,
            )
            inline = None
            for cand in getattr(resp, "candidates", []) or []:
                content = getattr(cand, "content", None)
                for part in getattr(content, "parts", []) or []:
                    if getattr(part, "inline_data", None) and getattr(part.inline_data, "data", None):
                        inline = part.inline_data
                        break
                if inline:
                    break
            if not inline:
                finish_reasons = [
                    str(getattr(c, "finish_reason", ""))
                    for c in (getattr(resp, "candidates", []) or [])
                ]
                raise ValueError(f"Empty audio response from Gemini TTS (finish={finish_reasons})")

            raw = (
                base64.b64decode(inline.data)
                if isinstance(inline.data, str)
                else bytes(inline.data)
            )
            return wrap_linear16_pcm_to_wav(raw, out_wav, sample_rate=24000)
        except Exception as err:
            last_err = err
            is_transient, code, status = is_transient_tts_exception(err, api_error_cls)
            if not is_transient:
                raise RuntimeError(
                    f"Gemini TTS fail-fast (http={code or 'N/A'}, status={status or 'CLIENT_ERROR'}, model={verified_model})"
                ) from err
            if net_try < 3:
                wait_s = 4 * (2 ** (net_try - 1))
                print(
                    f"[tts-align] transient_retry={net_try}/3 code={code or status} wait={wait_s}s",
                    flush=True,
                )
                time.sleep(wait_s)
    raise RuntimeError(f"Gemini TTS exhausted 3 network retries ({type(last_err).__name__})")


class ArabicTranscriber:
    """CPU int8 faster-whisper word-timestamp transcriber with optional gemini-transcribe-1 mode."""

    def __init__(
        self,
        mode: str = "faster-whisper",
        whisper_model_size: str = "small",
        genai_client: Any = None,
        types_mod: Any = None,
    ) -> None:
        self.mode = mode
        self.whisper_model_size = whisper_model_size
        self.genai_client = genai_client
        self.types_mod = types_mod
        self._fw_model: Any = None

    def _ensure_faster_whisper(self) -> Any:
        if self._fw_model is None:
            from faster_whisper import WhisperModel

            cpu_threads = max(2, min(4, os.cpu_count() or 2))
            self._fw_model = WhisperModel(
                self.whisper_model_size,
                device="cpu",
                compute_type="int8",
                cpu_threads=cpu_threads,
            )
        return self._fw_model

    @staticmethod
    def _decode_wav_16khz_f32(wav_path: pathlib.Path) -> Any:
        import numpy as np

        proc = subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-threads",
                "0",
                "-i",
                str(wav_path),
                "-f",
                "f32le",
                "-ac",
                "1",
                "-acodec",
                "pcm_f32le",
                "-ar",
                "16000",
                "-",
            ],
            check=True,
            capture_output=True,
        )
        return np.frombuffer(proc.stdout, dtype=np.float32).copy()

    def transcribe(self, wav_path: pathlib.Path, align_words: bool = True) -> dict[str, Any]:
        if self.mode == "gemini-transcribe-1":
            return self._transcribe_via_gemini(wav_path)

        model = self._ensure_faster_whisper()
        audio_f32 = self._decode_wav_16khz_f32(wav_path)
        segments_iter, _ = model.transcribe(
            audio_f32,
            language="ar",
            beam_size=5,
            word_timestamps=align_words,
            vad_filter=True,
        )
        texts: list[str] = []
        words: list[dict[str, Any]] = []
        for seg in segments_iter:
            seg_text = str(getattr(seg, "text", "") or "").strip()
            if seg_text:
                texts.append(seg_text)
            if align_words:
                for w in getattr(seg, "words", None) or []:
                    w_txt = str(getattr(w, "word", "") or "").strip()
                    w_start = getattr(w, "start", None)
                    w_end = getattr(w, "end", None)
                    if w_txt and w_start is not None and w_end is not None:
                        words.append(
                            {
                                "word": w_txt,
                                "start": round(float(w_start), 3),
                                "end": round(float(w_end), 3),
                            }
                        )
        return {"transcript": " ".join(texts).strip(), "words": words}

    def _transcribe_via_gemini(self, wav_path: pathlib.Path) -> dict[str, Any]:
        if self.genai_client is None or self.types_mod is None:
            raise RuntimeError("gemini-transcribe-1 mode requires initialized google-genai client")
        transcribe_model = (
            os.environ.get("STUDIO_GEMINI_TRANSCRIBE_MODEL") or "gemini-transcribe-1"
        ).strip()
        audio_bytes = wav_path.read_bytes()
        prompt = (
            "Transcribe this Arabic voiceover verbatim and return strict JSON with keys "
            "'transcript' (string) and 'words' (array of {'word': string, 'start': number, 'end': number} in seconds)."
        )
        resp = self.genai_client.models.generate_content(
            model=transcribe_model,
            contents=[
                self.types_mod.Content(
                    role="user",
                    parts=[
                        self.types_mod.Part.from_bytes(data=audio_bytes, mime_type="audio/wav"),
                        self.types_mod.Part(text=prompt),
                    ],
                )
            ],
            config=self.types_mod.GenerateContentConfig(response_mime_type="application/json"),
        )
        parsed = json.loads(resp.text or "{}")
        raw_words = parsed.get("words") or []
        clean_words = [
            {
                "word": str(w["word"]).strip(),
                "start": round(float(w["start"]), 3),
                "end": round(float(w["end"]), 3),
            }
            for w in raw_words
            if isinstance(w, dict) and "word" in w and "start" in w and "end" in w
        ]
        return {"transcript": str(parsed.get("transcript") or "").strip(), "words": clean_words}


def trim_leading_trailing_wav(
    src_wav: pathlib.Path,
    dest_wav: pathlib.Path,
    margin_sec: float = AUTO_EDITOR_MARGIN_SEC,
) -> float:
    """Trim dead leading/trailing silence into 24kHz mono pcm_s16le prior to word alignment."""
    dest_wav.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmpd:
        ae_out = pathlib.Path(tmpd) / "ae_trimmed.wav"
        trimmed_input = src_wav
        if shutil.which("auto-editor"):
            ae_res = subprocess.run(
                [
                    "auto-editor",
                    str(src_wav),
                    "--margin",
                    f"{margin_sec}sec",
                    "--no-open",
                    "-o",
                    str(ae_out),
                ],
                capture_output=True,
                text=True,
            )
            if ae_res.returncode == 0 and ae_out.exists():
                trimmed_input = ae_out

        af_chain = (
            "highpass=f=75"
            if trimmed_input != src_wav
            else "highpass=f=75,silenceremove=start_periods=1:start_duration=0.12:start_threshold=-44dB"
        )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(trimmed_input),
                "-af",
                af_chain,
                "-ar",
                "24000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                str(dest_wav),
            ],
            check=True,
            capture_output=True,
        )
    return wav_duration_seconds(dest_wav)


def suppress_interword_breath_gasps(
    wav_path: pathlib.Path,
    words: list[dict[str, Any]],
    guard_sec: float = 0.035,
    min_gap_sec: float = 0.12,
    fade_sec: float = 0.025,
    floor_gain: float = 0.14,
    breath_ceiling_dbfs: float = -21.0,
) -> int:
    """Attenuate non-vocal inhalation gasps inside inter-word gaps using 25ms cosine ramps.

    Preserves 100% of spoken word onsets/codas and zero sample-length drift.
    Returns count of attenuated breath intervals.
    """
    if not wav_path.exists():
        return 0

    import math
    import numpy as np

    with wave.open(str(wav_path), "rb") as wf:
        n_channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        sample_rate = wf.getframerate() or 24000
        n_frames = wf.getnframes()
        raw_pcm = wf.readframes(n_frames)

    if sampwidth != 2 or n_channels != 1 or n_frames < int(sample_rate * 0.25):
        return 0

    samples = np.frombuffer(raw_pcm, dtype=np.int16).astype(np.float32) / 32768.0
    total_sec = float(len(samples)) / float(sample_rate)

    # Build candidate non-speech intervals from faster-whisper word boundaries
    candidate_gaps: list[tuple[float, float]] = []
    if words:
        sorted_w = sorted(words, key=lambda w: float(w["start"]))
        first_s = float(sorted_w[0]["start"]) - guard_sec
        if first_s >= min_gap_sec:
            candidate_gaps.append((0.0, first_s))
        for i in range(len(sorted_w) - 1):
            g_start = float(sorted_w[i]["end"]) + guard_sec
            g_end = float(sorted_w[i + 1]["start"]) - guard_sec
            if g_end - g_start >= min_gap_sec:
                candidate_gaps.append((g_start, g_end))
        last_e = float(sorted_w[-1]["end"]) + (guard_sec * 1.4)
        if total_sec - last_e >= min_gap_sec:
            candidate_gaps.append((last_e, total_sec))

    breath_ceiling_lin = 10.0 ** (breath_ceiling_dbfs / 20.0)
    gate_thresh_lin = 10.0 ** (-34.0 / 20.0)
    fade_n = max(8, int(round(fade_sec * sample_rate)))
    attenuated_count = 0

    for g_start, g_end in candidate_gaps:
        i0 = max(0, min(len(samples), int(round(g_start * sample_rate))))
        i1 = max(i0, min(len(samples), int(round(g_end * sample_rate))))
        seg_len = i1 - i0
        if seg_len < fade_n * 2:
            continue

        seg = samples[i0:i1]
        seg_rms = float(np.sqrt(np.mean(seg * seg) + 1e-12))
        seg_peak = float(np.max(np.abs(seg)))
        # Only attenuate genuine breath/noise gaps, never unaligned loud speech words
        if seg_rms > breath_ceiling_lin or seg_peak > 0.32 or seg_rms < 1e-5:
            continue

        target_gain = floor_gain if seg_rms >= gate_thresh_lin else (floor_gain * 0.65)
        env = np.full(seg_len, target_gain, dtype=np.float32)
        ramp = 0.5 * (1.0 + np.cos(np.linspace(0.0, math.pi, fade_n, dtype=np.float32)))
        # Start of gap: 1.0 -> target_gain; end of gap: target_gain -> 1.0
        env[:fade_n] = target_gain + (1.0 - target_gain) * ramp
        env[-fade_n:] = target_gain + (1.0 - target_gain) * ramp[::-1]
        samples[i0:i1] = seg * env
        attenuated_count += 1

    pcm_out = np.clip(np.round(samples * 32767.0), -32768, 32767).astype(np.int16)
    with wave.open(str(wav_path), "wb") as wf_out:
        wf_out.setnchannels(1)
        wf_out.setsampwidth(2)
        wf_out.setframerate(sample_rate)
        wf_out.writeframes(pcm_out.tobytes())

    return attenuated_count


def normalize_voiceover_lufs(
    src_wav: pathlib.Path,
    dest_wav: pathlib.Path,
    target_lufs: float = -14.0,
) -> float:
    """Apply soft downward breath gate on deep gaps + EBU R128 -14 LUFS loudness normalization."""
    dest_wav.parent.mkdir(parents=True, exist_ok=True)
    af_chain = (
        "highpass=f=75,"
        "agate=threshold=0.012:ratio=2.6:attack=12:release=95:range=0.18,"
        f"loudnorm=I={target_lufs:.1f}:TP=-1.5:LRA=10"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(src_wav),
            "-af",
            af_chain,
            "-ar",
            "24000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(dest_wav),
        ],
        check=True,
        capture_output=True,
    )
    return wav_duration_seconds(dest_wav)


def trim_and_normalize_wav(
    src_wav: pathlib.Path,
    dest_wav: pathlib.Path,
    margin_sec: float = AUTO_EDITOR_MARGIN_SEC,
    target_lufs: float = -14.0,
) -> float:
    with tempfile.TemporaryDirectory() as tmpd:
        stage_wav = pathlib.Path(tmpd) / "trimmed_pre.wav"
        trim_leading_trailing_wav(src_wav, stage_wav, margin_sec=margin_sec)
        return normalize_voiceover_lufs(stage_wav, dest_wav, target_lufs=target_lufs)


ACCENT_TOKEN_RE = re.compile(r"(?:[A-Za-z]{2,}|[0-9٠-٩]+|\+\d+)")


def split_cue_into_short_phrases(
    text: str,
    highlight: str | None = None,
    max_words: int = 6,
    max_chars: int = 44,
) -> list[dict[str, Any]]:
    tokens = [t for t in str(text or "").strip().split() if t]
    if not tokens:
        return []
    chunks: list[list[str]] = []
    cur: list[str] = []
    for tok in tokens:
        cand = " ".join(cur + [tok])
        if cur and (len(cur) >= max_words or len(cand) > max_chars):
            chunks.append(cur)
            cur = [tok]
        else:
            cur.append(tok)
    if cur:
        # Rebalance single-word orphan tail onto previous chunk if safe
        if len(cur) == 1 and chunks and len(chunks[-1]) < max_words:
            chunks[-1].append(cur[0])
        else:
            chunks.append(cur)

    out: list[dict[str, Any]] = []
    for ch in chunks:
        joined = " ".join(ch)
        entry: dict[str, Any] = {"text": joined, "tokens": ch}
        if highlight and highlight in joined:
            entry["highlight"] = highlight
        out.append(entry)
    return out


def build_word_synced_phrases(
    caption_inputs: list[Any],
    script_ar: str,
    words: list[dict[str, Any]],
    duration_sec: float,
) -> list[dict[str, Any]]:
    """Build single-line 4-6 word SignatureCaptionPhrase chunks locked to faster-whisper timestamps."""
    raw_cues = [
        {"text": c.strip(), "highlight": None}
        if isinstance(c, str)
        else {"text": str(c["text"]).strip(), "highlight": c.get("highlight")}
        for c in (caption_inputs or [])
    ]
    if not raw_cues and script_ar:
        raw_cues = [{"text": seg.strip(), "highlight": None} for seg in re.split(r"[.،؛!؟]+", script_ar) if seg.strip()]

    short_phrases: list[dict[str, Any]] = []
    for cue in raw_cues:
        short_phrases.extend(
            split_cue_into_short_phrases(cue["text"], cue.get("highlight"), max_words=6, max_chars=44)
        )
    if not short_phrases:
        return []

    flat_display_tokens: list[tuple[int, int, str, bool]] = []
    for p_idx, ph in enumerate(short_phrases):
        hl = str(ph.get("highlight") or "").strip()
        hl_tokens = set(hl.split()) if hl else set()
        for t_idx, tok in enumerate(ph["tokens"]):
            clean_tok = tok.strip("،.؛:؟!\"'()[]{}")
            is_acc = bool(
                (hl and (clean_tok in hl_tokens or (len(clean_tok) >= 3 and clean_tok in hl)))
                or ACCENT_TOKEN_RE.search(clean_tok)
            )
            flat_display_tokens.append((p_idx, t_idx, tok, is_acc))

    n_disp = len(flat_display_tokens)
    total_dur = max(1.0, float(duration_sec))

    if not words:
        step = total_dur / max(1, n_disp)
        timed_map: dict[int, list[dict[str, Any]]] = {}
        for idx, (p_idx, _t_idx, tok, is_acc) in enumerate(flat_display_tokens):
            w_s = round(idx * step, 3)
            w_e = round(min(total_dur, (idx + 1) * step), 3)
            timed_map.setdefault(p_idx, []).append(
                {"text": tok, "startSec": w_s, "endSec": max(round(w_s + 0.12, 3), w_e), "accent": is_acc}
            )
        return [
            {
                "id": f"phrase-{p_idx + 1:02d}",
                "startSec": w_list[0]["startSec"],
                "endSec": w_list[-1]["endSec"],
                "words": w_list,
            }
            for p_idx, w_list in sorted(timed_map.items())
        ]

    # Sequence-align normalized display tokens against faster-whisper words monotonically
    disp_norm = [normalize_arabic_phonetic_asr(t[2]) or t[2].lower() for t in flat_display_tokens]
    asr_norm = [normalize_arabic_phonetic_asr(w["word"]) or str(w["word"]).lower() for w in words]
    n_asr = len(words)

    anchors: dict[int, tuple[int, int]] = {}
    sm = difflib.SequenceMatcher(None, disp_norm, asr_norm, autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                anchors[i1 + k] = (j1 + k, j1 + k)
        elif tag == "replace" and (i2 - i1) > 0 and (j2 - j1) > 0:
            span_i = i2 - i1
            span_j = j2 - j1
            for k in range(span_i):
                a0 = j1 + int((k * span_j) // span_i)
                a1 = j1 + max(int((k * span_j) // span_i), int(((k + 1) * span_j - 1) // span_i))
                anchors[i1 + k] = (min(n_asr - 1, a0), min(n_asr - 1, max(a0, a1)))

    # Interpolate any unanchored tokens monotonically between neighbors
    token_times: list[tuple[float, float]] = []
    for idx in range(n_disp):
        if idx in anchors:
            a0, a1 = anchors[idx]
            s_t = float(words[a0]["start"])
            e_t = float(words[a1]["end"])
            token_times.append((s_t, max(s_t + 0.08, e_t)))
        else:
            prev_end = token_times[-1][1] if token_times else float(words[0]["start"])
            next_anchor_idx = next((m for m in range(idx + 1, n_disp) if m in anchors), None)
            if next_anchor_idx is not None:
                next_start = float(words[anchors[next_anchor_idx][0]]["start"])
                rem = max(1, next_anchor_idx - idx)
                slot = max(0.08, (next_start - prev_end) / rem)
                s_t = prev_end
                e_t = max(s_t + 0.08, s_t + slot)
            else:
                rem = max(1, n_disp - idx)
                end_cap = max(prev_end + 0.12, float(words[-1]["end"]))
                slot = max(0.08, (end_cap - prev_end) / rem)
                s_t = prev_end
                e_t = min(total_dur, max(s_t + 0.08, s_t + slot))
            token_times.append((s_t, e_t))

    timed_phrases: dict[int, list[dict[str, Any]]] = {}
    for idx, (p_idx, _t_idx, tok, is_acc) in enumerate(flat_display_tokens):
        s_t, e_t = token_times[idx]
        timed_phrases.setdefault(p_idx, []).append(
            {
                "text": tok,
                "startSec": round(max(0.0, s_t), 3),
                "endSec": round(max(s_t + 0.08, e_t), 3),
                "accent": is_acc,
            }
        )

    out_phrases: list[dict[str, Any]] = []
    ordered_keys = sorted(timed_phrases.keys())
    for k_pos, p_idx in enumerate(ordered_keys):
        w_list = timed_phrases[p_idx]
        p_start = w_list[0]["startSec"]
        p_end = w_list[-1]["endSec"]
        if k_pos + 1 < len(ordered_keys):
            next_start = timed_phrases[ordered_keys[k_pos + 1]][0]["startSec"]
            # Hold phrase briefly across micro-pauses up to next phrase onset (max +0.28s)
            if next_start > p_end:
                p_end = round(min(next_start - 0.02, p_end + 0.28), 3)
        else:
            p_end = round(min(total_dur, p_end + 0.32), 3)
        out_phrases.append(
            {
                "id": f"phrase-{k_pos + 1:02d}",
                "startSec": round(p_start, 3),
                "endSec": round(max(p_start + 0.25, p_end), 3),
                "words": w_list,
            }
        )
    return out_phrases


def align_caption_cues_to_words(
    caption_inputs: list[Any],
    words: list[dict[str, Any]],
    duration_sec: float,
) -> list[dict[str, Any]]:
    phrases = build_word_synced_phrases(caption_inputs, "", words, duration_sec)
    out: list[dict[str, Any]] = []
    for ph in phrases:
        text = " ".join(w["text"] for w in ph["words"])
        acc_words = [w["text"] for w in ph["words"] if w.get("accent")]
        item: dict[str, Any] = {
            "text": text,
            "startMs": max(0, int(round(ph["startSec"] * 1000))),
            "endMs": max(250, int(round(ph["endSec"] * 1000))),
        }
        if acc_words:
            item["highlight"] = acc_words[0]
        out.append(item)
    return out


def resolve_signature_chapter_boundaries(
    sig_chapters: list[dict[str, Any]],
    words: list[dict[str, Any]],
    total_dur: float,
) -> list[tuple[float, float]]:
    """Compute voice-aligned [startSec, endSec] windows for Signature Hybrid chapters."""
    n_ch = len(sig_chapters)
    if n_ch == 0:
        return []
    weights = [float(ch.get("weight") or 1.0) for ch in sig_chapters]
    total_w = sum(weights) or float(n_ch)

    starts = [0.0]
    acc_w = 0.0
    for i in range(n_ch - 1):
        acc_w += weights[i]
        nominal = (acc_w / total_w) * total_dur
        anchor = str(sig_chapters[i + 1].get("anchorToken") or "").strip()
        snapped = None
        if anchor and words:
            norm_anchor = normalize_arabic_phonetic_asr(anchor)
            best_dist = 999.0
            for w in words:
                nw = normalize_arabic_phonetic_asr(w["word"])
                if norm_anchor and nw and (norm_anchor in nw or nw in norm_anchor):
                    ws = float(w["start"])
                    dist = abs(ws - nominal)
                    if dist <= max(3.6, total_dur * 0.22) and dist < best_dist:
                        best_dist = dist
                        snapped = max(0.0, ws - 0.06)
        if snapped is None and words:
            # Snap nominal boundary to nearest inter-word pause within +-1.2s
            best_pause_score = -1.0
            for wi in range(len(words) - 1):
                g0 = float(words[wi]["end"])
                g1 = float(words[wi + 1]["start"])
                mid = 0.5 * (g0 + g1)
                if abs(mid - nominal) <= 1.25:
                    pause_len = max(0.0, g1 - g0)
                    score = pause_len - (0.08 * abs(mid - nominal))
                    if score > best_pause_score:
                        best_pause_score = score
                        snapped = mid
        prev_s = starts[-1]
        min_s = prev_s + 2.6
        max_s = total_dur - (2.6 * (n_ch - 1 - i))
        chosen = snapped if snapped is not None else nominal
        starts.append(round(min(max_s, max(min_s, chosen)), 2))

    windows: list[tuple[float, float]] = []
    for i in range(n_ch):
        s_sec = 0.0 if i == 0 else starts[i]
        e_sec = round(total_dur, 2) if i == n_ch - 1 else starts[i + 1]
        windows.append((s_sec, max(round(s_sec + 1.5, 2), e_sec)))
    return windows


def snap_anchor_token_in_window(
    anchor_token: str,
    words: list[dict[str, Any]],
    win_start: float,
    win_end: float,
    nominal_sec: float,
    min_after_sec: float | None = None,
) -> float:
    floor_sec = max(win_start + 0.12, min_after_sec if min_after_sec is not None else win_start + 0.12)
    ceil_sec = max(floor_sec + 0.08, win_end - 0.25)
    norm_anchor = normalize_arabic_phonetic_asr(str(anchor_token or "").strip())
    if norm_anchor and words:
        best_dist = 999.0
        snapped: float | None = None
        for w in words:
            ws = float(w["start"])
            if ws < win_start - 0.18 or ws > win_end + 0.18:
                continue
            nw = normalize_arabic_phonetic_asr(w["word"])
            if nw and (norm_anchor in nw or nw in norm_anchor):
                dist = abs(ws - nominal_sec)
                if dist < best_dist:
                    best_dist = dist
                    snapped = max(0.0, ws - 0.04)
        if snapped is not None:
            return round(min(ceil_sec, max(floor_sec, snapped)), 3)
    return round(min(ceil_sec, max(floor_sec, nominal_sec)), 3)


def build_24_subbeat_timestamps(
    windows: list[tuple[float, float]],
    words: list[dict[str, Any]],
    total_dur: float,
) -> list[float]:
    """Distribute 24 continuous sub-beats across the chapters, snapping to real spoken word onsets."""
    if not windows:
        return [round((i / 24.0) * total_dur, 3) for i in range(24)]
    n_ch = len(windows)
    # Canonical 4-chapter sub-beat allocation: Ch01=5 (01..05), Ch02=8 (06..13), Ch03=6 (14..19), Ch04=5 (20..24)
    if n_ch == 4:
        counts = [5, 8, 6, 5]
    else:
        base = max(1, 24 // n_ch)
        counts = [base for _ in range(n_ch)]
        counts[-1] = max(1, 24 - sum(counts[:-1]))

    beats: list[float] = []
    for (s_sec, e_sec), cnt in zip(windows, counts):
        span = max(0.4, e_sec - s_sec)
        for k in range(cnt):
            nom = s_sec + (k / max(1, cnt)) * span
            if k > 0 and words:
                nearest = min(words, key=lambda w: abs(float(w["start"]) - nom))
                ws = float(nearest["start"])
                if s_sec <= ws < e_sec and abs(ws - nom) <= 0.48:
                    nom = ws
            prev = beats[-1] + 0.08 if beats else 0.0
            beats.append(round(min(total_dur - 0.04, max(prev, nom)), 3))
    return beats[:24]


def compile_motion_order_from_reel(
    queue: dict[str, Any],
    reel: dict[str, Any],
    audio_filename: str,
    duration_sec: float,
    words: list[dict[str, Any]],
    catalog_index: dict[str, str],
) -> dict[str, Any]:
    brand = queue["brand"]
    division = reel.get("division") or queue.get("division") or ""
    locale = reel.get("locale") or queue.get("locale") or "ar"
    total_dur = round(max(4.0, float(duration_sec) + 0.45), 2)
    resolved_plates = [
        resolve_plate_media_path(p, catalog_index) for p in (reel.get("visualPlates") or [])
    ]

    sig_chapters_raw = reel.get("signatureChapters") or []
    is_signature_hybrid = len(sig_chapters_raw) > 0
    compiled_cover: dict[str, Any] | None = None
    scenes: list[dict[str, Any]] = []

    word_phrases = build_word_synced_phrases(
        reel.get("captions") or [],
        reel.get("script") or "",
        words,
        duration_sec,
    )

    if is_signature_hybrid:
        windows = resolve_signature_chapter_boundaries(sig_chapters_raw, words, total_dur)
        chapters_out: list[dict[str, Any]] = []
        for idx, ch in enumerate(sig_chapters_raw):
            s_sec, e_sec = windows[idx]
            span_sec = max(1.5, e_sec - s_sec)
            ch_obj: dict[str, Any] = {
                "id": ch["id"],
                "chapterNumber": ch["chapterNumber"],
                "surface": ch["surface"],
                "kind": ch["kind"],
                "startSec": s_sec,
                "endSec": e_sec,
                "runningHead": ch["runningHead"],
                "headline": ch["headline"],
            }
            if ch.get("archivePlate"):
                ch_obj["plate"] = resolve_plate_media_path(ch["archivePlate"], catalog_index)
            elif resolved_plates:
                ch_obj["plate"] = resolved_plates[idx % len(resolved_plates)]

            for opt in (
                "tickIndex",
                "transition",
                "eyebrow",
                "highlightText",
                "subheadline",
                "monocleStrip",
                "objectPosition",
                "panYOffset",
                "upperMeltStopPct",
                "lowerSolidStopPct",
                "lowerFadeStopPct",
                "warmDuskGlow",
                "diagram",
                "legalEmblem",
                "ctaPrompt",
                "authorityLine",
                "handleOrUrl",
                "phoneOrSecondary",
            ):
                if ch.get(opt) is not None:
                    ch_obj[opt] = ch[opt]

            # Compile Chapter 01 progressive mid-screen mini-diagram timing
            if isinstance(ch.get("miniDiagram"), dict):
                raw_mini = ch["miniDiagram"]
                ratio = float(raw_mini.get("revealAtRatio") or 0.37)
                nom_mini = s_sec + span_sec * ratio
                mini_out: dict[str, Any] = {
                    "kind": raw_mini["kind"],
                    "originLabel": raw_mini["originLabel"],
                    "midLabel": raw_mini["midLabel"],
                    "terminalLabel": raw_mini["terminalLabel"],
                    "revealAtRatio": ratio,
                    "revealAtSec": snap_anchor_token_in_window(
                        str(raw_mini.get("anchorToken") or ""),
                        words,
                        s_sec,
                        e_sec,
                        nom_mini,
                        s_sec + 1.1,
                    ),
                }
                for m_opt in ("datumTag", "caption"):
                    if raw_mini.get(m_opt):
                        mini_out[m_opt] = raw_mini[m_opt]
                ch_obj["miniDiagram"] = mini_out

            # Compile protocol rows (stripping blueprint-only anchorToken) + voice-snapped beatTimesSec
            row_anchors: list[str] = []
            if isinstance(ch.get("protocolItems"), list):
                clean_rows: list[dict[str, Any]] = []
                for r_item in ch["protocolItems"]:
                    r_clean: dict[str, Any] = {
                        "text": r_item["text"],
                        "verdict": r_item["verdict"],
                    }
                    if r_item.get("detail"):
                        r_clean["detail"] = r_item["detail"]
                    if r_item.get("tag"):
                        r_clean["tag"] = r_item["tag"]
                    row_anchors.append(str(r_item.get("anchorToken") or ""))
                    clean_rows.append(r_clean)
                ch_obj["protocolItems"] = clean_rows

            raw_beat_anchors = list(ch.get("beatAnchors") or [])
            if not raw_beat_anchors and any(a.strip() for a in row_anchors):
                raw_beat_anchors = row_anchors

            default_ratios_by_kind: dict[str, list[float]] = {
                "swiss-diagram": [0.03, 0.25, 0.53, 0.75],
                "protocol-plate": [0.05, 0.34, 0.64],
                "closing-folio": [0.02, 0.31, 0.57],
            }
            if raw_beat_anchors or ch["kind"] in default_ratios_by_kind:
                ratios = default_ratios_by_kind.get(
                    ch["kind"],
                    [round((i + 1) / (len(raw_beat_anchors) + 1), 3) for i in range(len(raw_beat_anchors))],
                )
                target_len = max(len(ratios), len(raw_beat_anchors))
                beat_times: list[float] = []
                for b_idx in range(target_len):
                    r_val = (
                        ratios[b_idx]
                        if b_idx < len(ratios)
                        else min(0.9, 0.1 + (b_idx / max(1, target_len)) * 0.78)
                    )
                    nom_b = s_sec + span_sec * r_val
                    anc_tok = raw_beat_anchors[b_idx] if b_idx < len(raw_beat_anchors) else ""
                    prev_b = beat_times[-1] + 0.45 if beat_times else s_sec + 0.12
                    snapped_b = snap_anchor_token_in_window(
                        anc_tok, words, s_sec, e_sec, nom_b, prev_b
                    )
                    beat_times.append(snapped_b)
                ch_obj["beatTimesSec"] = beat_times

            chapters_out.append(ch_obj)

        sub_beat_timestamps = build_24_subbeat_timestamps(windows, words, total_dur)

        # Emit 12 progressive sub-beat QA checkpoints (3 sub-beats per chapter: early, mid-build, climax)
        qa_checkpoints: list[dict[str, Any]] = []
        for ch in chapters_out:
            cs = float(ch["startSec"])
            ce = float(ch["endSec"])
            cspan = max(1.2, ce - cs)
            sub_points = [
                ("b1", round(cs + max(0.35, cspan * 0.15), 2), "Entry"),
                ("b2", round(cs + cspan * 0.50, 2), "Mid"),
                ("b3", round(max(cs + 0.7, ce - max(0.45, cspan * 0.14)), 2), "Climax"),
            ]
            for suffix, at_s, phase in sub_points:
                qa_checkpoints.append(
                    {
                        "id": f"{reel['code'].lower()}-{ch['id']}-{suffix}",
                        "atSecond": at_s,
                        "label": f"Ch {ch['chapterNumber']} {phase} ({ch['surface']})",
                    }
                )

        scenes = [
            {
                "id": f"{reel['code'].lower()}-signature",
                "type": "signature-hybrid-reel",
                "durationInSeconds": total_dur,
                "reelCode": reel["code"],
                "totalChaptersLabel": f"/ {len(chapters_out):02d}",
                "qaCheckpoints": qa_checkpoints[:24],
                "subBeatTimestampsSec": sub_beat_timestamps,
                "chapters": chapters_out,
                "wordPhrases": word_phrases,
                "foley": {"enabled": True, "foleyDb": -19},
            }
        ]

        cover_src = reel.get("signatureCover") or {}
        first_ch = chapters_out[0]
        cover_plate = (
            resolve_plate_media_path(cover_src["archivePlate"], catalog_index)
            if cover_src.get("archivePlate")
            else (first_ch.get("plate") or (resolved_plates[0] if resolved_plates else ""))
        )
        if cover_plate:
            cover_props: dict[str, Any] = {
                "reelCode": reel["code"],
                "seriesLabel": cover_src.get("seriesLabel") or "/ 2026",
                "surface": cover_src.get("surface") or "dark",
                "runningHead": cover_src.get("runningHead") or first_ch["runningHead"],
                "headline": cover_src.get("headline") or first_ch["headline"],
                "plate": cover_plate,
                "objectPosition": cover_src.get("objectPosition")
                or first_ch.get("objectPosition")
                or "center 58%",
            }
            for opt in (
                "eyebrow",
                "highlightText",
                "monocleStrip",
                "panYOffset",
                "upperMeltStopPct",
                "lowerSolidStopPct",
                "lowerFadeStopPct",
                "warmDuskGlow",
                "authorityLine",
                "handleOrUrl",
                "phoneOrSecondary",
            ):
                val = cover_src.get(opt) if cover_src.get(opt) is not None else first_ch.get(opt)
                if val is not None:
                    cover_props[opt] = val
            compiled_cover = {
                "component": "built-in:signature-cover",
                "label": f"[{reel['code']}] 9:16 Editorial Cover",
                "props": cover_props,
            }
    else:
        raw_scenes = reel.get("scenes") or []
        if raw_scenes:
            total_w = sum(float(sc.get("weight") or 1.0) for sc in raw_scenes)
            allocated = 0.0
            for idx, sc in enumerate(raw_scenes):
                if idx == len(raw_scenes) - 1:
                    dur = round(max(1.5, total_dur - allocated), 2)
                else:
                    dur = round(
                        max(1.5, (float(sc.get("weight") or 1.0) / total_w) * total_dur),
                        2,
                    )
                    allocated += dur

                plate_media = (
                    resolve_plate_media_path(sc["archivePlate"], catalog_index)
                    if sc.get("archivePlate")
                    else resolved_plates[idx % len(resolved_plates)]
                )
                stype = sc["type"]
                if stype == "hook-kinetic":
                    s_obj: dict[str, Any] = {
                        "id": sc["id"],
                        "type": "hook-kinetic",
                        "durationInSeconds": dur,
                        "headline": sc["headline"],
                    }
                    for opt in ("eyebrow", "highlightText", "subheadline", "accentTag"):
                        if sc.get(opt):
                            s_obj[opt] = sc[opt]
                    scenes.append(s_obj)
                elif stype == "checklist-verdict":
                    s_obj = {
                        "id": sc["id"],
                        "type": "checklist-verdict",
                        "durationInSeconds": dur,
                        "headline": sc["headline"],
                        "items": sc.get("checklistItems")
                        or [
                            {
                                "text": sc.get("subheadline") or sc["headline"],
                                "verdict": "check",
                            },
                            {"text": f"{brand}.com", "verdict": "check"},
                        ],
                    }
                    for opt in ("eyebrow", "verdictSummary"):
                        if sc.get(opt):
                            s_obj[opt] = sc[opt]
                    scenes.append(s_obj)
                elif stype == "cta-lockup":
                    s_obj = {
                        "id": sc["id"],
                        "type": "cta-lockup",
                        "durationInSeconds": dur,
                        "headline": sc["headline"],
                        "handleOrUrl": sc.get("handleOrUrl") or f"{brand}.com",
                    }
                    for opt in ("eyebrow", "subheadline", "phoneOrSecondary", "note"):
                        if sc.get(opt):
                            s_obj[opt] = sc[opt]
                    scenes.append(s_obj)
                else:
                    s_obj = {
                        "id": sc["id"],
                        "type": "broll-editorial",
                        "durationInSeconds": dur,
                        "headline": sc["headline"],
                        "media": plate_media,
                    }
                    if sc.get("kicker") or sc.get("eyebrow"):
                        s_obj["kicker"] = sc.get("kicker") or sc.get("eyebrow")
                    if sc.get("caption") or sc.get("subheadline"):
                        s_obj["caption"] = sc.get("caption") or sc.get("subheadline")
                    if sc.get("creditOrLocation"):
                        s_obj["creditOrLocation"] = sc["creditOrLocation"]
                    scenes.append(s_obj)
        else:
            per_scene = round(max(1.5, total_dur / max(1, len(resolved_plates))), 2)
            for idx, media_path in enumerate(resolved_plates):
                scenes.append(
                    {
                        "id": f"{reel['code'].lower()}-scene-{idx + 1}",
                        "type": "broll-editorial",
                        "durationInSeconds": per_scene,
                        "media": media_path,
                        "headline": reel["title"] if idx == 0 else f"{reel['code']} • {brand}",
                    }
                )

    aligned_captions = align_caption_cues_to_words(
        reel.get("captions") or [],
        words,
        duration_sec,
    )
    audio_cfg: dict[str, Any] = {"voiceover": {"src": f"audio/{audio_filename}"}}
    if is_signature_hybrid:
        # executive_ambient_bgm.wav peak is -3.0 dBFS; -3.0 + (-19.0) = -22.0 dBFS exact ambient bed
        audio_cfg["bgm"] = {
            "src": "sfx/executive_ambient_bgm.wav",
            "baseVolume": 1.0,
            "duckingDb": -19.0,
            "fadeInSec": 0.6,
            "fadeOutSec": 1.0,
        }

    motion_order: dict[str, Any] = {
        "orderId": reel["id"],
        "mode": "single-reel",
        "brand": brand,
        "locale": locale,
        "deliveryMonth": queue["month"],
        "batchCode": reel["code"],
        "topicSlug": sanitize_slug(reel["slug"], 12),
        "fps": 60,  # Sacred 1080x1920 @ 60fps lock
        "width": 1080,
        "height": 1920,
        "themeVariant": reel.get("themeVariant") or "dark",
        "theme": reel.get("theme") or "dark",
        "title": reel["title"],
        "caption": reel["socialCaption"],
        "platforms": reel.get("platforms") or ["instagram", "tiktok", "facebook", "linkedin"],
        "audio": audio_cfg,
        "captions": aligned_captions,
        "scenes": scenes,
    }
    if compiled_cover is not None:
        motion_order["cover"] = compiled_cover
    if division:
        motion_order["division"] = division
    if reel.get("suggestedSlot"):
        motion_order["suggestedSlot"] = reel["suggestedSlot"]
    return motion_order


def expand_queue_document(raw_doc: dict[str, Any]) -> list[dict[str, Any]]:
    if isinstance(raw_doc.get("queues"), list):
        expanded = []
        for entry in raw_doc["queues"]:
            merged = copy.deepcopy(entry)
            merged.setdefault("schemaVersion", raw_doc.get("schemaVersion") or "4.0")
            merged.setdefault("date", raw_doc.get("date"))
            if raw_doc.get("month") and not merged.get("month"):
                merged["month"] = raw_doc["month"]
            expanded.append(merged)
        return expanded
    return [raw_doc]


def process_single_reel(
    queue: dict[str, Any],
    reel: dict[str, Any],
    batch_id: str,
    out_order_path: pathlib.Path,
    out_audio_dir: pathlib.Path,
    needs_review_dir: pathlib.Path | None,
    transcriber_mode: str = "faster-whisper",
    whisper_model_size: str = "small",
    pre_supplied_wav: pathlib.Path | None = None,
) -> int:
    brand = queue["brand"]
    rcode = reel["code"]
    rslug = reel["slug"]
    division = reel.get("division") or queue.get("division") or ""
    div_prefix = get_division_prefix(brand, division)
    base_stem = f"{rcode}_{div_prefix}_{rslug}" if div_prefix else f"{rcode}_{rslug}"
    final_wav_name = f"{base_stem}.wav"
    final_wav_path = out_audio_dir / final_wav_name
    catalog_index = load_media_catalog_index(brand)

    model_name = assert_allowed_tts_model(reel.get("ttsModel") or DEFAULT_TTS_MODEL)
    voice_name = str(reel.get("voice") or DEFAULT_VOICE_NAME).strip() or DEFAULT_VOICE_NAME
    min_match_score = float(reel.get("minMatchScore") or DEFAULT_MIN_MATCH_SCORE)
    retry_slots = list(reel.get("temperatures") or DEFAULT_TEMPERATURES)[:3]
    required_tokens = list(reel.get("requiredQaTokens") or [])

    if pre_supplied_wav is not None and pre_supplied_wav.exists():
        with tempfile.TemporaryDirectory() as pre_tmp:
            stage_wav = pathlib.Path(pre_tmp) / f"{base_stem}_stage.wav"
            trim_leading_trailing_wav(pre_supplied_wav, stage_wav)
            words: list[dict[str, Any]] = []
            degasped = 0
            if transcriber_mode != "none":
                transcriber = ArabicTranscriber(
                    mode=transcriber_mode,
                    whisper_model_size=whisper_model_size,
                )
                aligned = transcriber.transcribe(stage_wav, align_words=True)
                words = aligned["words"]
                degasped = suppress_interword_breath_gasps(stage_wav, words)
            trimmed_dur = normalize_voiceover_lufs(stage_wav, final_wav_path, target_lufs=-14.0)
        motion_order = compile_motion_order_from_reel(
            queue=queue,
            reel=reel,
            audio_filename=final_wav_name,
            duration_sec=trimmed_dur,
            words=words,
            catalog_index=catalog_index,
        )
        out_order_path.parent.mkdir(parents=True, exist_ok=True)
        out_order_path.write_text(
            json.dumps(motion_order, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(
            f"[tts-align] reel={rcode} source=pre-supplied dur={trimmed_dur}s words={len(words)} "
            f"degasped={degasped} fps=60 status=OK",
            flush=True,
        )
        return 0

    api_key, key_source = resolve_brand_gemini_api_key(brand)
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    genai_client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(api_version="v1beta"),
    )
    transcriber = ArabicTranscriber(
        mode=transcriber_mode,
        whisper_model_size=whisper_model_size,
        genai_client=genai_client,
        types_mod=types,
    )

    with tempfile.TemporaryDirectory() as tmpd:
        work_dir = pathlib.Path(tmpd)
        attempts: list[dict[str, Any]] = []
        best: dict[str, Any] | None = None

        for idx, temp_slot in enumerate(retry_slots, start=1):
            take_wav = work_dir / f"{base_stem}_try{idx}.wav"
            dur_sec = synthesize_puck_wav(
                genai_client=genai_client,
                types_mod=types,
                api_error_cls=genai_errors.APIError,
                script_ar=reel["script"],
                style_prompt_en=reel["ttsStylePrompt"],
                out_wav=take_wav,
                model_name=model_name,
                voice_name=voice_name,
            )
            tx = transcriber.transcribe(take_wav, align_words=False)
            qa = score_arabic_pronunciation(reel["script"], tx["transcript"], required_tokens)
            passed = (qa["matchScore"] >= min_match_score) and (qa["missingTokenCount"] == 0)

            rec = {
                "attempt": idx,
                "temperatureSlot": temp_slot,
                "model": model_name,
                "voice": voice_name,
                "keySource": key_source,
                "durationSec": dur_sec,
                "passed": passed,
                "wavPath": str(take_wav),
                **qa,
            }
            attempts.append(rec)
            print(
                f"[tts-align] reel={rcode} attempt={idx}/{len(retry_slots)} model={model_name} "
                f"key={key_source} score={qa['matchScore']:.3f} missing={qa['missingTokenCount']} "
                f"status={'PASS' if passed else 'RETRY'}",
                flush=True,
            )

            if best is None or (-rec["missingTokenCount"], rec["matchScore"]) > (
                -best["missingTokenCount"],
                best["matchScore"],
            ):
                best = rec

            if passed:
                break

        assert best is not None
        if not best["passed"]:
            if needs_review_dir is not None:
                needs_review_dir.mkdir(parents=True, exist_ok=True)
                shutil.copy2(best["wavPath"], needs_review_dir / f"{base_stem}_best_failed.wav")
                qa_report = {
                    "batchId": batch_id,
                    "reelCode": rcode,
                    "status": "needs_review",
                    "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    "attempts": [
                        {k: v for k, v in a.items() if k != "wavPath"} for a in attempts
                    ],
                }
                (needs_review_dir / f"{base_stem}.qa-report.json").write_text(
                    json.dumps(qa_report, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )
                (needs_review_dir / f"{base_stem}.reel-spec.json").write_text(
                    json.dumps(reel, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )
            print(
                f"[tts-align] reel={rcode} status=ISOLATED_NEEDS_REVIEW best_score={best['matchScore']:.3f} "
                f"missing={best['missingTokenCount']}",
                flush=True,
            )
            return EXIT_NEEDS_REVIEW

        stage_wav = work_dir / f"{base_stem}_trimmed_stage.wav"
        trim_leading_trailing_wav(pathlib.Path(best["wavPath"]), stage_wav)
        tx_final = transcriber.transcribe(stage_wav, align_words=True)
        degasped_gaps = suppress_interword_breath_gasps(stage_wav, tx_final["words"])
        trimmed_dur = normalize_voiceover_lufs(stage_wav, final_wav_path, target_lufs=-14.0)

        motion_order = compile_motion_order_from_reel(
            queue=queue,
            reel=reel,
            audio_filename=final_wav_name,
            duration_sec=trimmed_dur,
            words=tx_final["words"],
            catalog_index=catalog_index,
        )
        out_order_path.parent.mkdir(parents=True, exist_ok=True)
        out_order_path.write_text(
            json.dumps(motion_order, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        alignment_path = out_order_path.with_suffix(".alignment.json")
        alignment_path.write_text(
            json.dumps(
                {
                    "reelCode": rcode,
                    "audioFile": final_wav_name,
                    "trimmedDurationSec": trimmed_dur,
                    "model": model_name,
                    "matchScore": best["matchScore"],
                    "wordsAligned": len(tx_final["words"]),
                    "degaspedGaps": degasped_gaps,
                    "words": tx_final["words"],
                },
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        print(
            f"[tts-align] reel={rcode} status=OK model={model_name} score={best['matchScore']:.4f} "
            f"dur={trimmed_dur}s words={len(tx_final['words'])} degasped={degasped_gaps} fps=60",
            flush=True,
        )
        return 0


def run_self_test() -> int:
    # Verify per-brand key routing, banned model hard rejection, Arabic QA scoring, and 60fps compilation
    key, src = resolve_brand_gemini_api_key(
        "acme-brand",
        {"GEMINI_API_KEY_ACME_BRAND": "k_brand", "GEMINI_API_KEY": "k_fallback"},
    )
    assert key == "k_brand" and src == "brand"

    key2, src2 = resolve_brand_gemini_api_key("other", {"GEMINI_API_KEY": "k_fallback"})
    assert key2 == "k_fallback" and src2 == "fallback"

    banned_caught = False
    try:
        assert_allowed_tts_model("gemini-2.5-flash-preview-tts")
    except ValueError:
        banned_caught = True
    assert banned_caught, "Banned 2.5 preview TTS model was not rejected"

    assert assert_allowed_tts_model("") == "gemini-3.8-flash-lite-tts"
    assert assert_allowed_tts_model("gemini-3.8-flash-tts") == "gemini-3.8-flash-tts"

    qa = score_arabic_pronunciation(
        "يعتمد نِظام الإنتاج المرئي على دقة ستين إطاراً في الثانية.",
        "يعتمد نظام الانتاج المرئي على دقه ستين اطارا في الثانيه",
        ["الإنتاج", "ستين", "الثانية"],
    )
    assert qa["matchScore"] >= 0.95 and qa["missingTokenCount"] == 0

    qa_digits = score_arabic_pronunciation(
        "تزيد المدة ستين يوماً ونجدد المستند في الموعد.",
        "تزيد المده 60 يوما ويجدد المستند في الموعد",
        ["ستين", "نجدد", "المستند"],
    )
    assert qa_digits["missingTokenCount"] == 0

    example_path = REPO_ROOT / "templates" / "daily-queue.example.json"
    doc = json.loads(example_path.read_text(encoding="utf-8"))
    q0 = expand_queue_document(doc)[0]
    r0 = q0["motionReels"][0]
    cat = load_media_catalog_index(q0["brand"])
    fake_words = [
        {"word": "يعتمد", "start": 0.1, "end": 0.5},
        {"word": "نظام", "start": 0.52, "end": 0.9},
        {"word": "الإنتاج", "start": 0.95, "end": 1.4},
        {"word": "ستين", "start": 4.0, "end": 4.5},
        {"word": "مشهد", "start": 8.2, "end": 8.8},
    ]
    compiled = compile_motion_order_from_reel(q0, r0, "R01_motion-arch.wav", 9.2, fake_words, cat)
    assert compiled["fps"] == 60 and compiled["width"] == 1080 and compiled["height"] == 1920

    # Verify 4-6 word phrase chunking + Signature Hybrid stage compilation
    sig_reel = copy.deepcopy(r0)
    sig_reel["signatureChapters"] = [
        {
            "id": "ch-01",
            "chapterNumber": "01",
            "surface": "dark",
            "kind": "hook-plate",
            "runningHead": "ملف الحوكمة",
            "headline": "متى يصبح التبليغ نافذاً؟",
            "archivePlate": sig_reel["visualPlates"][0],
        },
        {
            "id": "ch-02",
            "chapterNumber": "02",
            "surface": "paper",
            "kind": "swiss-diagram",
            "runningHead": "العداد القانوني",
            "headline": "مهلة خمسة أيام",
            "diagram": {
                "kind": "statutory-countdown",
                "totalDays": 5,
                "terminalTag": "تبليغ نافذ",
                "sealStatusLabel": "مغلف مغلق",
                "clockActiveLabel": "بدء المهلة",
            },
        },
    ]
    sig_compiled = compile_motion_order_from_reel(
        q0, sig_reel, "R01_sig.wav", 12.0, fake_words, cat
    )
    assert sig_compiled["scenes"][0]["type"] == "signature-hybrid-reel"
    assert sig_compiled["audio"]["bgm"]["duckingDb"] == -19.0
    assert sig_compiled["cover"]["component"] == "built-in:signature-cover"
    assert all(1 <= len(p["words"]) <= 6 for p in sig_compiled["scenes"][0]["wordPhrases"])
    print("[tts-align:self-test] PASS", flush=True)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Zero-Colab Cloud TTS + CPU Word Alignment")
    parser.add_argument("--self-test", action="store_true", help="Run offline unit self-test")
    parser.add_argument("--queue-file", type=str, help="Path to daily-YYYY-MM-DD.json")
    parser.add_argument("--queue-index", type=int, default=0, help="Sub-queue index (default: 0)")
    parser.add_argument("--reel-code", type=str, default="", help="Target reel code (e.g. R01)")
    parser.add_argument(
        "--out-order",
        type=str,
        default="orders/active/motion/order.json",
        help="Output path for compiled single-reel .motion-order.json",
    )
    parser.add_argument(
        "--out-audio-dir",
        type=str,
        default=".cache/media/audio",
        help="Output directory for 24kHz aligned WAV",
    )
    parser.add_argument(
        "--needs-review-dir",
        type=str,
        default="",
        help="Directory to write isolated QA failure artifacts",
    )
    parser.add_argument(
        "--pre-supplied-wav",
        type=str,
        default="",
        help="Optional pre-supplied WAV file (skips TTS synthesis, runs trim + alignment)",
    )
    parser.add_argument(
        "--transcriber",
        type=str,
        default=os.environ.get("STUDIO_TRANSCRIBER", "faster-whisper"),
        choices=["faster-whisper", "gemini-transcribe-1", "none"],
    )
    parser.add_argument(
        "--whisper-model",
        type=str,
        default=os.environ.get("STUDIO_WHISPER_MODEL", "small"),
    )
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    if not args.queue_file:
        raise SystemExit("Provide --queue-file <daily.json> or --self-test")

    q_path = pathlib.Path(args.queue_file).resolve()
    raw_doc = json.loads(q_path.read_text(encoding="utf-8"))
    queues = expand_queue_document(raw_doc)
    if args.queue_index < 0 or args.queue_index >= len(queues):
        raise SystemExit(f"Invalid --queue-index={args.queue_index} (count={len(queues)})")

    queue = queues[args.queue_index]
    batch_id = (
        queue.get("batchId")
        or f"{q_path.stem}-{queue['brand']}"
        + (f"-{queue['division']}" if queue.get("division") else "")
    )
    reels = queue.get("motionReels") or []
    if not reels:
        print("[tts-align] zero reels in selected queue", flush=True)
        return 0

    needs_dir = pathlib.Path(args.needs_review_dir).resolve() if args.needs_review_dir else None
    pre_wav = pathlib.Path(args.pre_supplied_wav).resolve() if args.pre_supplied_wav else None

    if args.reel_code:
        target = next((r for r in reels if r["code"] == args.reel_code), None)
        if target is None:
            raise SystemExit(f"Reel code {args.reel_code} not found in queue")
        return process_single_reel(
            queue=queue,
            reel=target,
            batch_id=batch_id,
            out_order_path=pathlib.Path(args.out_order).resolve(),
            out_audio_dir=pathlib.Path(args.out_audio_dir).resolve(),
            needs_review_dir=needs_dir,
            transcriber_mode=args.transcriber,
            whisper_model_size=args.whisper_model,
            pre_supplied_wav=pre_wav,
        )

    # Batch mode: process all reels in the selected queue into out_audio_dir
    out_dir = pathlib.Path(args.out_audio_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    isolated_count = 0
    ok_count = 0
    for reel in reels:
        div_prefix = get_division_prefix(
            queue["brand"], reel.get("division") or queue.get("division") or ""
        )
        stem = (
            f"{reel['code']}_{div_prefix}_{reel['slug']}"
            if div_prefix
            else f"{reel['code']}_{reel['slug']}"
        )
        rc = process_single_reel(
            queue=queue,
            reel=reel,
            batch_id=batch_id,
            out_order_path=out_dir / f"{stem}.motion-order.json",
            out_audio_dir=out_dir,
            needs_review_dir=needs_dir,
            transcriber_mode=args.transcriber,
            whisper_model_size=args.whisper_model,
        )
        if rc == EXIT_NEEDS_REVIEW:
            isolated_count += 1
        elif rc == 0:
            ok_count += 1
    print(f"[tts-align:batch] ok={ok_count} isolated={isolated_count}", flush=True)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"[tts-align] ERROR: {exc}", file=sys.stderr, flush=True)
        sys.exit(1)
