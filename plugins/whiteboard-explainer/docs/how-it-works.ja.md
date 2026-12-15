# 仕組み

## プロジェクトのファイル

準備の命令は、新しいフォルダに描画の仕組みと`story.json`を置きます。小文字から始まる重複のない識別子を章と場面に付けます。場面には字幕が一つ以上あり、それぞれが読み上げる文、板に書く短い言葉、`src/videos/whiteboard/board/icons.ts`の図標を持ちます。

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

日本語の章では、全字幕の`narration`に読み上げる文を書きます。
動画と場面一覧にはそのまま表示します。
合成が読み違える表記は、同じ読みになる別の表記を`speechInput`に書けます。
合成前にSudachiで読みを照合し、合成後はKotoba Whisperで文字に戻して読みを照合します。使える端末では`MPS`で認識します。
4回の合成で一致しなければ、字幕と聞き違えた語を示して動画の書き出しを止めます。

手元でAivisSpeechを起動し、最初に一度`npm run voice:setup`を実行します。
`render`と`check:video`に`--voice male`を渡すと男性の声を選べます。既定は女性です。
`check:video -- --visual-only`で音声を用意する前の描画を調べられます。
読み上げ付きの動画を書き出す時は、毎回音声も調べます。

字幕と描画の長さは音声の実測値から決め、文と場面の切れ目に間を置きます。
音量は約−16 LUFSにそろえ、音声と無音で構成します。

## 非公開語の確認

プラグインのフォルダで`python3 tools/privacy-audit.py . /path/to/blocked-words.txt`を実行します。調べるフォルダの外に、探す語を一行に一つずつ置きます。命令は大文字小文字を区別せずファイル名と中身を読み、見つかった語を表示せず件数を知らせます。
