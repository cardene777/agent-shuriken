# 第3章 型を決めずに拾う

説明の区切りごとに、関係が伝わる一枚の絵を描きました。

## 文書から組を集める

opening-1 opening-2

文書の束から、名前と動詞でつないだ組が出てくる一方向の流れ。

## 文の中の動詞が矢印になる

verb-triples-1 verb-triples-2 verb-triples-3 verb-triples-4

一文の二つの名前と動詞を、下の人物、物、矢印に対応させる。同じ読み方で拾った残り二つの組を、その下に並べる。

動画にする場合は、文から矢印への対応を見せたあと、下の二つの組まで移動する。

## 動詞を拾う研究とツール

verb-triples-5 verb-triples-6 verb-triples-7

提案、改良、いま試せるツールを年代順に結ぶ。バンコたちは最初の論文に添える。

## 同じ意味なのに矢印が分かれる

split-relations-1 split-relations-2

ピエール・キュリーとラジウムを、同じ意味を表す三つの別の矢印で結ぶ。

## 分かっている事実で教える

learn-from-facts-1 learn-from-facts-2 learn-from-facts-3 learn-from-facts-4 learn-from-facts-5 learn-from-facts-6

事実の表にある二つの名前で文を集め、言い回しが違っても学んだ読み方では一つの「発見した」に合流する。ミンツたちの論文は表の見出しに添える。

動画にする場合は、上の表から中央の文へ下り、文から集まる矢印を追う。

## 同じ名前でも意味の違う文がある

learn-from-facts-7 score-triples-1

名前がそろっても動詞が違えば「発見した」の例とは限らない。そこで、同じ二つの名前を結ぶ矢印に別々の判定を付ける。

## 信頼度の使い方

score-triples-2 score-triples-3 score-triples-4 score-triples-5

三つの手法を横に比べる。信頼度が高い組で学び直す循環、読み方を合わせる合流、拾い方から計算する流れを描き分ける。

動画にする場合は、左から順に三つの仕組みを見せる。

## 同じ人の名前が別々に残る

score-triples-6 score-triples-7

集まった組の中で、同じ人を指す二つの名前が別々のノードに残る。二つのノードの間に問いを置く。

## 次は文を丸ごと読む

score-triples-8

文を丸ごと読んだモデルが、名前とつながりの組を書き出す。

```json
{
  "documents": "文書",
  "triples": "集まった組",
  "person": "人",
  "relation": "つながり",
  "thing": "物",
  "marie": "マリー・キュリー",
  "alias": "キュリー夫人",
  "prize": "ノーベル物理学賞",
  "radioactivity": "放射能",
  "research": "研究した",
  "received": "受けた",
  "pierre": "ピエール・キュリー",
  "radium": "ラジウム",
  "discovered": "発見した",
  "found": "見つけた",
  "identified": "見いだした",
  "lectured": "講演した",
  "certain": "確か",
  "needsCheck": "要確認",
  "about": "について",
  "particleSubject": "は",
  "particleObject": "を",
  "period": "。",
  "banko": "バンコたち",
  "mintz": "ミンツたち",
  "factTable": "事実の表",
  "sameNames": "両方の名前で集める",
  "tryNow": "今試すなら",
  "decide": "どの矢印？",
  "learnByReading": "ウェブを読む",
  "high": "信頼度が高い組",
  "trainingAgain": "次の学びに使う",
  "combineReadings": "読み方の結果を合わせる",
  "certainty": "組ごとの信頼度",
  "rules": "拾い方の決まり",
  "calculateCertainty": "信頼度まで計算",
  "readWhole": "文を丸ごと読む",
  "writeTriples": "組を書き出す"
}
```
