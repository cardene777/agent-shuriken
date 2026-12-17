# 第8章の絵の区切り

~~~json
[
  {"title":"方法の比べ方","lines":["title"],"structure":"章番号と題だけを書く。"},
  {"title":"作業ごとに方法を比べる","lines":["opening"],"structure":"文から抜き出す、同じ人を見分ける、答えを探すという三つの作業を横に並べる。"},
  {"title":"決まりで抜き出す","lines":["choose-extraction-1","choose-extraction-2","choose-extraction-3"],"structure":"型に合う文から年と賞を拾う流れと、型にない言い回しを拾えない分岐を描く。書き方がそろう使いどころを添える。"},
  {"title":"学習したモデルで抜き出す","lines":["choose-extraction-4","choose-extraction-5","choose-extraction-6"],"structure":"試す例と学習済みモデルを置き、異なる型で拾った結果を置き、慣れない文での取り違えを人が見直す。"},
  {"title":"言語モデルに指示して抜き出す","lines":["choose-extraction-7","choose-extraction-8","choose-extraction-9"],"structure":"元の文とスキーマをモデルに渡す。指定する項目を変えた結果を候補として置き、少量で試す段階で元の文に戻る。"},
  {"title":"名寄せで同じ人を見分ける","lines":["join-evidence-1","join-evidence-2","join-evidence-3"],"structure":"時期と場所を照合する二本の矢印を置く。名字だけで結ぶ案には×を付け、判断を保留する矢印を元の記録に戻す。"},
  {"title":"見つけた文を答えに使う","lines":["choose-retrieval-1","choose-retrieval-2","choose-retrieval-3"],"structure":"検索して見つけた文をモデルに渡す。もう一つの文が検索から漏れる場合を主経路の外に示す。"},
  {"title":"グラフで離れた事実をつなぐ","lines":["choose-retrieval-4","choose-retrieval-5","choose-retrieval-6"],"structure":"グラフと根拠の文を合わせ、答えるモデルに渡す。正しく結べる場合と、矢印が足りずに答えがずれる場合を分ける。"},
  {"title":"1903年に賞を受けた人はどこで研究した？","questionHeading":true,"lines":["return-to-question-1","return-to-question-2","return-to-question-3","return-to-question-4","return-to-question-5"],"structure":"上段に文書、抽出、名寄せ、グラフを一つの流れで描く。下段に三つの文書から作ったグラフを広げ、賞から受賞者、受賞者からパリ大学へたどる。根拠の文書2と文書1を該当する側に添える。"}
]
~~~

## 参照した公開記録

- [spaCyの型の解説](https://spacy.io/usage/rule-based-matching)。同じ型が多い時に決まりを使うことと、定めていない型を拾えないことの根拠とした。
- [抽出向けモデルの研究](https://aclanthology.org/2021.findings-emnlp.204/)と[訓練例と異なる文での抽出評価](https://arxiv.org/abs/2109.12008)。名前と関係を取り出すモデルを例に、使う分野の文で試す理由を確かめた。
- [指定した項目に沿った抽出の研究](https://aclanthology.org/2022.acl-long.395/)と[スキーマを使う抽出の研究](https://aclanthology.org/2024.findings-emnlp.600/)。集める情報を指示で変えられることを確かめた。教材では候補を元の文と照合する。
- [記録を照合する方法の解説](https://www.ncbi.nlm.nih.gov/books/NBK253312/)。名前が似ているだけで決めず、他の手がかりと一緒に比べる。
- [IBMの文検索の解説](https://www.ibm.com/docs/en/watsonx/w-and-w/2.4.x?topic=solutions-retrieval-augmented-generation)と[Microsoftのグラフ近傍検索の解説](https://microsoft.github.io/graphrag/query/local_search/)。元の文で答える方法と、図の関係と文を組み合わせる方法の用意と使いどころを確かめた。
- 締めの問いは第1章から引き継ぐ教材の問い。第7章と同じく人物は役割名で示し、本物の文書からの引用はしない。
