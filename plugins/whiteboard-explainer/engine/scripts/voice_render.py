"""Build verified Japanese speech and write a manifest for the video timeline."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import wave

from voice_phonemes import FILES, REVISION, PhonemeRecognizer, phones, reading_verdict, word_phones
from voice_reading import KANJI, load_readings, prepare, words
from voice_setup import ASSET_DIR, CODE_REVISION, MODEL_REVISION, REF_DIR, REFERENCE_FILES, voice_home

STYLE = "落ち着いたナレーション。ふつうの速さで、聞き取りやすく、穏やかに読む。"
VOICE = "female"
BASE_SEED = 53
SEED_STEP = 7919
ATTEMPTS = 4
STEPS = 40
CACHE_VERSION = 2


def file_digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


class VoiceRuntime:
    def __init__(self, root, style=STYLE):
        import torch
        from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest, save_wav

        self.request, self.save_wav, self.style = SamplingRequest, save_wav, style
        torch.set_num_threads(4)
        self.runtime = InferenceRuntime.from_key(RuntimeKey(
            checkpoint=str(root / ASSET_DIR / "model.safetensors"),
            model_device="mps" if torch.backends.mps.is_available() else "cpu",
            model_precision="fp32", codec_device="cpu", codec_precision="fp32",
            codec_repo=str(root / ASSET_DIR / "codec.pth"),
        ))
        if not self.runtime.watermarker.ready:
            raise ValueError("SilentCipher is missing. Run npm run voice:setup.")

    def synthesize(self, text, refs, seed, wav):
        # Irodori v5 takes speaker identity from either references or a voice caption.
        result = self.runtime.synthesize(self.request(
            text=text, style_caption=self.style,
            ref_wavs=[str(ref) for ref in refs], seed=seed, num_steps=STEPS,
        ))
        self.save_wav(wav, result.audio.float(), result.sample_rate)


def override_words(text, expected, trials, corrections):
    """Change only an eligible word with the same localized substitution across seeds."""
    evidence = None
    named_mismatches = None
    for trial in trials:
        # Insertions and omissions alone do not establish an alternate word reading.
        substitutions = {(diff["words"][0], tuple(diff["expected"]), tuple(diff["observed"]))
                         for diff in trial["mismatches"]
                         if len(diff["words"]) == 1 and diff["expected"] and diff["observed"]}
        evidence = substitutions if evidence is None else evidence & substitutions
        named = {index for diff in trial["mismatches"] for index in diff["words"]
                 if expected[index].surface in corrections}
        named_mismatches = named if named_mismatches is None else named_mismatches & named

    changes = []
    for index in sorted({index for index, _, _ in evidence or []} | (named_mismatches or set())):
        word = expected[index]
        if word.surface not in corrections and not KANJI.search(word.surface) and not re.search(r"[0-9０-９ァ-ヺ]", word.surface):
            continue
        kana = corrections.get(word.surface, word.reading.translate(
            {code: code - 96 for code in range(ord("ァ"), ord("ヶ") + 1)}
        ))
        if phones("".join(item.reading for item in words(kana))) != phones(word.reading):
            raise ValueError(f"Override for {word.surface!r} changes the expected reading")
        if kana != word.surface:
            changes.append((word, kana))

    for word, kana in reversed(changes):
        text = text[:word.start] + kana + text[word.end:]
    return text, [{"word": word.surface, "kana": kana} for word, kana in changes]


def verify_line(runtime, recognizer, refs, voice, line, text, expected, corrections, wav, trials, closest=None):
    groups = [word_phones(word) for word in expected]

    def attempt(spelling, seed, overrides, parts=()):
        if closest and shutil.disk_usage(closest.parent).free < 10_000_000_000:
            raise OSError("Less than 10 GB of disk space remains")
        if parts:
            chunk = wav.with_name("phrase.wav")
            format = None
            with wave.open(str(wav), "wb") as combined:
                for i, part in enumerate(parts):
                    runtime.synthesize(part, refs, seed, chunk)
                    with wave.open(str(chunk)) as source:
                        params = source.getparams()[:3]
                        if format is None:
                            format = params
                            combined.setnchannels(params[0])
                            combined.setsampwidth(params[1])
                            combined.setframerate(params[2])
                        if params != format:
                            raise ValueError("Phrase synthesis changed the WAV format")
                        if i:
                            combined.writeframes(b"\0" * (params[0] * params[1] * round(params[2] * .04)))
                        combined.writeframes(source.readframes(source.getnframes()))
            chunk.unlink()
        else:
            runtime.synthesize(spelling, refs, seed, wav)
        verdict = {"seed": seed, "voiceInput": spelling, "overrides": overrides,
                   **({"phraseInputs": parts} if parts else {}),
                   **reading_verdict(recognizer, wav, groups)}
        trials.append(verdict)
        print(json.dumps({"voice": voice, "id": line["id"], **verdict}, ensure_ascii=False), flush=True)
        if closest and verdict["status"] != "match" and (
                len(trials) == 1 or distance(verdict) < min(map(distance, trials[:-1]))):
            shutil.copyfile(wav, closest)
        return verdict["status"] == "match"

    def distance(trial):
        return sum(max(len(diff["expected"]), len(diff["observed"])) for diff in trial["mismatches"])

    if closest:
        spelling, overrides = text, []
        for index, seed in enumerate([BASE_SEED, 3525, BASE_SEED + SEED_STEP, 3525 + SEED_STEP, BASE_SEED + 2 * SEED_STEP]):
            if index == 2 and not line.get("speechInput"):
                spelling, overrides = override_words(text, expected, trials, corrections)
            parts = ()
            if index == 4 and re.search(r"\d+\.\d+|\d+(?:[%％]|点|ポイント)", line["text"]) and "、" in spelling:
                midpoint = min((i + 1 for i, char in enumerate(spelling) if char == "、"),
                               key=lambda i: abs(i - len(spelling) / 2))
                if min(midpoint, len(spelling) - midpoint) >= 8:
                    parts = (spelling[:midpoint], spelling[midpoint:])
            if attempt(spelling, seed, overrides, parts):
                closest.unlink(missing_ok=True)
                return True
        return False

    for trial in range(ATTEMPTS):
        if attempt(text, BASE_SEED + trial * SEED_STEP, []):
            return

    if line.get("speechInput"):
        # A validated phonetic spelling can still be unstable across takes.
        for trial in range(6):
            if attempt(text, 3525 + trial * SEED_STEP, []):
                return

    spelling, overrides = override_words(text, expected, trials, corrections) if not line.get("speechInput") else (text, [])
    if overrides and attempt(spelling, min(trials, key=distance)["seed"], overrides):
        return
    best = min(trials, key=distance)
    seed_count = ATTEMPTS + 6 if line.get("speechInput") else ATTEMPTS
    raise ValueError(f'{line["id"]} ({line["text"]}): phonemes differ after {seed_count} seeds'
                     + (" and a kana retry" if overrides else "") + ": "
                     + json.dumps(best["mismatches"], ensure_ascii=False))


def local_voice_name(name):
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,63}", name):
        raise ValueError("Invalid local voice name")
    return name


def voice_profile(root, name):
    local_voice_name(name)
    if name == VOICE:
        return STYLE, [root / REF_DIR / VOICE / clip for clip in REFERENCE_FILES]
    folder = root / name
    settings = folder / "voice.json"
    if not settings.is_file():
        raise ValueError(f"Missing settings for local voice {name}: {settings}")
    profile = json.loads(settings.read_text(encoding="utf-8"))
    if not isinstance(profile, dict):
        raise ValueError(f"Invalid settings for local voice {name}")
    style = profile.get("styleCaption")
    filenames = profile.get("referenceClips", list(REFERENCE_FILES))
    if (not isinstance(style, str) or not style.strip() or not isinstance(filenames, list)
            or len(filenames) != 3 or any(not isinstance(clip, str)
            or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*\.wav", clip) for clip in filenames)
            or len(set(filenames)) != 3):
        raise ValueError(f"Local voice {name} needs styleCaption and three distinct WAV filenames")
    refs = [folder / clip for clip in filenames]
    if not all(ref.is_file() for ref in refs):
        raise ValueError(f"Missing three WAV references for local voice {name}: {folder}")
    return style, refs


def build(root, voice, lines, output, retain_closest=False):
    table = load_readings()
    style, refs = voice_profile(root, voice)
    assets = root / ASSET_DIR
    acoustic = root / "phoneme-asr"
    if not all(path.is_file() for path in [
        *refs, assets / "model.safetensors", assets / "codec.pth",
        *(acoustic / name for name in FILES),
    ]):
        raise ValueError("Voice assets are missing. Run npm run voice:setup.")
    fingerprint = [
        CACHE_VERSION, CODE_REVISION, MODEL_REVISION, REVISION,
        voice, (None, BASE_SEED), style, SEED_STEP, ATTEMPTS, STEPS, *map(file_digest, refs),
    ]
    cache = root / "clips"
    cache.mkdir(mode=0o700, parents=True, exist_ok=True)
    results, failures = {}, []
    runtime = recognizer = None

    with tempfile.TemporaryDirectory(dir=os.environ.get("WHITEBOARD_SCRATCH", cache)) as scratch:
        for line in lines:
            try:
                speech, expected = prepare(line["text"], table)
                if line.get("speechInput"):
                    speech, input_words = prepare(line["speechInput"], table)
                    if [token for word in input_words for token in word_phones(word)] != [
                            token for word in expected for token in word_phones(word)]:
                        raise ValueError("Speech spelling changes the approved reading")
                named_readings = {word.surface: table["expected"][word.surface] for word in expected
                                  if re.fullmatch(r"[A-Za-z]+(?:\.[A-Za-z]+)*", word.surface)
                                  and word.surface in table["expected"]}
                corrections = {**named_readings, **table["overrides"].get(line["text"], {})}
                expected_phones = " ".join(token for word in expected for token in word_phones(word))
                key = hashlib.sha256(json.dumps([
                    fingerprint, speech, expected, corrections,
                ], default=vars, sort_keys=True).encode()).hexdigest()
                clip, metadata = cache / f"{key}.wav", cache / f"{key}.json"
                record = json.loads(metadata.read_text()) if metadata.is_file() else None
                if (not record or not clip.is_file() or record["sha256"] != file_digest(clip)
                        or record["trials"][-1]["status"] != "match"
                        or record["trials"][-1]["expected"] != expected_phones):
                    if runtime is None:
                        runtime, recognizer = VoiceRuntime(root, style), PhonemeRecognizer(acoustic)
                    wav = Path(scratch) / "line.wav"
                    trials = []
                    closest = wav.with_name("closest.wav") if retain_closest else None
                    verified = verify_line(runtime, recognizer, refs, voice, line, speech, expected,
                                           corrections, wav, trials, closest)
                    if verified is False:
                        saved = cache / f"{key}.unverified.wav"
                        shutil.copyfile(closest, saved)
                        failures.append(f'{line["id"]}: phonemes differ after four retries')
                        results[line["id"]] = {"text": line["text"], "file": str(saved),
                                               "trials": trials, "acoustic": {"status": "mismatch"}}
                        continue
                    with wave.open(str(wav)) as stream:
                        seconds = stream.getnframes() / stream.getframerate()
                    record = {"seconds": seconds, "sha256": file_digest(wav), "trials": trials}
                    with tempfile.TemporaryDirectory(dir=cache) as commit_folder:
                        staged = Path(commit_folder) / "clip"
                        shutil.copyfile(wav, staged)
                        staged.replace(clip)
                        staged.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
                        staged.replace(metadata)
                verdict = record["trials"][-1]
                results[line["id"]] = {**record, "text": line["text"], "file": str(clip),
                                       "speechInput": line.get("speechInput"),
                                       "voiceInput": verdict["voiceInput"],
                                       "acoustic": {"status": verdict["status"], "method": verdict["method"]}}
            except ValueError as error:
                failures.append(f'{line["id"]}: {error}')
    if failures and not retain_closest:
        raise ValueError("\n".join(failures))
    output.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def time_pointing(root, lines, clips):
    table = load_readings()
    recognizer = None
    for line in lines:
        pointers = [item["phrase"] for item in line.get("pointsTo") or [] if not item.get("draws")]
        pointers = set(pointers + line.get("drawingPhrases", []))
        parts = line.get("captionParts", [])
        offsets = {phrase: line["text"].index(phrase) for phrase in pointers}
        start = 0
        for index, part in enumerate(parts):
            if index:
                offsets[f"caption:{index}"] = start
            start += len(part)
        if not offsets:
            continue
        clip = clips[line["id"]]
        _, expected = prepare(line["text"], table)
        groups = [word_phones(word) for word in expected]
        phones = [phone for group in groups for phone in group]
        if " ".join(phones) != clip["trials"][-1]["expected"]:
            raise ValueError(f'{line["id"]}: approved phonemes differ from the reading table')
        if recognizer is None:
            recognizer = PhonemeRecognizer(root / "phoneme-asr")
        starts = recognizer.align(clip["file"], phones)
        clip["pointing"] = {
            key: starts[sum(len(group) for word, group in zip(expected, groups) if word.end <= offset)]
            for key, offset in offsets.items()
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice", type=local_voice_name, default=VOICE)
    parser.add_argument("--reuse-report", type=Path)
    parser.add_argument("--retain-closest", action="store_true")
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    root = voice_home()
    os.umask(0o077)
    os.environ["HF_HOME"] = str(root / "hf")
    os.environ["HF_HUB_CACHE"] = str(root / "hf/hub")
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"
    lines = json.loads(args.input.read_text())
    if args.reuse_report:
        report = json.loads(args.reuse_report.read_text())
        if report["voice"] != args.voice:
            raise ValueError("Approved report belongs to another voice")
        clips = {line["id"]: report["clips"][line["id"]] for line in lines}
        for line in lines:
            clip = clips[line["id"]]
            if (clip["text"] != line["text"] or file_digest(Path(clip["file"])) != clip["sha256"]
                    or clip["trials"][-1]["status"] != "match"):
                raise ValueError(f'{line["id"]}: approved clip did not pass verification')
    else:
        build(root, args.voice, lines, args.output, args.retain_closest)
        clips = json.loads(args.output.read_text())
        if args.retain_closest and any(
                clips.get(line["id"], {}).get("acoustic", {}).get("status") != "match" for line in lines):
            raise ValueError("One or more lines failed the phoneme check. See " + str(args.output))
    time_pointing(root, lines, clips)
    args.output.write_text(json.dumps(clips, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
