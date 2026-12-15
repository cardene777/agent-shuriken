"""Set up local Irodori narration and make voice references with AivisSpeech."""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import ProxyHandler, Request, build_opener

SOURCE = "git+https://github.com/Aratako/Irodori-TTS@382205679ebc32295b7d1bfb329327d04c8f4eed"
MODEL = "Aratako/Irodori-TTS-v4.1-Small"
VOICES = {
    "female": (1388823424, "f5017410-fbb5-49e1-97cb-e785f42e15f5"),
    "male": (5306848, "70a875a9-feae-41e6-a586-8cf9e47c6c0b"),
}
REFERENCES = (
    "今日も聞いてくれてありがとうございます。",
    "もうひとつ、気になる話があります。",
    "それでは、次の話題に移りましょう。",
)
LOOPBACK = build_opener(ProxyHandler({}))
AIVIS = "http://127.0.0.1:10101"


def aivis(route, query=None, data=None, content_type="application/json"):
    suffix = "?" + urlencode(query) if query else ""
    request = Request(AIVIS + route + suffix, data=data, headers={"Content-Type": content_type})
    with LOOPBACK.open(request, timeout=600) as response:
        return response.read()


def refs(root):
    from voice_reading import compare, engine_reading, Word

    for voice, (style, model) in VOICES.items():
        folder = root / "refs" / voice
        folder.mkdir(parents=True, exist_ok=True)
        files = [folder / f"{index}.wav" for index in range(1, len(REFERENCES) + 1)]
        if all(file.is_file() for file in files):
            continue
        if model not in json.loads(aivis("/aivm_models")):
            url = f"https://api.aivis-project.com/v1/aivm-models/{model}/download?model_type=AIVMX"
            aivis("/aivm_models/install", data=urlencode({"url": url}).encode(),
                  content_type="application/x-www-form-urlencoded")

        for text, file in zip(REFERENCES, files):
            query = {"speaker": style}
            for variant in dict.fromkeys((text, text.replace("次の話題", "つぎの話題"))):
                settings = json.loads(aivis("/audio_query", {**query, "text": variant}, b""))
                mismatches = compare(text, [Word("", engine_reading(settings))])
                if not mismatches:
                    break
            if mismatches:
                raise ValueError(f"AivisSpeech reference for {voice}: {text}: {mismatches}")
            settings.update(prePhonemeLength=0, postPhonemeLength=0, outputStereo=False, outputSamplingRate=48000)
            wav = aivis("/synthesis", query, json.dumps(settings).encode())
            with tempfile.NamedTemporaryFile(dir=folder, delete=False) as pending:
                path = Path(pending.name)
                try:
                    pending.write(wav)
                    pending.close()
                    path.replace(file)
                finally:
                    path.unlink(missing_ok=True)


def assets(root):
    from huggingface_hub import hf_hub_download, snapshot_download
    from voice_kana import FILES, MODEL as KANA_MODEL, REVISION

    refs(root)
    snapshot_download(MODEL, revision="2b28324dc263ed5e6638b3cf3dd94c82ead07b4b",
                      allow_patterns=["model.safetensors", "tokenizer/*"], local_dir=root / "checkpoint")
    codec = hf_hub_download("Aratako/Semantic-DACVAE-Japanese-32dim", "weights.pth",
                            revision="47376ee24834d7a05a48ebabfe3cde29b3c5e214")
    codec_link = root / "checkpoint/codec.pth"
    if not codec_link.exists():
        codec_link.symlink_to(codec)
    snapshot_download("kotoba-tech/kotoba-whisper-v2.0", revision="7eb575277d18909a4af8a24e3ae8cce2e99794ae",
                      allow_patterns=["*.json", "merges.txt", "model.safetensors"], local_dir=root / "asr")
    snapshot_download(KANA_MODEL, revision=REVISION, allow_patterns=FILES, local_dir=root / "kana-asr")
    snapshot_download("sony/silentcipher")


def main():
    root = Path(os.environ.get("WHITEBOARD_VOICE_HOME", Path.home() / ".local/share/whiteboard-explainer/voices")).expanduser().resolve()
    os.umask(0o077)
    if sys.argv[1:] == ["--assets"]:
        assets(root)
        print(f"Voice setup ready in {root}")
        return
    if sys.argv[1:]:
        raise ValueError("Usage: npm run voice:setup")
    if not all(len(list((root / "refs" / voice).glob("*.wav"))) >= len(REFERENCES) for voice in VOICES):
        try:
            aivis("/version")
        except URLError as error:
            raise ValueError("Start local AivisSpeech on port 10101, then run npm run voice:setup.") from error
    root.mkdir(parents=True, exist_ok=True)
    venv = root / "inference"
    python = venv / "bin/python"
    if not python.is_file():
        subprocess.run(["uv", "venv", "--python", "3.12", str(venv)], check=True)
    subprocess.run(["uv", "pip", "install", "--python", str(python), SOURCE,
                    "transformers==5.27.1", "sudachipy", "sudachidict-core"], check=True)
    env = {**os.environ, "HF_HOME": str(root / "hf"), "HF_HUB_DISABLE_IMPLICIT_TOKEN": "1",
           "PYTHONDONTWRITEBYTECODE": "1"}
    subprocess.run([str(python), __file__, "--assets"], env=env, check=True)


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        raise SystemExit(f"AivisSpeech setup failed: HTTP {error.code}") from error
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error)) from error
