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

CODE_REVISION = "671c62b078acc6477662488d12da8e5814029e45"
MODEL_REVISION = "4d96f8a7c51ae62c70b89ee34b735e521eb074c6"
CODEC_REVISION = "47376ee24834d7a05a48ebabfe3cde29b3c5e214"
ASSET_DIR = "v5-small"
REF_DIR = "refs-v5"
REFERENCE_FILES = ("1.wav", "3.wav", "4.wav")
SOURCE = f"git+https://github.com/Aratako/Irodori-TTS@{CODE_REVISION}"
DACVAE = "dacvae @ git+https://github.com/facebookresearch/dacvae@414c20785fc3a28373073ea8ef7a1316eeeaca6e"
MODEL = "Aratako/Irodori-TTS-v5-Small"
AIVIS_STYLE = 1388823424
AIVIS_MODEL = "f5017410-fbb5-49e1-97cb-e785f42e15f5"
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

    folder = root / REF_DIR / "female"
    folder.mkdir(parents=True, exist_ok=True)
    files = [folder / name for name in REFERENCE_FILES]
    if all(file.is_file() for file in files):
        return
    if AIVIS_MODEL not in json.loads(aivis("/aivm_models")):
        url = f"https://api.aivis-project.com/v1/aivm-models/{AIVIS_MODEL}/download?model_type=AIVMX"
        aivis("/aivm_models/install", data=urlencode({"url": url}).encode(),
              content_type="application/x-www-form-urlencoded")

    for text, file in zip(REFERENCES, files, strict=True):
        if file.is_file():
            continue
        query = {"speaker": AIVIS_STYLE}
        for variant in dict.fromkeys((text, text.replace("次の話題", "つぎの話題"))):
            settings = json.loads(aivis("/audio_query", {**query, "text": variant}, b""))
            mismatches = compare(text, [Word("", engine_reading(settings))])
            if not mismatches:
                break
        if mismatches:
            raise ValueError(f"AivisSpeech reference: {text}: {mismatches}")
        settings.update(prePhonemeLength=0, postPhonemeLength=0, speedScale=1, intonationScale=1, tempoDynamicsScale=1, outputStereo=False, outputSamplingRate=44100)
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
    from huggingface_hub.errors import LocalEntryNotFoundError
    from voice_phonemes import FILES, MODEL as PHONEME_MODEL, REVISION

    refs(root)
    checkpoint = root / ASSET_DIR
    weights = ("model.safetensors", "tokenizer/tokenizer.json", "tokenizer/tokenizer_config.json")
    if not all((checkpoint / name).is_file() for name in weights):
        snapshot_download(MODEL, revision=MODEL_REVISION, allow_patterns=weights, local_dir=checkpoint)
    codec_link = checkpoint / "codec.pth"
    if not codec_link.is_file():
        codec = hf_hub_download("Aratako/Semantic-DACVAE-Japanese-32dim", "weights.pth",
                                revision=CODEC_REVISION)
        codec_link.symlink_to(codec)
    phonemes = root / "phoneme-asr"
    if not all((phonemes / name).is_file() for name in FILES):
        snapshot_download(PHONEME_MODEL, revision=REVISION, allow_patterns=FILES, local_dir=phonemes)
    # SilentCipher's runtime looks up the default revision in the same local cache.
    try:
        snapshot_download("sony/silentcipher", local_files_only=True)
    except LocalEntryNotFoundError:
        snapshot_download("sony/silentcipher")


def voice_home():
    default = Path.home() / ".local/share/whiteboard-explainer/voices"
    root = Path(os.environ.get("WHITEBOARD_VOICE_HOME", default)).expanduser().resolve()
    current = Path.cwd().resolve()
    projects = (path for path in (current, *current.parents)
                if (path / "intake.json").is_file() or (path / "story.json").is_file())
    if (".context" in root.parts or any(root.is_relative_to(project) for project in projects)
            or any(".context" in (root / name).resolve().parts
                   for name in ("inference", ASSET_DIR, "phoneme-asr", "transcription", REF_DIR, "hf"))):
        raise ValueError("Set WHITEBOARD_VOICE_HOME to the shared voice installation outside project scratch space.")
    return root


def main():
    root = voice_home()
    os.umask(0o077)
    if sys.argv[1:] == ["--assets"]:
        assets(root)
        print(f"Voice setup ready in {root}")
        return
    if sys.argv[1:]:
        raise ValueError("Usage: npm run voice:setup")
    if not all((root / REF_DIR / "female" / name).is_file() for name in REFERENCE_FILES):
        try:
            aivis("/version")
        except URLError as error:
            raise ValueError("Start local AivisSpeech on port 10101, then run npm run voice:setup.") from error
    root.mkdir(parents=True, exist_ok=True)
    venv = root / "inference"
    python = venv / "bin/python"
    if not python.is_file():
        subprocess.run(["uv", "venv", "--python", "3.12", str(venv)], check=True)
    packages = [SOURCE, DACVAE, "torch==2.10.0", "torchaudio==2.10.0", "onnxruntime==1.23.2",
                "sudachipy==0.7.0", "sudachidict-core==20261015"]
    stamp = venv / ".whiteboard-packages.json"
    package_list = json.dumps(packages)
    if not stamp.is_file() or stamp.read_text() != package_list:
        subprocess.run(["uv", "pip", "install", "--python", str(python), *packages], check=True)
        stamp.write_text(package_list)
    env = {**os.environ, "HF_HOME": str(root / "hf"), "HF_HUB_CACHE": str(root / "hf/hub"),
           "HF_HUB_DISABLE_IMPLICIT_TOKEN": "1",
           "PYTHONDONTWRITEBYTECODE": "1"}
    subprocess.run([str(python), __file__, "--assets"], env=env, check=True)


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        raise SystemExit(f"AivisSpeech setup failed: HTTP {error.code}") from error
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error)) from error
