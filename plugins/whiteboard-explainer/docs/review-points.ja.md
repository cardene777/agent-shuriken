# 工程ごとに見直す項目

章を一つずつ進めます。各工程で生成、見直し、修正、再確認を行い、指摘0件で次へ進みます。本人の指摘は[対応表](owner-feedback.ja.md)から一件ずつ引けます。

`review-log/<chapter>.md`に工程、回、役、項目、指摘、修正または根拠、結果の順で記録します。役は`generator`、`independent`、`first-viewer`、結果は`open`か`pass`です。段3と段5は、現在の回に両レビュー役の合格が必要です。直した回には両役がその成果物を見直します。
工程の前に、作業用プロジェクトで`node scripts/review-gate.cjs <記録> <次の工程番号>`を実行します。動画の開始には5、納品には6を指定し、末尾に`<approved.json> <章ID>`を渡します。

## 1. 台本

<a id="evidence-sequence"></a>`evidence-sequence`では独立役と初見役が図を見る前に台詞を通読します。仕組み、期待した効き方、検証、分かったことと弱点を続けて話し、弱点から次の手法へつなぎます。検証の頁は説明の直後に置き、同じ結果を繰り返しません。 [OF-145](owner-feedback.ja.md#of-145)

<a id="comparison-ink"></a>`comparison-ink`では手法の絵と出典札を見ます。数を比べる棒が同じ0から始まるか、長さが数に比例するかを検査します。推定の範囲と0は同じ数直線に置きます。続く頁が字だけを差し替えた同じ構成なら、図で違いが伝わるように直します。数を台詞に入れない場合は理由を記録します。 [OF-146](owner-feedback.ja.md#of-146)

<a id="comparison-legibility"></a>`comparison-legibility`では、図全体が上下中央にあり、見出しと最初の棒の名前が、名前と棒の間の2倍以上離れているかを見ます。棒は太くし、基準を灰色、手法を緑で薄く塗ります。長さが値に比例し、値の文字が軸の幅に収まるかを検査します。絵が手法や測った物を表すかを確かめます。上下に並ぶ絵は、上の箱より自分の箱に近づけます。絵の下の札は絵と軸から24ピクセル以上離します。 [OF-147](owner-feedback.ja.md#of-147)

<a id="structured-review"></a>`structured-review`では、幅1440と390で章頭、静止画の区切り、全体と出典を確かめます。最初に第1章を開き、章を切り替えると左の目次も替わることを見ます。幅1440では節番号付きのカードが3列でそろい、ドロップダウンを閉じた時にも各章の題が全文読めることを寸法で確かめます。語りと出典はカード内に置き、拡大表示では前後の静止画へ移れます。日本語だけの作品では言語切り替えを隠します。静止画の段では再生欄を省き、残りは動画を付けた後と同じ形にします。 [OF-148](owner-feedback.ja.md#of-148) [OF-149](owner-feedback.ja.md#of-149)

<a id="named-evidence"></a>`named-evidence`では、題か手法名、出した所、年、試したこと、比較相手と結果を一次資料の本文で照合します。台詞で結果の意味を説明し、図では出典の札を試したことに結びます。初見役に、何を使って何が分かったかを聞きます。製品の提供例は比較で測った結果と区別します。 [OF-143](owner-feedback.ja.md#of-143)

<a id="prior-research"></a>`prior-research`では、台本の前に手元の調査、試験、採用の記録を探した先を確かめます。使える記録は対応する出典に結び、除外した記録は理由を読みます。途中の結果や本番の資料を、確定した比較と混ぜていないことを確かめます。 [OF-144](owner-feedback.ja.md#of-144)

| 項目 | 確認 |
|---|---|
| <a id="sources"></a>`sources` | 誰でも読める論文や原典を開き、発表年と執筆者と本文を照合します。作例にはその旨を添え、実際の出来事や計測結果と区別します。 [OF-039](owner-feedback.ja.md#of-039) [OF-081](owner-feedback.ja.md#of-081) [OF-082](owner-feedback.ja.md#of-082) |
| <a id="japanese"></a>`japanese` | 日本語ライティングスキルの決まりで音読します。専門外の人に分かる文にし、分野で定着した語を一度だけ説明します。グラフでは「ノード」、評価では「信頼度」を使い、「箱」などの形の呼び名は使いません。台本と再生前に読める確認ページの文を用語検査に通します。 [OF-079](owner-feedback.ja.md#of-079) [OF-080](owner-feedback.ja.md#of-080) 文書の数は字幕と板で「3つの文書」にそろえる。 [OF-100](owner-feedback.ja.md#of-100) [OF-125](owner-feedback.ja.md#of-125) |
| <a id="continuity"></a>`continuity` | 人名、用語、色、人物の絵を前の章と照合します。前の問いから始め、話のつながりを確かめ、次の問いで終えます。 [OF-083](owner-feedback.ja.md#of-083) [OF-084](owner-feedback.ja.md#of-084) |
| <a id="script-links"></a>`script-links` | 区切りの前後も含めて続けて音読し、日本語ライティングスキルの接続の決まりで確かめます。理由、対比、具体例、順序が追えるように書き、結論の前にその理由を説明します。台本の段では初見役に読み上げ文だけを渡し、なぜその結論になるかを尋ねます。 [OF-130](owner-feedback.ja.md#of-130) |
| <a id="captions"></a>`captions` | 読み上げと字幕を同じ文にします。共通の一行字幕で幅を測り、収まらないときは句点で台詞を分けます。 [OF-032](owner-feedback.ja.md#of-032) [OF-033](owner-feedback.ja.md#of-033) [OF-034](owner-feedback.ja.md#of-034) |

| 項目 | 確認 |
|---|---|
| <a id="precise-explanation"></a>`precise-explanation` | 読み上げの一区切りを一文にします。図の描き方を語る代わりに、仕組みと理由を話します。数字は説明に役立ち、板書と台詞で値と単位が一致する場合に使います。時刻をそろえる処理と書き出す処理のように、別の操作は順に説明します。まとめを音読し、同じ助詞が重ならないかを確かめます。 [OF-132](owner-feedback.ja.md#of-132) [OF-133](owner-feedback.ja.md#of-133) |
| <a id="consistent-board-terms"></a>`consistent-board-terms` | 章題、見出し、台詞、板書をまとめて見て、同じ概念の別表記が残っていないか検査します。 [OF-134](owner-feedback.ja.md#of-134) |
| <a id="narration-counts"></a>`narration-counts` | 台詞の途中も含め、数量は「1枚」「1つ」のように算用数字で書きます。助数詞が付く数量を検査し、熟語や固有名詞の表記は保ちます。 [OF-138](owner-feedback.ja.md#of-138) |

## 2. 区切りと構造

| 項目 | 確認 |
|---|---|
| `breaks` | 台本から始め、話が切り替わる箇所で分けます。全台詞を一度ずつ読み上げ順に割り当てます。 |
| <a id="structure"></a>`structure` | 各部分で何と何がどう関わるかを1〜2行で書き、図がその関係を伝えるか確かめます。 [OF-015](owner-feedback.ja.md#of-015) [OF-058](owner-feedback.ja.md#of-058) [OF-059](owner-feedback.ja.md#of-059) [OF-063](owner-feedback.ja.md#of-063) |
| <a id="scope"></a>`scope` | 一部分を自由な一枚の絵にします。一緒に見る必要があるものが多いときに大きく描き、別の説明は別の絵にします。 [OF-016](owner-feedback.ja.md#of-016) [OF-017](owner-feedback.ja.md#of-017) [OF-018](owner-feedback.ja.md#of-018) [OF-021](owner-feedback.ja.md#of-021) |
| <a id="chapter-recap"></a>`chapter-recap` | 新しい章の最後に短いまとめを置きます。再利用した絵とラベルが出てくる頁を計画に記します。章で学んだ仕組みや答えを図で振り返れるかを確かめます。新しい論点は加えません。 [OF-131](owner-feedback.ja.md#of-131) |

## 3. 静止画

| 項目 | 確認 |
|---|---|
| <a id="artwork"></a>`artwork` | 書き出した全静止画と一覧を見ます。承認済みの絵、手描きの線、色を使い、関連するものを近くに置きます。小さすぎる絵、広すぎる空白、散った要素を探します。最初は章番号と題だけにします。 [OF-012](owner-feedback.ja.md#of-012) [OF-013](owner-feedback.ja.md#of-013) [OF-014](owner-feedback.ja.md#of-014) [OF-026](owner-feedback.ja.md#of-026) [OF-035](owner-feedback.ja.md#of-035) [OF-036](owner-feedback.ja.md#of-036) [OF-037](owner-feedback.ja.md#of-037) [OF-038](owner-feedback.ja.md#of-038) [OF-044](owner-feedback.ja.md#of-044) [OF-046](owner-feedback.ja.md#of-046) [OF-062](owner-feedback.ja.md#of-062) 説明する頁には、主題を表す具体的な手描きの絵を1つ以上置く。画面での大きさと絵が何を伝えるかを確認する。 [OF-115](owner-feedback.ja.md#of-115) 説明に出る人物の区別と性別を確かめる。絵の中身とここに置く理由が一目で分かる物だけを使う。 [OF-118](owner-feedback.ja.md#of-118) 絵は示す物のすぐそばに置き、そこで説明に役立たない絵は外す。 [OF-123](owner-feedback.ja.md#of-123) |
| <a id="lettering"></a>`lettering` | 元のゴシック体を使い、文字の大きさと4.5:1以上のコントラストを測ります。見出しは図の内容を短く表します。句点や読点、直下の文との重複を検査します。問いに答える部分では問いを見出しにします。 [OF-028](owner-feedback.ja.md#of-028) [OF-029](owner-feedback.ja.md#of-029) [OF-030](owner-feedback.ja.md#of-030) [OF-031](owner-feedback.ja.md#of-031) [OF-040](owner-feedback.ja.md#of-040) [OF-064](owner-feedback.ja.md#of-064) 板の字は最後まで言い切る。「誤答も」のように述語を落とさない。 [OF-099](owner-feedback.ja.md#of-099) 見出しにはその画で一番伝えたい動作や結論を残す。次章への予告なら、次に何をするかを見出しに出す。 [OF-101](owner-feedback.ja.md#of-101) 色を付けた語の前後も原文を続けて書く。余分な空白と画面上の文字間の空きを検査する。 [OF-102](owner-feedback.ja.md#of-102) 原文に限らず板の上の全ての文で和文の字間を調べる。画面に出る字は動画と同じブラウザーで確かめる。色や目印で区別しない助詞や句点は文と続けて書く。 [OF-107](owner-feedback.ja.md#of-107) 見出し、ノード、文の各箇所で数を検査し、「1つ」「2つ」のように算用数字でそろえる。 [OF-108](owner-feedback.ja.md#of-108) 動作と判定は札かそろった別の行で分ける。「・」、コロン、空白で項目をつながない。 [OF-109](owner-feedback.ja.md#of-109) 各頁の見出しは画面の中央、同じ高さに置く。理由を記録した引きだけは位置が動いてよい。 [OF-112](owner-feedback.ja.md#of-112) 見出しは1つにし、承認済みの大きさで読める字を使う。位置はそろえ、見出しにはマーカーを引かない。 [OF-116](owner-feedback.ja.md#of-116) 色を分けない和文の例文は一続きの文字として書く。助詞や句読点の前後に余計な空きを作らない。 [OF-120](owner-feedback.ja.md#of-120) 和文の述語は、強調を分けない助詞や句点と一続きに書く。 [OF-124](owner-feedback.ja.md#of-124) |
| <a id="geometry"></a>`geometry` | 描いた線や文字の境界で重なり、浮いた線、別のものに近いラベルを検査します。矢印の先端、接続先、曲がり方を確かめ、合流と分岐は独立した矢印にします。赤い×は長さの等しい二本で描き、丸い箇条書きの点は字面の高さの40〜50%にします。ノードは矢印、引き出し線、囲みか括弧で相手に結びます。表や型の欄は、囲みか括弧で対象と一緒に示します。説明の補足は対象のそばに添えるか、箇条書きにします。 [OF-001](owner-feedback.ja.md#of-001) [OF-011](owner-feedback.ja.md#of-011) [OF-022](owner-feedback.ja.md#of-022) [OF-041](owner-feedback.ja.md#of-041) [OF-042](owner-feedback.ja.md#of-042) [OF-043](owner-feedback.ja.md#of-043) [OF-045](owner-feedback.ja.md#of-045) [OF-047](owner-feedback.ja.md#of-047) [OF-048](owner-feedback.ja.md#of-048) [OF-051](owner-feedback.ja.md#of-051) [OF-052](owner-feedback.ja.md#of-052) [OF-053](owner-feedback.ja.md#of-053) [OF-054](owner-feedback.ja.md#of-054) [OF-055](owner-feedback.ja.md#of-055) [OF-056](owner-feedback.ja.md#of-056) [OF-057](owner-feedback.ja.md#of-057) [OF-060](owner-feedback.ja.md#of-060) [OF-061](owner-feedback.ja.md#of-061) [OF-065](owner-feedback.ja.md#of-065) [OF-066](owner-feedback.ja.md#of-066) [OF-067](owner-feedback.ja.md#of-067) 枠の有無を問わず、文字、絵付きの注記、赤い×の対象が分かること。グループ名で済ませず、実際に描かれた線やノードとの距離を測る。 [OF-098](owner-feedback.ja.md#of-098) 論文の方法を試す道具は図の中で結ぶ。隣り合う箱を互いの注記として認めるだけで済ませない。道具名と説明の2行は左端をそろえる。 [OF-105](owner-feedback.ja.md#of-105) 枠付きの箱は、相手に届く線か、関係する要素を含む囲みか括弧で結ぶ。距離だけで所属を判断できるのは、枠のない短いラベルだけとする。 [OF-110](owner-feedback.ja.md#of-110) 箱は向き合う辺の中央から、水平・垂直の直線か自然な一曲線で結ぶ。角の接続、斜めの直線、S字は使わない。 [OF-113](owner-feedback.ja.md#of-113) 括弧はまとまり全体の外に置き、文字にかけない。×の対象を示すときは必要な短い直線だけ使う。 [OF-121](owner-feedback.ja.md#of-121) |
| `visual-reference` | 題材ごとの承認済みの見本と並べ、原寸で読みやすさ、主従、線の太さ、絵の質、余白の使い方を確かめます。 |

静止画を確かめるときは、札を隠して初見役に3秒で何の絵か答えてもらいます。
次に札を見せ、絵が何を表し、そこで必要な理由を聞きます。
どちらの画で確認したかを記録します。

| 項目 | 確認 |
|---|---|
| <a id="quick-recognition"></a>`quick-recognition` | 札を隠しても形で分かり、説明する動作と一致する絵を使います。静止画は写真枠、動画は再生の印のある画面にします。確認する役には人物か確認の印を使います。登録に無い物はイラスト生成スキルで作ります。 [OF-135](owner-feedback.ja.md#of-135) |
| <a id="relation-label-placement"></a>`relation-label-placement` | まとめの矢印の札は動作を表す語にします。並ぶ矢印の札は同じ側にそろえ、合流にかかる共通札は線の間に置きます。別の戻り経路は矢先を離し、行き先と向きを見分けられるようにします。 [OF-136](owner-feedback.ja.md#of-136) |
| <a id="peer-illustrations"></a>`peer-illustrations` | 同じ扱いの絵は大きさをそろえ、それぞれの札の真上に置きます。 [OF-137](owner-feedback.ja.md#of-137) |

<a id="visual-meaning"></a>`visual-meaning`では、新しい絵が何に見え、その絵のどこが名前や動作を伝えるかを尋ねます。一覧で既存の板書専用とした絵は、新しい板書の検査で止めます。[OF-139](owner-feedback.ja.md#of-139) [OF-140](owner-feedback.ja.md#of-140)
前の版を見る前に、矢印をどちらから読むか、補足が何に掛かるか、比較の各行が何を返すかを聞きます。比較する方法ごとに入口があるかも見ます。

<a id="complete-visual-groups"></a>`complete-visual-groups`では、道筋の始点、途中の点、終点を確認用の大きさで3秒以内に指せるかを見ます。同じ役割の絵は大きさをそろえ、途中で切れて見える線を探します。括弧には何をまとめるかの札を添え、各枝が対象の枠か絵の輪郭に届くかを確かめます。[OF-141](owner-feedback.ja.md#of-141) [OF-142](owner-feedback.ja.md#of-142)

## 4. 動きと画角

同じ2つの名前を複数の関係で結ぶときは、矢じりが1つに見えないかを確認します。
複数の接続口は向き合う辺の中央に対称に並べ、板の上で20px以上離します。

| 項目 | 確認 |
|---|---|
| <a id="camera"></a>`camera` | 描画途中と停止時の書き出し画像を見ます。見出し込みの完成図を横長16:9の画面全体の中央に置き、ずれは縦横とも1.5%以内にします。字幕帯から24画素以上離します。描き始めから完成時の位置に描き、画角を固定します。収まらない描き足しの前だけ、理由を記録して一度引けます。別の絵に移るときは黒板消しで消します。 [OF-002](owner-feedback.ja.md#of-002) [OF-003](owner-feedback.ja.md#of-003) [OF-004](owner-feedback.ja.md#of-004) [OF-005](owner-feedback.ja.md#of-005) [OF-006](owner-feedback.ja.md#of-006) [OF-007](owner-feedback.ja.md#of-007) [OF-008](owner-feedback.ja.md#of-008) [OF-009](owner-feedback.ja.md#of-009) [OF-010](owner-feedback.ja.md#of-010) [OF-019](owner-feedback.ja.md#of-019) [OF-020](owner-feedback.ja.md#of-020) 図は見出しの下から字幕の手前までの範囲の上下左右中央に置く。見出しを含めず図の重心を測る。 [OF-117](owner-feedback.ja.md#of-117) |
| <a id="ink-order"></a>`ink-order` | 章題だけを書き、消してから説明を始めます。文字、マーカーの順と、ラベルや注記を読み上げの句で書くことを確かめます。番号、上下、左右、年代の順に描きます。線は本来の接続先の双方が完成してから引き、途中の画面にも行き先のない線を残しません。 [OF-024](owner-feedback.ja.md#of-024) [OF-025](owner-feedback.ja.md#of-025) [OF-027](owner-feedback.ja.md#of-027) [OF-049](owner-feedback.ja.md#of-049) [OF-050](owner-feedback.ja.md#of-050) [OF-068](owner-feedback.ja.md#of-068) [OF-069](owner-feedback.ja.md#of-069) [OF-070](owner-feedback.ja.md#of-070) [OF-071](owner-feedback.ja.md#of-071) 説明の要点になる語に発話と同時にマーカーを引く。「記載なし」の注記などは、それぞれが指す文書まで線を引く。 [OF-114](owner-feedback.ja.md#of-114) マーカーは読み上げた字の下半分に引き、つなぎ線と隣の行には掛けない。 [OF-122](owner-feedback.ja.md#of-122) |
| <a id="speech-timing"></a>`speech-timing` | 手元で音素を照合した音声を使います。台詞の発声から1秒以内に内容を描き始め、既出の言葉にはマーカーを引きます。見出しだけの台詞も検出します。マーカーやラベルの開始は句の発声から0.15秒以内に合わせます。無音中はペンを止め、台詞間は0.6秒以内にします。消す箇所と最後の止め画も検査します。 [OF-072](owner-feedback.ja.md#of-072) [OF-073](owner-feedback.ja.md#of-073) [OF-074](owner-feedback.ja.md#of-074) [OF-075](owner-feedback.ja.md#of-075) [OF-149](owner-feedback.ja.md#of-149) |

## 5. 動画

`speech-timing`では、関係を説明する台詞の末尾で止め、話に出た物と、それらを結ぶ線がそろっているかを見ます。

`ink-order`では、別々の組を順に説明する台詞の途中で止めます。次の組を描き始める前に、先の組を両端まで描いてから矢印で結んだかを見ます。

次章を予告する文は、完成したまとめを見せたまま、1章に1文だけ受けられます。章末の文か、同じ絵で直前の強調を続ける文に限ります。予告の言い方、絵が完成していること、画角が動かないことを検査します。

音素の差を語ごとに見ます。文を分けて合成した時は、つなぎ目の無音、波形の段差、音量差を測ります。手元の文字起こしで確かめた時は、照合した語と結果を記録します。読みが未確認の音声を本人の指示で確認用に出す時は、再生欄に件数を表示し、台詞の時刻を記録します。

`speech-timing`では、一時的に強調する絵が、その台詞で説明している物や関係に当たるかを確認します。集まりを話す時は、関係する物と線をまとめて強調します。比べる相手が板に無い場合、板にある基準をその呼び名の発声中だけ強調します。対象の絵が先に描き終わっていること、発話が終わると元の絵に戻ること、画角が変わらないことを確かめます。音声を作る前に、画の中に関係する対象が無い台詞を記録します。
まとめでは、次の手順が出る前に、その台詞で振り返る手順が見えるかを確かめます。

<a id="completed-reading-window"></a>`completed-reading-window`では、消す前に読ませる図と重要なラベルを確かめます。 [OF-126](owner-feedback.ja.md#of-126)
マーカーを含む完成画は0.8秒以上残します。
図の中身と指定したラベルは、それぞれ0.8秒と読ませる文字数を12で割った秒数の長い方だけ残します。
書き出した動画で、完成直後と消す直前の画を確認用の画と照合します。

| 項目 | 確認 |
|---|---|
| <a id="video-evidence"></a>`video-evidence` | 両音声の動画から2秒ごとの一覧と、印、注記、消去、移動の直前と直後を抜き出して見ます。板書、字幕、画角固定、他の絵の混入、無音、ペン、最後の画面、再生形式の検査を回します。 [OF-023](owner-feedback.ja.md#of-023) [OF-076](owner-feedback.ja.md#of-076) [OF-077](owner-feedback.ja.md#of-077) [OF-078](owner-feedback.ja.md#of-078) |
| <a id="both-voices"></a>`both-voices` | 手元の`Irodori`と、制作者が利用を許した承認済みの架空人物の参照音声を使います。両音声の音素、同期、字幕の一致を確かめ、参照音声や重みはコミットしません。 [OF-085](owner-feedback.ja.md#of-085) [OF-086](owner-feedback.ja.md#of-086) |
| <a id="regression"></a>`regression` | 修正が必要な箇所だけを変更し、全章の全部分を両音声で検査します。触れていない完成画は画素の記録と照合し、以前通った検査も通します。 [OF-091](owner-feedback.ja.md#of-091) [OF-092](owner-feedback.ja.md#of-092) [OF-093](owner-feedback.ja.md#of-093) |
| <a id="review-player"></a>`review-player` | 確認ページで各章、各音声を再生し、章と音声の切り替え、字幕時刻、動画ファイルを確かめます。一ページに一章を表示します。音声の表記は再生画面に置かず、手元の許諾表記ファイルに記録します。 [OF-087](owner-feedback.ja.md#of-087) [OF-088](owner-feedback.ja.md#of-088) [OF-089](owner-feedback.ja.md#of-089) [OF-090](owner-feedback.ja.md#of-090) 共通のテンプレートにある再生、位置、時刻、速度、音量、音声、全画面の操作を確かめます。左の目次は音声ごとに記録した開始時刻を使い、音声の切り替え後も対応する語りの位置、速度、再生状態を保ちます。 [OF-149](owner-feedback.ja.md#of-149) |

## 初見レビューと本人への提示

関係を逆向きにたどる向きが伝わるか、名寄せの根拠と個々の関係の出典をそれぞれ指せるかを初見役に聞きます。
理解を妨げる指摘は直して再確認するか、本人が判断する問いとして未解決にします。
静止画への承認後も、読み取りや動きに関する新しい指摘は同じように扱います。

| 項目 | 確認 |
|---|---|
| <a id="independent"></a>`independent` | 段3と段5は制作に関わらない別の役が必要です。全静止画と両音声の実動画から2秒間隔の一覧、要所の画を見返し、画と話の意味を確かめます。項目と同名の役で結果を記録します。 [OF-094](owner-feedback.ja.md#of-094) |
| <a id="first-viewer"></a>`first-viewer` | さらに別の役が、台本も計画もレビュー記録も引き継がず、専門外の社長として静止画と両音声版を確認します。見たものから説明を言い直し、理解できない所、違和感、浮いた物、ずれと詰まり、字と見出し、線の意味、説明と描画のない間、章間の食い違いを画か秒と理由で返します。本人の指摘一覧を全件確認し、各IDに合格、指摘あり、対象外と理由を記します。 [OF-095](owner-feedback.ja.md#of-095) [OF-096](owner-feedback.ja.md#of-096) 目が最初に向かう所と、関係のある内容が一続きに見えるかを答える。読む順が分かりにくい画は差し戻す。 [OF-103](owner-feedback.ja.md#of-103) 1枚ずつ3秒見て、要点、最初に読む位置、引っかかりを書く。引っかかりがなければその画でそう判断した理由を書く。 [OF-104](owner-feedback.ja.md#of-104) 直す前後の画を並べて初見役が比べる。先の版より伝わりにくくなった直しは採らない。採るときはその画で分かりやすさを保てた理由を書く。 [OF-106](owner-feedback.ja.md#of-106) どの文書や線を注記が指すか、どの語に強調が足りないか、何の絵が要点を理解させるか、線の挿し方に無理がないかを各画で答える。 今の画だけを3秒見て、見出しが読めるか、図がまとまって中央にあるか、絵が何で役立つかを答える。それから前の版と比べる。 [OF-119](owner-feedback.ja.md#of-119) [OF-127](owner-feedback.ja.md#of-127) [OF-128](owner-feedback.ja.md#of-128) [OF-129](owner-feedback.ja.md#of-129) |
| <a id="owner-handoff"></a>`owner-handoff` | 指摘が0件の静止画の頁を本人に見せます。新しい制作では、見せた頁のハッシュと本人の承認を`approved.json`の章の`stillApprovals`に記録してから、音声、動きの試写、動画を作ります。動画も全項目の指摘0件と納品検査の合格を確認してから見せます。 [OF-097](owner-feedback.ja.md#of-097) 全章の静止画を1つのHTMLに入れ、章を切り替え、各画と読み上げを横に並べます。 [OF-111](owner-feedback.ja.md#of-111) |
