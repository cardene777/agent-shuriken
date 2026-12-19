# ホワイトボード解説

絵コンテを作り、板に描く動きを付け、場面一覧で静止画を確認できます。動画が必要な場面は専用の命令で書き出します。

## まず使う

新しい説明を作るときは、公開文献で調べる題材か、手元のコードと文書を読む題材かを選びます。[2つの入口と制作手順](docs/intake.ja.md)を参照してください。

`render-explainer-stills.mjs`で静止画を作り、全章の静止画、語り、出典を1つの手元の確認ページにまとめます。静止画の承認後は`render-explainer.mjs`で読みを照合し、動きの見本を作ってから動画を書き出し、検査します。章に複数の音声版があれば、確認ページで切り替えられます。以下のひな型からは、従来の場面単位の命令も使えます。

インストールしたプラグインのフォルダで実行します。

```bash
node scaffold.mjs "/path/to/new-explainer" --example knowledge-graph
node setup-runtime.mjs "/path/to/new-explainer"
cd "/path/to/new-explainer"
npm run storyboard
npm run check:boards
npm run stills
```

`out/review/index.html`を開きます。静止画と一緒に渡すには、`out/review`フォルダを丸ごとコピーします。題材を自分で書く時は`--example knowledge-graph`を外します。日本語の見本では、キュリー夫妻について書かれた3つの短文からグラフを作り、文書をまたぐ問いに答えます。グラフを作って使うまでの4段と、それぞれの手法も描きます。[出典一覧](examples/knowledge-graph/notes.md)を参照できます。

描画の依存パッケージは`~/.local/share/whiteboard-explainer/node`に1組だけ置きます。変更する場合は`WHITEBOARD_NODE_HOME`で指定します。音声の実行環境とモデルと参照音声は、共有の`WHITEBOARD_VOICE_HOME`に置きます。既定は`~/.local/share/whiteboard-explainer/voices`です。手元で使う書き起こしモデルも、その下の`transcription/`に置きます。

`node engine/scripts/scratch.mjs size <作業フォルダー>`で一時データの容量を確認でき、`node engine/scripts/scratch.mjs clean <作業フォルダー>`で終了済みの処理の残りを削除できます。描画処理は終了時にコマ、途中の動画、束ねた描画コードを削除します。削除の対象は`.context/whiteboard-tmp/`内の終了済み処理に限ります。承認した静止画、完成動画、採用した音声、時刻と確認の記録は残します。

場面や章を指定して描画するには、`npm run stills`に`-- --scene <scene-id>`か`-- --chapter <chapter-id>`を渡します。
同じ確認ページに描画済みの場面が残り、ドロップダウンで章を切り替えられます。
既存の静止画からページを作り直すには`npm run scene-list`を実行します。

見本の第3章は静止画で確認します。
プラグインのフォルダで`node examples/knowledge-graph/chapter-three-stills.mjs <project> <scratch-output> <chapter-1-heading-reference.png>`を実行します。
準備済みの見本を渡すと、静止画、一覧画像、検査結果が作業用フォルダに出ます。
一覧画像を目で確かめてから、絵コンテのページと画像を確認用フォルダに移します。

第3章の動画を作る時は、`chapter-three-delivery.json`をプロジェクトに`authored-chapter.json`として置きます。
`render-authored-chapter.mjs`にプロジェクトのフォルダと、手元で音素を照合した音声を`female=<report.json>`で渡します。
場面一覧は`--require-narration`を指定して作り直し、動画を`check:video`で確かめます。

日本語の音声を付けるには、uvとFFmpeg（ffprobeを含む）を導入し、手元でAivisSpeechを起動して、プロジェクト内で`npm run voice:setup`を実行します。
`npm run render -- --chapter what-is-a-graph`で女性の声を書き出します。

## スキル

- [ホワイトボード解説](skills/whiteboard-explainer/SKILL.md)は、話の順と板を作り、確認用のページを書き出します。
- [ホワイトボード確認](skills/whiteboard-review/SKILL.md)は、構成と字幕ごとの静止画を調べます。
- [イラストの作成](skills/whiteboard-illustration-creation/SKILL.md)は、新しい絵の候補を作り、線に変換して、確認を通した絵を登録します。

## 必要な道具と扱うデータ

描画には、Node.js 20以降、pnpm、React、TypeScript、Remotionが必要です。依存の導入はnpmの配布元へ接続します。初回の描画時には、RemotionがChromiumや描画用の実行ファイルを取得する場合があります。使えるブラウザが手元にあれば、`WHITEBOARD_CHROME`に実行ファイルの場所を設定できます。

準備の命令は、新しいフォルダへプラグインのファイルをコピーします。作成の命令は、`story.json`と手元の描画コードを読みます。絵コンテ、確認用のページと静止画、指定して作った動画は`out/`に書き出します。題材や出力は外部へ送りません。ブラウザと確認ページは手元のフォントを使えます。

音声の準備は、GitHub、PyPI、Hugging Face、AivisHubからPythonのパッケージとモデルを取得し、手本の定型文を手元のAivisSpeechへ渡します。
合成と認識のモデル、手本、音声は`~/.local/share/whiteboard-explainer/voices`に保存します。保存先は`WHITEBOARD_VOICE_HOME`で変えられます。
`Irodori-TTS v5 Small`による合成と`HuBERT`による音素認識は手元で実行します。読みの追加方法は[読み上げ](docs/how-it-works.ja.md#読み上げ)を参照してください。

[仕組み](docs/how-it-works.ja.md)と[板の決まり](docs/board-rules.ja.md)も参照できます。
