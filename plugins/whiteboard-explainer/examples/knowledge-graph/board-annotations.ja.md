# 注記と読み上げの対応

図の部品を先に描き、ナレーションが後から説明するラベルや注記は、その箇所の読み上げに合わせて書く。
一度に紹介する種類のラベルは、参照先をすべて描いてから読み順で書く。

~~~json
{
  "1": [
    {"part":2,"ink":["documents/=documents-1-note","documents/=documents-1-note-leader"],"about":["documents/documents-1"],"cue":"split-answer-caption-3","phrase":"この文書には書かれていません"},
    {"part":4,"ink":["marie/marie-1","place/place-1","matter/matter-1","wife/wife-1","prize/prize-1"],"about":["marie/marie-0","place/place-0","matter/matter-0","wife/wife-0","prize/prize-0"],"cue":"documents-to-graph-caption-3","phrase":"人、場所、賞などの種類を付けます","introduction":true},
    {"part":6,"ink":"prize/prize-1","about":["prize/prize-0"],"cue":"graph-answers-across-documents-caption-1","phrase":"1903年の賞"},
    {"part":7,"ink":"stalled/stalled-3","about":["stalled/stalled-1","stalled/stalled-2"],"cue":"four-stages-caption-2","phrase":"離れたままで"}
  ],
  "2": [
    {"part":2,"ink":"reader/reader-1","about":["reader/reader-0"],"cue":"read-by-pattern-caption-2-part-2","phrase":"どこが名前でどこがつながりなのかを知りません"},
    {"part":3,"ink":"type","about":["slots"],"cue":"read-by-pattern-caption-4","phrase":"文の型","introduction":true},
    {"part":5,"ink":"mismatch/mismatch-2","about":["source","mismatch/mismatch-1"],"cue":"fill-the-pattern-caption-3","phrase":"何も拾えません"},
    {"part":12,"ink":"question/question-2","about":["marie","wife","question/question-0","question/question-1"],"cue":"where-patterns-stop-caption-3-part-2","phrase":"後の章で解きます"}
  ],
  "3": [
    {"part":2,"ink":["pierre/pierre-name","radium/radium-name","discover"],"about":["pierre/pierre","radium/radium"],"cue":"verb-triples-3","phrase":"3つが1組になります","introduction":true},
    {"part":4,"ink":"prompt/=ambiguous-prompt","about":["question","radium","identify"],"cue":"split-relations-2","phrase":"どの矢印をたどればよいか","introduction":true},
    {"part":5,"ink":"source-tag","about":["fact-table","result"],"cue":"learn-from-facts-6","phrase":"2009年にミンツたちが"},
    {"part":8,"ink":["marie/marie-name","alias/alias-name","question"],"about":["marie/=marie","alias/=alias"],"cue":"score-triples-7","phrase":"キュリー夫人とマリー・キュリー","introduction":true}
  ]
}
~~~
