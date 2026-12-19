# Third-party notices

## Illustration assets

| Vendored stroke data | Source | License and attribution |
| --- | --- | --- |
| `peep-16.json` | [Open Peeps 16](https://cdn.prod.website-files.com/5e51c674258ffe10d286d30a/5e535216550b76cb4af21e3d_peep-16.svg) | CC0 1.0. Pablo Stanley. Attribution voluntary. |
| `peep-23.json` | [Open Peeps 23](https://cdn.prod.website-files.com/5e51c674258ffe10d286d30a/5e535367f5fa1a2eedf59e1d_peep-23.svg) | CC0 1.0. Pablo Stanley. Attribution voluntary. |
| `flask.json` | [Tabler Icons 3.46.0, flask](https://github.com/tabler/tabler-icons/blob/v3.46.0/icons/outline/flask.svg) | MIT. Copyright (c) 2020-2026 Paweł Kuna. |
| `medal.json` | [Tabler Icons 3.46.0, medal](https://github.com/tabler/tabler-icons/blob/v3.46.0/icons/outline/medal-2.svg) | MIT. Copyright (c) 2020-2026 Paweł Kuna. |
| `building-community.json` | [Tabler Icons, building community](https://tabler.io/icons/icon/building-community) | MIT. Copyright (c) 2020-2026 Paweł Kuna. |

The Open Peeps artwork is by [Pablo Stanley](https://www.openpeeps.com/) and is dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The vendored versions trace selected contours as open or closed paths and omit the filled regions and shirt lettering. The Tabler files preserve the upstream SVG path data.

The stroke data and [Tabler MIT license](engine/src/videos/whiteboard/board/reference-assets/LICENSE-tabler.txt) ship together.

## Rendering and narration dependencies

- The renderer installs Remotion 4.0.503 locally. Its [Remotion License](https://github.com/remotion-dev/remotion/blob/v4.0.503/LICENSE.md) governs that dependency separately from this plugin's MIT license.
- The Japanese voice setup installs [Irodori-TTS](https://github.com/Aratako/Irodori-TTS) and downloads the [v5 Small weights](https://huggingface.co/Aratako/Irodori-TTS-v5-Small) and [Japanese DACVAE weights](https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim), published under MIT. It generates local references with AivisSpeech using [Rinne Eru (Normal)](https://hub.aivis-project.com/aivm-models/f5017410-fbb5-49e1-97cb-e785f42e15f5) under ACML 1.0.
- Pronunciation checks use the [Japanese HuBERT phoneme recognizer](https://huggingface.co/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX) under Apache 2.0. Voice setup also downloads SilentCipher for local watermarking.
- Supply other voice references in a local profile, and record their source, license and required credits alongside the delivered media. The plugin distributes no reference clips, model weights, finished audio, or video.
- The default board uses installed system fonts. The optional local font subset command requires a font whose terms allow the intended use and redistribution. The plugin distributes no font files.
