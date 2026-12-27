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
        exact_or_phon = (
            nt in norm_act
            or bare in norm_act
            or nt in act_words
            or bare in act_words
            or (len(pt) >= 3 and (pt in phon_act or pt in phon_words))
            or (len(pbare) >= 3 and (pbare in phon_act or pbare in phon_words or pbare in phon_roots))
        )
        fuzzy_phon = False
        if not exact_or_phon and len(pbare) >= 4:
            fuzzy_phon = any(
                abs(len(cand) - len(pbare)) <= 2
                and difflib.SequenceMatcher(None, pbare, cand, autojunk=False).ratio() >= 0.80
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


def trim_and_normalize_wav(
    src_wav: pathlib.Path,
    dest_wav: pathlib.Path,
    margin_sec: float = AUTO_EDITOR_MARGIN_SEC,
) -> float:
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

        if trimmed_input == src_wav:
            af_chain = (
                "silenceremove=start_periods=1:start_duration=0.15:start_threshold=-45dB,"
                "loudnorm=I=-16:TP=-1.5:LRA=11"
            )
        else:
            af_chain = "loudnorm=I=-16:TP=-1.5:LRA=11"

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


def align_caption_cues_to_words(
    caption_inputs: list[Any],
    words: list[dict[str, Any]],
    duration_sec: float,
) -> list[dict[str, Any]]:
    total_ms = max(1000, int(round(duration_sec * 1000)))
    cues_raw = [
        {"text": c.strip()}
        if isinstance(c, str)
        else {"text": str(c["text"]).strip(), "highlight": c.get("highlight")}
        for c in (caption_inputs or [])
    ]
    if not cues_raw:
        return []
    if not words:
        step = total_ms // len(cues_raw)
        out = []
        for i, cue in enumerate(cues_raw):
            item: dict[str, Any] = {
                "text": cue["text"],
                "startMs": i * step,
                "endMs": total_ms if i == len(cues_raw) - 1 else (i + 1) * step,
            }
            if cue.get("highlight"):
                item["highlight"] = cue["highlight"]
            out.append(item)
        return out

    cue_word_counts = [max(1, len(normalize_arabic_for_qa(c["text"]).split())) for c in cues_raw]
    total_cue_words = sum(cue_word_counts)
    n_words = len(words)
    aligned_cues: list[dict[str, Any]] = []
    cursor = 0

    for idx, cue in enumerate(cues_raw):
        if idx == len(cues_raw) - 1:
            end_idx = n_words - 1
        else:
            share = max(1, round((cue_word_counts[idx] / total_cue_words) * n_words))
            end_idx = min(n_words - 1, cursor + share - 1)
        start_w = words[min(cursor, n_words - 1)]
        end_w = words[max(min(cursor, n_words - 1), end_idx)]
        start_ms = max(0, int(round(float(start_w["start"]) * 1000)))
        end_ms = min(total_ms, max(start_ms + 400, int(round(float(end_w["end"]) * 1000))))
        entry: dict[str, Any] = {"text": cue["text"], "startMs": start_ms, "endMs": end_ms}
        if cue.get("highlight"):
            entry["highlight"] = cue["highlight"]
        aligned_cues.append(entry)
        cursor = min(n_words - 1, end_idx + 1)

    return aligned_cues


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
    total_dur = round(max(4.0, float(duration_sec) + 0.35), 2)
    resolved_plates = [
        resolve_plate_media_path(p, catalog_index) for p in (reel.get("visualPlates") or [])
    ]

    raw_scenes = reel.get("scenes") or []
    scenes: list[dict[str, Any]] = []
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
        "audio": {"voiceover": {"src": f"audio/{audio_filename}"}},
        "captions": aligned_captions,
        "scenes": scenes,
    }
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
        trimmed_dur = trim_and_normalize_wav(pre_supplied_wav, final_wav_path)
        words: list[dict[str, Any]] = []
        if transcriber_mode != "none":
            transcriber = ArabicTranscriber(
                mode=transcriber_mode,
                whisper_model_size=whisper_model_size,
            )
            aligned = transcriber.transcribe(final_wav_path, align_words=True)
            words = aligned["words"]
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
            f"[tts-align] reel={rcode} source=pre-supplied dur={trimmed_dur}s words={len(words)} fps=60 status=OK",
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

        trimmed_dur = trim_and_normalize_wav(pathlib.Path(best["wavPath"]), final_wav_path)
        tx_final = transcriber.transcribe(final_wav_path, align_words=True)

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
            f"dur={trimmed_dur}s words={len(tx_final['words'])} fps=60",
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
