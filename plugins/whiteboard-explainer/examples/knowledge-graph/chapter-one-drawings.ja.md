# 第1章 ナレッジグラフとは何か

~~~json
[
  {"title":"ナレッジグラフとは何か","lines":["title"],"structure":"章の番号と題名を下線付きで一枚に書く。"},
  {"title":"離れた文書を同じ人でつなぐ","lines":["opening"],"structure":"別々の文書から同じ人へ矢印を集め、その人から答えにつなぐ。","art":[
    ["docs",[],["icon","paper",145,145,112],["text","文書1",145,220,35],["icon","paper",145,365,112],["text","文書2",145,440,35]],
    ["person",[],["person","peep-curls","同じ人",650,237]],
    ["join",["docs","person"],["arrow","M218 145 Q421 146 553 216","merge"],["arrow","M218 360 Q407 348 553 267","merge"]],
    ["answer",[],["box","答え",1130,238,172,"place","answer"]],
    ["result",["person","answer"],["arrow","M750 237 H1026","straight","place"]]
  ]},
  {"title":"1903年を手がかりに文書を読む","lines":["1:1-3"],"structure":"問いを上に置き、原文3枚を番号順に読む。1903年とキュリー夫人が載る文書2を強調し、同じ文書に研究先が書かれていない箇所を示す。","art":[
    ["documents",[],["text","1903年に賞を受けた人は、どこで研究した？",680,104,45],
      ["doc","文書1","$research",680,252,1230],["doc","文書2","$award",680,417,1230],["doc","文書3","$discovery",680,582,1230]],
    ["missing",["documents"],["text","研究先の記載なし",1080,383,32,"thing"]]
  ]},
  {"title":"二つの名前が同じ人を指す","lines":["1:4-6"],"structure":"文書1のマリー・キュリーと文書2のキュリー夫人を上下に対応させる。原文に書かれていない同一人物という関係を、文書の外で示す。","art":[
    ["documents",[],["doc","文書1","$research",680,131,1200],["doc","文書2","$award",680,300,1200]],
    ["names",["documents"],["box","マリー・キュリー",365,495,390,"person"],
      ["box","キュリー夫人",1005,495,340,"person"],["line","M573 495 Q675 489 822 495","person"],
      ["text","同じ人",687,444,38,"person"]],
    ["left",["documents","names"],["line","M365 378 V448","person"]],
    ["right",["documents","names"],["line","M1005 378 V448","person"]]
  ]},
  {"title":"文書の名前と動詞を図にする","lines":["2:1-3"],"structure":"上の例文から種類の付いた箱と矢印を描く。下の文書も同じように図にし、二人分の箱が離れている状態を見せる。","art":[
    ["source-top",[],["quote","$research",680,114,40]],
    ["source-bottom",["research-thing"],["quote","$award",680,427,40]],
    ["marie",["source-top"],["box","マリー・キュリー",290,253,392,"person"],["text","人",290,192,32,"person"]],
    ["place",[],["box","パリ大学",1075,216,240,"place"],["text","場所",1075,154,32,"place"]],
    ["matter",[],["box","放射能",1075,325,220,"thing"],["text","物",1075,380,32,"thing"]],
    ["research-place",["marie","place"],["arrow","M498 240 Q663 215 940 216","branch","place",["研究した場所",720,183]]],
    ["research-thing",["marie","matter"],["arrow","M498 269 Q668 329 952 325","branch","thing",["研究した",712,355]]],
    ["wife",["source-bottom"],["box","キュリー夫人",290,575,350,"person"],["text","人",290,514,32,"person"]],
    ["prize",["source-bottom"],["box","ノーベル物理学賞",1075,575,402,"award"],["text","賞",1075,514,32,"award"]],
    ["award-edge",["wife","prize"],["arrow","M478 575 H860","straight","award",["1903年に受けた",671,526]]]
  ]},
  {"title":"同じ人の箱だけをまとめる","lines":["2:4-6"],"structure":"上の二つの人物名をマリー・キュリーの箱にまとめ、研究先と賞を一人につなぐ。ピエール・キュリーの箱は下の別の関係に残す。","art":[
    ["names",[],["box","マリー・キュリー",160,135,388,"person"],["box","キュリー夫人",160,273,346,"person"]],
    ["person",[],["box","マリー・キュリー",740,203,388,"person"]],
    ["combine",["names","person"],["arrow","M366 134 Q478 134 534 184","merge","person"],["arrow","M345 273 Q464 270 534 223","merge","person"]],
    ["place",[],["box","パリ大学",1340,125,244,"place"]],
    ["award",[],["box","ノーベル物理学賞",1340,312,406,"award"]],
    ["place-link",["person","place"],["arrow","M947 183 Q1055 125 1204 125","branch","place",["研究した場所",1020,102]]],
    ["award-link",["person","award"],["arrow","M947 222 Q1060 260 1124 312","branch","award",["1903年に受けた",968,344]]],
    ["pierre",[],["box","ピエール・キュリー",160,440,426,"person"]],
    ["radium",[],["box","ラジウム",740,440,232,"thing"]],
    ["different-person",["names","pierre"],["cross",161,356,19]],
    ["discovery",["pierre","radium"],["arrow","M386 440 H609","straight","thing",["発見した",538,394]]]
  ]},
  {"title":"図をたどってパリ大学に着く","lines":["3:1-2"],"structure":"1903年の賞を起点に矢印を逆にたどり、マリー・キュリーから研究先へ進む。視線は左から右へそろえる。","art":[
    ["prize",[],["box","ノーベル物理学賞",220,379,402,"award","trophy"],["text","1903年の賞",220,453,35,"award"]],
    ["person",[],["box","マリー・キュリー",820,267,375,"person","person"]],
    ["place",[],["box","パリ大学",1370,405,235,"place","globe"]],
    ["reverse",["prize","person"],["arrow","M434 365 Q517 352 620 282","arc","award",["逆にたどる",534,389]]],
    ["where",["person","place"],["arrow","M1021 283 Q1124 296 1239 388","arc","place",["研究した場所",1141,214]]]
  ]},
  {"title":"四つの作業が答えにつながる","lines":["4:1-3"],"structure":"名前を抜くところから図をたどるところまでを一列で追う。同じ人をまとめる作業の下には、箱が二つのままでは進めない例を置く。","art":[
    ["extract",[],["box","名前を抜き出す",190,260,294,"person","search"]],
    ["types",[],["box","種類を付ける",625,260,260,"place","tag"]],
    ["merge",[],["box","同じ人をまとめる",1095,260,348,"person","person"]],
    ["read",[],["box","図をたどる",1575,260,250,"award","graph"]],
    ["a",["extract","types"],["arrow","M352 260 H481","straight"]],
    ["b",["types","merge"],["arrow","M773 260 H907","straight"]],
    ["c",["merge","read"],["arrow","M1283 260 H1436","straight"]],
    ["stalled",["merge"],["box","キュリー夫人",835,405,304,"person"],["box","マリー・キュリー",1292,405,375,"person"],
      ["cross",1039,405,22],["text","箱が離れたまま",1047,501,37,"thing"]]
  ]},
  {"title":"同じ文書から名前を抜き出す","lines":["4:4"],"structure":"同じ3枚の原文をもう一度使い、次章で文書から名前を抜き出すところに焦点を当てる。","art":[
    ["documents",[],["icon","paper",135,144,123],["icon","paper",293,144,123],["icon","paper",451,144,123],
      ["text","同じ三つの文書",293,263,39]],
    ["names",[],["box","名前を抜き出す",1020,145,345,"person","search"]],
    ["handoff",["documents","names"],["arrow","M537 145 H832","straight"]]
  ]}
]
~~~
