# 仕組み

## プロジェクトのファイル

準備の命令は、新しいフォルダに描画の仕組みと`story.json`を置きます。小文字から始まる重複のない識別子を章と場面に付けます。場面には字幕が一つ以上あり、それぞれが読み上げる文、板に書く短い言葉、`src/videos/whiteboard/board/icons.ts`の図標を持ちます。

`question` に全体の問いを書き、隣り合う章の `flow.toNext` と `flow.fromPrevious` に同じ引き継ぎを書きます。最初と最後の外側は `null` にします。`follows` と `openingFollows` に先行する `line` の識別子と、つながり方を示す `relation` を書きます。値は `answer`、`reason`、`consequence`、`contrast`、`next step`、`example` です。最初は `question`、章の冒頭は `<chapter-id>:opening`、場面の最初の行は `<scene-id>-caption-1` で参照します。`introduces` に書いた例の識別子は、後の行の `uses` に書きます。

板書を指す文には `pointsTo` を付け、文中の `phrase` と板書の `ink` の識別子を書きます。動画の検査は、読み上げ始めに対象が描き終わり、見えているかを確かめます。描くと予告する行だけ `draws: true` を付けます。その行の終わりまでに対象を描き終えます。

章ごとに3840 × 2160の板を使い、四場面まで描きます。場面に二枚のカードを置けます。カードには図標と題と二行までの文を入れます。吹き出し、折り目の付いた文書、結果の印を使えます。最後の字幕に`"view": "whole"`を付けると、全体と流れの帯を見せます。

板のモデルは`src/videos/whiteboard/`にある線、カメラ、停止、消去、めくりを使います。Remotionの構成`whole-whiteboard`は板をめくって章をつなぎます。動画の命令は章の中から指定された場面を書き出します。独自の配置が必要な場面は`src/boards.ts`を編集します。

## 出力

| 命令 | 読むもの | 書くもの |
|---|---|---|
| `npm run storyboard` | 構成 | オフラインで読める`out/storyboard.html` |
| `npm run check:boards` | 構成、時間と線の座標 | 端末に診断結果 |
| `npm run check:video` | 0.25秒ごとの時間と板に見える描画 | 端末に字幕と文字の重なりの診断結果 |
| `npm run stills` | 構成、時間、描画コード、既存の静止画 | `out/review/stills/`に対象の字幕ごとの画像と、共通の`out/review/index.html` |
| `npm run scene-list` | 構成と画像の場所 | `out/review/index.html` |
| `npm run render -- --scene rule-pattern` | 構成、時間、描画コード | 動画検査に通ったら`out/video/rule-pattern.mp4` |

静止画と動画の命令は手元で描画用のファイルをまとめ、同じ端末のChromiumを動かします。初回はRemotionがブラウザや描画用の実行ファイルを取得する場合があります。確認用のページは、画像への相対リンクとページ内の章選択を使います。サーバーや依存の導入や通信をせずに開けます。

`python3 scripts/conte.py rule-pattern`で、編集できる絵コンテの画像を場面ごとに書き出せます。`python3 scripts/subset-font.py /path/to/font.ttf`は、WOFF2に対応した既存のFontToolsを使い、手元のフォントから話に出る字を`out/story-font.woff2`へ書き出します。既定の板は端末のフォントを使います。

## 読み上げ

日本語の字幕の`narration`には、漢字交じりの自然な文を書きます。
動画、場面一覧、合成にはその文を使います。
プロジェクトの`scripts/voice-readings.json`の`avoid`には、単独の「文」を「文章」にするような書き換えを登録します。
`expected`には語句と期待するかなを登録し、文脈で読みが変わる時は長い語句を優先します。

合成前に`Sudachi`が単語の境界を区切り、複数の読みがある語を調べます。
避ける語や読みが未登録の語があると、行を示して止まります。
既存プロジェクトの`speak`は`expected`として読み込み、`speechInput`は合成に使いません。

手元の`HuBERT`で全文の音素を照合し、差が出れば無音区間で区切って再照合します。
元の文で乱数の種を最大4つ試します。
同じ語で音素の置き換わりが繰り返された時は、その語をかなにして合成し、再度照合します。
確認済みのかな表記は`overrides`の該当する全文の下に登録でき、音素に差が出た時の再合成に使えます。
読み上げの記録には種、合成に渡した`voiceInput`、期待した音素、認識した音素、合格した検査を残します。
差が残ると、行を示して動画の書き出しを止めます。

手元で`AivisSpeech`を起動して`npm run voice:setup`を実行し、固定版の`Irodori-TTS v5 Small`、符号化モデル、電子透かしの`SilentCipher`、音素認識の`HuBERT`を入れます。
既定の女性は「凛音エル ノーマル」の合成音声3本を参照します。
`render`と`check:video`に`--voice male`を渡すと、「猩々博士 雑談ボイス」の合成音声3本と男性用の話し方の指定を使います。
場面一覧には`Irodori-TTS`（`MIT`）、`AivisSpeech`、参照音声（`ACML 1.0`）を表示します。
音素認識モデルは`Apache 2.0`です。音源の規約に従い、参照元の公式音声と区別します。

`check:video -- --visual-only`で音声を用意する前の描画を調べられます。
字幕と描画の長さは音声の実測値から決め、文と場面の切れ目に間を置きます。
音量は約−16 LUFSにそろえ、音声と無音で構成します。

## 非公開語の確認

プラグインのフォルダで`python3 tools/privacy-audit.py . /path/to/blocked-words.txt`を実行します。調べるフォルダの外に、探す語を一行に一つずつ置きます。命令は大文字小文字を区別せずファイル名と中身を読み、見つかった語を表示せず件数を知らせます。
