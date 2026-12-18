# 解説を作り始める

`node start-explainer.mjs topic "<テーマ>" <作業フォルダ> <識別子>`でテーマから始めます。
論文と公式文書などの公開一次資料を読みます。
章の`sources`に`id`、`name`、`kind`、`url`と該当箇所の`anchor`を書き、台本の根拠を確かめます。

公開の手法を手元の実装に当てはめる章を足すときは、`intake.json`の`localReference`に対象フォルダの絶対パスを書きます。
その章の出典に`kind: "local"`、対象フォルダからの相対パスを示す`file`、参照箇所を示す`anchor`を記し、章の内容を`privacy.json`の設定で検査します。

`node start-explainer.mjs local <対象フォルダ> <識別子>`で手元の仕組みから始めます。
動きを説明するために選んだコードと文書を読み、参照は`file`の相対パスと`anchor`だけを記します。
成果物は対象フォルダの`Git`から除外した`.context/<識別子>/`に置きます。
隠しファイルや鍵、ログ、社内用ファイルは読みません。
`privacy.json`の`privateTerms`に出してはいけない名前、`prohibitedQuotes`に引用してはいけない質問や回答を書きます。
このファイルは手元に置き、台本、板書、図の注記と出典を目視でも確かめます。

## 台本から静止画まで

作業フォルダで依存パッケージを入れます。
`free-drawing-chapters.json`に各章の`story`、`plan`、`artwork`、`motion`、`reviewLog`を記入します。
`story.json`は題と空の`chapters`を持つ一覧とし、章は個別の章ファイルに置きます。

- 章のファイルに題、`openingCaptions`、各場面の台詞と出典を書きます。台詞は前の文とどうつながるか分かるようにし、用語を初めて説明する箇所を`terms.json`に記します。
- `plan`と`artwork`は、それぞれ`~~~json`で囲ったデータを持ちます。構成に各頁の題、関係、台詞の識別子、出典を書きます。最初は題字、最後はまとめにします。まとめの`recapOf`には絵とラベルを再利用する頁を記します。頁番号は先頭を0とします。
- `motion`は台詞ごとの描画を指定し、矢印の両端を対応する絵に結びます。`pointing.json`と`box-roles.json`では章番号を使います。マーカーはすでに書いた語に、読み上げがそこを指す時に引きます。
- `review-log/chN.md`で各段を確認します。静止画は独立役と初見役が、理由が追える台詞か、図が読み取れるか、まとめが章の助けになるかを確かめます。

`node render-explainer-stills.mjs <作業フォルダ>`で各頁を描き、全章を`review/index.html`にまとめます。
レビュー後に同じ命令へ`--check`を付け、台本と絵がレビュー時のファイルと一致することを確かめます。
この頁を本人に見せます。

`terms.json`の`preferredLabels`に、避ける表記と使う表記の組を書きます。
構成では`arrowLabels`に線と札の識別子を指定し、線の上、下、共通札のいずれかを記します。
`illustrationPeers`で大きさと位置をそろえる絵と札を組にし、`distinctArrivals`で同じ行き先でも矢先を分ける経路を指定します。

## 本人が静止画を承認した後

`approved.json`の章の承認に`decision: "approved"`、確認した`round`、承認の根拠を示す`evidence`、`review/chN-free-drawing.html`のハッシュ`reviewSha256`を記録します。
題材ごとに確定した図と判断も、この作業フォルダの記録に置きます。

プラグインのフォルダで`node render-explainer.mjs <作業フォルダ> <章番号> <音声名> voice`を両方の声で実行します。
末尾を`proof`に変えて動きと画角を確認します。
工程4のレビューが通った後、末尾を`video`に変えて両方の声で書き出します。
`WHITEBOARD_REVIEW_DIR`に作業フォルダの`review/`を指定して`check:video`を回し、動画も独立役と初見役が確認します。
