# 第4章の絵の区切り

~~~json
[
  {
    "title": "学習したモデルで文を読む",
    "lines": [
      "title"
    ],
    "structure": "章番号と題だけを描く。"
  },
  {
    "title": "文を渡すと何が出る？",
    "lines": [
      "opening"
    ],
    "structure": "文書をモデルに渡し、人の名前と関係の組が出る流れを描く。",
    "questionHeading": true
  },
  {
    "title": "同じ名前でも動詞が違う",
    "lines": [
      "whole-sentence-1",
      "whole-sentence-2",
      "whole-sentence-3"
    ],
    "structure": "同じ人物と対象を結ぶ二本の矢印に、発見したと講演したを分けて置く。"
  },
  {
    "title": "名前の前後も読む",
    "lines": [
      "whole-sentence-4",
      "whole-sentence-5",
      "whole-sentence-6"
    ],
    "structure": "名前を含む例文を一行で示す。名前の前後まで読む動きを一つの矢印で示し、文が述べる関係につなぐ。"
  },
  {
    "title": "一つの文から三つの情報",
    "lines": [
      "write-triples-1",
      "write-triples-2",
      "write-triples-3",
      "write-triples-4",
      "write-triples-5"
    ],
    "structure": "元の文から人と対象のノードを抜き出し、動詞を矢印に置いて一つの組にする。三つの役割と手法の論文を添える。"
  },
  {
    "title": "講演は発見とは別",
    "lines": [
      "write-triples-6"
    ],
    "structure": "同じ人物と対象でも、動詞が講演したなら発見したへ進まないことを対比する。"
  },
  {
    "title": "拾う種類を先に指定する",
    "lines": [
      "choose-name-types-1",
      "choose-name-types-2",
      "choose-name-types-3",
      "choose-name-types-4"
    ],
    "structure": "人と場所の指定から、文中の二つの固有名へ対応線を引く。"
  },
  {
    "title": "種類を足すと探す語が増える",
    "lines": [
      "choose-name-types-5",
      "choose-name-types-6"
    ],
    "structure": "研究の対象を追加すると放射能も候補に入ることを一つの流れにする。種類を指定して探すモデルの論文を添える。"
  },
  {
    "title": "名前からは関係が決まらない",
    "lines": [
      "choose-name-types-7"
    ],
    "structure": "二つの拾った名前を左右に置き、関係がまだ出ていないことを示す。"
  },
  {
    "title": "欲しい結果から選ぶ",
    "lines": [
      "choose-output-1",
      "choose-output-2"
    ],
    "structure": "同じ文書から名前の一覧と関係の組に分かれる図にする。"
  },
  {
    "title": "元の文と照らし合わせる",
    "lines": [
      "choose-output-3"
    ],
    "structure": "拾った結果から元の文へ矢印を戻し、根拠を照合する。"
  },
  {
    "title": "次は出し方も言葉で伝える",
    "lines": [
      "choose-output-4",
      "choose-output-5"
    ],
    "structure": "文書と依頼を横に表し、依頼に沿った出力に進む方向を一方向で示す。"
  }
]
~~~

## 年と著者の確認

- [REBELの論文情報](https://aclanthology.org/2021.findings-emnlp.204/)。Pere-Lluís Huguet CabotとRoberto Navigli。Findings of EMNLP 2021に掲載。組を文字の列として生成する手法の根拠。
- [GLiNERの論文情報](https://aclanthology.org/2024.naacl-long.300/)。Urchade Zaratiana、Nadi Tomeh、Pierre Holat、Thierry Charnois。NAACL 2024に掲載。使うときに指定した種類の名前を探す手法の根拠。[2023年のarXiv初稿](https://arxiv.org/abs/2311.08526)と区別し、台本と紙の年は会議での発表年を使う。
- キュリーの文は第1〜3章から引き継いだ説明用の例。図は論文で報告された日本語での実行結果を示すものではない。
