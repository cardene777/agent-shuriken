# 第5章の絵の区切り

~~~json
[
  {"title":"欲しい情報を言葉で伝える","lines":["title"],"structure":"章番号と題だけを書く。"},
  {"title":"文書と頼み方を渡す","lines":["opening"],"structure":"文書と頼み方がモデルに入り、名前と矢印が出る一方向の流れ。"},
  {"title":"同じ文書から何を取り出すか","lines":["tell-model-1","tell-model-2"],"structure":"前の章で見た二つの結果を並べる。両方のもとになる文書を三枚描く。"},
  {"title":"同じ文書でも頼み方で変わる","lines":["tell-model-3","tell-model-4","tell-model-5"],"structure":"上の文書1から二つに分ける。下の左側に名前一つ、右側に研究した場所を結ぶ組を置く。"},
  {"title":"どんなノードを使う？","questionHeading":true,"lines":["define-kinds-1","define-kinds-2","define-kinds-3"],"structure":"決まりを先に書くことを示し、ノードに使う四つの種類を色で並べる。矢印の組み合わせは次の図で示す。"},
  {"title":"矢印はどの種類を結ぶ？","questionHeading":true,"lines":["define-kinds-4","define-kinds-5"],"structure":"人から場所、物、賞に向かう三つの関係を、上から順に見せる。"},
  {"title":"決まりと文書を一緒に渡す","lines":["define-kinds-6"],"structure":"先に決めた種類と原文が一緒にモデルに入る向きを示す。"},
  {"title":"同じ関係に同じ名前を付ける","lines":["align-results-1","align-results-2"],"structure":"同じ意味の二つの言い方を、決めておいた一つの関係名に寄せる。"},
  {"title":"ノードと矢印の種類をそろえる","lines":["align-results-3","align-results-4"],"structure":"文書1の人と場所、文書3の人と物を上下に並べる。関係名と対象の種類が合う二例を示す。"},
  {"title":"元の文に書いてあるか","lines":["check-evidence-1","check-evidence-2","check-evidence-3","check-evidence-4"],"structure":"一枚の文書2を上に置く。下に受賞の矢印を引き、研究先の候補だけに印を付けて出さないことを示す。"},
  {"title":"元の文で根拠を読み直す","lines":["check-evidence-5","check-evidence-6","names-remain-1"],"structure":"取り出した組から、一枚の文書2を参照する。該当する受賞の語をマーカーで示す。"},
  {"title":"二つの名前は同じ人？","questionHeading":true,"lines":["names-remain-2","names-remain-3","names-remain-4"],"structure":"同じ人の種類に入る二つのノードの間に疑問符を置く。次の章では手がかりを見比べることを示す。"}
]
~~~

## 参照した論文

[Unified Structure Generation for Universal Information Extraction](https://aclanthology.org/2022.acl-long.395/)。
Yaojie Luほか7名。ACL 2022に掲載。
スキーマを渡し、抽出する項目を指定する手法を確認した。
キュリーの3つの文書とその出力例は説明のために組み立てた。
論文に載った実験結果や、モデルを実行した結果ではない。
