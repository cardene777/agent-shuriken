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

台本を書く前に、題材に近い調査、比較、採用の記録を探します。
`research-inventory.json`の`locations`に探した先を書き、見つけた記録ごとに`name`、採用か除外かを示す`status`、`reason`、採用した出典のIDを並べる`usedBy`を書きます。
採用は`used`と参照先を、除外は`excluded`と理由を書きます。
何も見つからなければ、探した先を記録し、`records`は空にします。
章のファイルを書いた後、初見役へ渡す前に、プラグインのフォルダで`node engine/scripts/research-evidence.cjs <作業フォルダ>`を実行します。

論文や事例を説明する頁ごとに、章の`evidence`へ`source`、`part`、`name`、`publisher`、`year`、`tested`、`result`、`boardTest`、`boardResult`を書きます。
最初の説明頁の`part`は1です。
試したことと結果はその頁の台詞に入れます。
題か手法名と出した所と年を出典札に書き、試したことと結果の板の字を`boardTest`と`boardResult`に記します。

検証の直前に置く説明の場面IDを`after`に記します。
測った数がない頁は、理由を`qualitative`に書きます。
`board-comparison.cjs`の`comparisonMarks`で、棒は題と尺度の上限と2つの値、数直線は題と尺度の両端と範囲の両端と平均から描きます。
計画の`chart`にこれらの値と、図が属する`group`、`width`、図の最初の線を指す`startMark`を記します。
静止画の検査が、数と線の位置のずれを指摘します。
説明の横に一次資料へのリンクと該当箇所を置きます。
論文や事例を個別に説明しない章の`evidence`は空にします。
新しい作業フォルダでは検査が働き、既存の作業フォルダでは`intake.json`の`researchReview`を有効にすると働きます。

`node setup-runtime.mjs <作業フォルダー>`で共有の依存パッケージを使います。
音声の実行環境とモデルは共有の`WHITEBOARD_VOICE_HOME`に置きます。
途中のコマや動画は`.context/whiteboard-tmp/`に置き、処理の終了時か次の開始時に削除します。
`free-drawing-chapters.json`に各章の`story`、`plan`、`artwork`、`motion`、`reviewLog`を記入します。
`story.json`は題と空の`chapters`を持つ一覧とし、章は個別の章ファイルに置きます。

- 章のファイルに題、`openingCaptions`、各場面の台詞と出典を書きます。台詞は前の文とどうつながるか分かるようにし、用語を初めて説明する箇所を`terms.json`に記します。
- `plan`と`artwork`は、それぞれ`~~~json`で囲ったデータを持ちます。構成に各頁の題、関係、台詞の識別子、出典を書きます。最初は題字、最後はまとめにします。まとめの`recapOf`には絵とラベルを再利用する頁を記します。頁番号は先頭を0とします。
- `motion`は台詞ごとの描画を指定し、矢印の両端を対応する絵に結びます。`pointing.json`と`box-roles.json`では章番号を使います。マーカーはすでに書いた語に、読み上げがそこを指す時に引きます。
- 順序のある絵の集まりは`motion`の`series`に部分番号、方向、項目順を記します。動画の検査は、その作業フォルダで指定した数の順序を試写と照合します。
- `review-log/chN.md`で各段を確認します。静止画は独立役と初見役が、理由が追える台詞か、図が読み取れるか、まとめが章の助けになるかを確かめます。

`node render-explainer-stills.mjs <作業フォルダ>`で各頁を描き、全章を`review/index.html`にまとめます。

`intake.json`の`review.title`に作品の題を入れます。
`review.chapters`に章の識別子ごとに、手法名の札`tags`、代表の頁番号`representative`、最後の頁から取るまとめの文番号`recap`を指定できます。
`review.chapters.<id>.summary`に全体のカードで使う紹介を1文で指定できます。省略した場合はまとめの文を使い、文頭の「まとめると、」を外します。
頁番号と文番号は1から数えます。
ドロップダウンには章の題の全文と静止画の枚数を表示します。
`review.sources`には、構成で引用した出典ごとに、確かめた資料名`label`、著者や組織`publisher`、年`year`、比較の条件`tested`、結果`result`を書けます。
確認ページの表示を直した後や動画ができた後は、`--review-only`で確認ページだけを更新します。
レビュー後に同じ命令へ`--check`を付け、台本と絵がレビュー時のファイルと一致することを確かめます。
この頁を本人に見せます。

`terms.json`の`preferredLabels`に、避ける表記と使う表記の組を書きます。
構成では`arrowLabels`に線と札の識別子を指定し、線の上、下、共通札のいずれかを記します。
`illustrationPeers`で大きさと位置をそろえる絵と札を組にし、`distinctArrivals`で同じ行き先でも矢先を分ける経路を指定します。

## 本人が静止画を承認した後

`approved.json`の章の承認に`decision: "approved"`、確認した`round`、承認の根拠を示す`evidence`、`review/chN-free-drawing.html`のハッシュ`reviewSha256`を記録します。
題材ごとに確定した図と判断も、この作業フォルダの記録に置きます。
承認の記録には、本人に見せた頁と各静止画のハッシュ、台本の版を添えます。

プラグインのフォルダで`node render-explainer.mjs <作業フォルダ> <章番号> <音声名> voice`を両方の声で実行します。
読みが曖昧な語やドメイン名は読みの辞書に登録し、承認した字幕の表記は保ちます。
図を読み終えられる時間を検査するため、動きの設計の`readingTargets`に各図の最後の台詞と読む語を指定します。
末尾を`proof`に変えて動きと画角を確認します。
工程4のレビューが通った後、末尾を`video`に変えて両方の声で書き出します。
同じ命令の末尾を`check`に変え、各動画を対応する作業フォルダの試写と照合します。
動画も独立役と初見役が確認します。
