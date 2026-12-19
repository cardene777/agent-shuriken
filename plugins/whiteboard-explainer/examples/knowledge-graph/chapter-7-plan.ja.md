# 第7章の絵の区切り

~~~json
[
  {"title":"グラフで問いに答える","lines":["title"],"structure":"章番号と題だけを書く。"},
  {"title":"答えと根拠を探す","lines":["opening"],"structure":"質問からつないだ図へ進み、答えと根拠が出るところを一つの流れで示す。"},
  {"title":"文を探して答えを作る","lines":["search-the-text-1","search-the-text-2"],"structure":"質問を受け、関係する文を探し、見つけた文をもとにモデルが答える。方法の名前は読み上げる時に添える。"},
  {"title":"文書が分かれているとき","lines":["search-the-text-3","search-the-text-4"],"structure":"受賞と研究先の話を別々の文書に置く。二つの文書の間に同じ人を指すかという確認を置く。"},
  {"title":"グラフから根拠を探す","lines":["walk-the-graph-1"],"structure":"つながりのある図から、根拠となる文を探すところまで描く。方法の名前は読み上げる時に添える。"},
  {"title":"1903年に賞を受けた人はどこで研究した？","questionHeading":true,"lines":["walk-the-graph-2","walk-the-graph-3","walk-the-graph-4","walk-the-graph-5","walk-the-graph-6"],"structure":"賞、受賞者、研究先を順に加える。受賞の矢印は受賞者から賞へ向けたまま逆に示し、研究先の矢印は順にたどる。受賞の矢印に年を添え、教材の範囲は台詞で伝える。"},
  {"title":"矢印の根拠を確かめる","lines":["show-the-sources-1","show-the-sources-2","show-the-sources-3"],"structure":"受賞した年と研究先を上下に並べ、各行を元の文書につなぐ。文章そのものは写さず、対応する文書番号を示す。"},
  {"title":"文書を添えて答える","lines":["show-the-sources-4","show-the-sources-5"],"structure":"教材での答えを大きく描き、その下に二つの文書番号を根拠として並べる。"},
  {"title":"遠くまでたどると外れる","lines":["stop-before-drifting-1","stop-before-drifting-2"],"structure":"教材の研究先の矢印と、仮に加えた共同研究から先の経路を分ける。分岐の先だけに×を置き、教材の答えへの道と分ける。"},
  {"title":"問いが求める所で止める","lines":["stop-before-drifting-3"],"structure":"受賞年を確かめ、研究先へ進み、答えが見つかった所で止める。"},
  {"title":"根拠が見つからないとき","lines":["stop-before-drifting-4"],"structure":"必要な矢印がなければ文書を探し、根拠がない時に限り判断を控えることを矢印に書く。"},
  {"title":"文書を探す方法と図をたどる方法","lines":["stop-before-drifting-5","stop-before-drifting-6","stop-before-drifting-7"],"structure":"一文で足りる問いは文書へ、事実をつなぐ問いはグラフへ向ける。二つの選び方から次章の比較につなぐ。"}
]
~~~

## 参照した公開記録

- [IBMの検索を使う回答の解説](https://www.ibm.com/docs/en/watsonx/w-and-w/2.4.x?topic=solutions-retrieval-augmented-generation)。質問に関係する文の検索と、モデルに文を渡して答えを作る順序を確認した。
- [Microsoftの近傍検索の解説](https://microsoft.github.io/graphrag/query/local_search/)と[出力項目の説明](https://microsoft.github.io/graphrag/index/outputs/)。質問から近い対象や関係を探し、関係が現れる文章を合わせて使う点を確認した。二本の矢印を選ぶ手順は、この章の教材に絞った例とした。
- 第6章で作った教材の図を再利用する。答えはその図のパリ大学で、人物は受賞者と呼ぶ。教材の文書は番号で示し、原文や人物名は出さない。共同研究から先の分岐は、探索を広げた場合を説明する仮の枝として描く。
