# 第1章と第2章のマーカー

図の語がその場で読まれるときは、発話の該当箇所に合わせて色を引く。語を読まずに文書やノードをまとめて指すときは、下記の句のうち、その音声にあるものに合わせる。

~~~json
{
  "1": ["1903年", "キュリー夫人", "この文書", "パリ大学", "同じ人", "名前を抜き出して", "ノードどうしを矢印で結びます", "種類を付けます"],
  "2": ["言い回しに目を付けます", "1つ目の文書", "人と場所と物", "マリー・キュリー、パリ大学、放射能", "研究した", "3つ目の文書", "発見した", "ピエール・キュリーとラジウム"],
  "split-answer-caption-1": {
    "documents-0-": "3つの文書",
    "documents-2-": "答えを探します"
  },
  "split-answer-caption-2": {"documents-1-": "賞を受けた"},
  "forced": {
    "split-answer-caption-5": {
      "documents-1-quote-0": "マリー・キュリー",
      "documents-1-": "3つの文書"
    },
    "bootstrap-patterns-caption-4": {
      "top-0-": "誰々は、何々を見つけた"
    }
  },
  "deferred": {
    "read-by-pattern-caption-3": [{"prefix": "example-0-", "cue": "read-by-pattern-caption-3-part-2"}],
    "where-patterns-stop-caption-1": [{"prefix": "source-0-", "cue": "where-patterns-stop-caption-1-part-2"}],
    "split-answer-caption-1": [{"prefix": "documents-1-", "cue": "split-answer-caption-2"}]
  }
}
~~~
