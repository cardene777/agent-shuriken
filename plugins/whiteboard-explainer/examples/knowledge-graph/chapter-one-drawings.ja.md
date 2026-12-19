# 第1章 ナレッジグラフとは何か

~~~json
[
  {"title":"ナレッジグラフとは何か","lines":["title"],"structure":"章の番号と題名を下線付きで一枚に書く。"},
  {"title":"同じ人を手がかりに文書をつなぐ","lines":["opening"],"structure":"別々の文書から同じ人へ矢印を集め、その人から答えにつなぐ。","art":[
    ["docs",[],["icon","paper",145,145,112],["text","文書1",145,231,35],["icon","paper",145,365,112],["text","文書2",145,451,35]],
    ["person",[],["person","peep-curls","同じ人",650,237]],
    ["join",["docs","person"],["arrow","M218 145 Q421 146 585 216","merge"],["arrow","M218 360 Q407 348 585 267","merge"]],
    ["answer",[],["box","答え",1130,238,172,"place","answer"]],
    ["result",["person","answer"],["arrow","M718 237 H1026","straight","place"]]
  ]},
  {"title":"1903年に賞を受けた人はどこで研究した？","questionHeading":true,"lines":["1:1-3"],"structure":"問いを上に置き、原文3枚を番号順に読む。1903年とキュリー夫人が載る文書2を強調し、同じ文書に研究先が書かれていない箇所を示す。","art":[
    ["documents",[],
      ["doc","文書1","$research",680,252,1230],["doc","文書2","$award",680,417,1230,"研究先の記載なし"],["doc","文書3","$discovery",680,582,1230]]
  ]},
  {"title":"2つの名前が同じ人を指す","lines":["1:4-6"],"structure":"文書1のマリー・キュリーと文書2のキュリー夫人を左右に分け、各文書の真下にその文書の名前をつなぐ。原文に書かれていない同一人物という関係を、文書の外で示す。","art":[
    ["documents",[],["doc","文書1","$research",420,200,746,null,2],["doc","文書2","$award",1210,200,746,null,4]],
    ["names",["documents"],["box","マリー・キュリー",420,410,390,"person"],
      ["box","キュリー夫人",1210,410,340,"person"],["line","M615 410 Q830 400 1040 410","person"],
      ["text","同じ人",815,349,38,"person"]],
    ["left",["documents","names"],["line","M420 299 V373","person"]],
    ["right",["documents","names"],["line","M1210 299 V373","person"]]
  ]},
  {"title":"名前と動詞から図を作る","lines":["2:1-3"],"structure":"上段は研究の文から図へ、下段は受賞の文から図へ進む。文と図を一組にし、種類はそれぞれのノードの外に付ける。","art":[
    ["source-top",[],["quote","$research",680,100,44]],
    ["source-bottom",["research-thing"],["quote","$award",680,510,44]],
    ["marie",["source-top"],["box","マリー・キュリー",290,296,400,"person"],["introduced-label","人",290,223,34,"person"]],
    ["place",[],["box","パリ大学",1075,235,240,"place","place",{"size":37,"height":74,"pictureHeight":148,"pictureAt":[1295,245]}],["introduced-label","場所",1075,166,34,"place"]],
    ["matter",[],["box","放射能",1075,387,220,"thing"],["introduced-label","物",1075,318,34,"thing"]],
    ["research-place",["marie","place"],["arrow","M501.00 296.00 Q716.77 223.89 944.00 235.00","branch","place",["研究した場所",720,206]]],
    ["research-thing",["marie","matter"],["arrow","M501.00 296.00 Q714.11 408.17 954.00 387.00","branch","thing",["研究した",715,412]]],
    ["wife",["source-bottom"],["box","キュリー夫人",290,654,350,"person"],["introduced-label","人",290,586,34,"person"]],
    ["prize",["source-bottom"],["box","ノーベル物理学賞",1075,654,402,"award"],["introduced-label","賞",1075,586,34,"award"]],
    ["award-edge",["wife","prize"],["arrow","M478 654 H860","straight","award",["1903年に受けた",671,607]]]
  ]},
  {"title":"同じ人のノードをまとめる","lines":["2:4-6"],"structure":"上の二つの人物名をマリー・キュリーのノードにまとめ、研究先と賞を一人につなぐ。ピエール・キュリーのノードは下の別の関係に残す。","art":[
    ["names",[],["box","マリー・キュリー",240,128,420,"person",null,{"size":45,"height":90}],
      ["box","キュリー夫人",240,285,420,"person",null,{"size":45,"height":90}]],
    ["person",[],["box","マリー・キュリー",815,207,420,"person",null,{"size":45,"height":90}]],
    ["combine",["names","person"],["arrow","M462.00 119.00 Q539.89 137.95 593.00 198.00","merge","person"],["arrow","M462.00 294.00 Q539.78 275.62 593.00 216.00","merge","person"]],
    ["place",[],["box","パリ大学",1362,115,272,"place","place",{"size":45,"height":90,"pictureHeight":145}]],
    ["award",[],["box","ノーベル物理学賞",1362,322,418,"award",null,{"size":45,"height":90}]],
    ["place-link",["person","place"],["arrow","M1036.00 207.00 Q1106.30 123.65 1215.00 115.00","branch","place",["研究した場所",1014,108]]],
    ["award-link",["person","award"],["arrow","M1036.00 207.00 Q1097.82 256.37 1142.00 322.00","branch","award",["1903年に受けた",983,334]]],
    ["pierre",["names"],["box","ピエール・キュリー",240,456,448,"person",null,{"size":45,"height":90}]],
    ["radium",[],["box","ラジウム",815,456,267,"thing",null,{"size":45,"height":90}]],
    ["discovery",["pierre","radium"],["arrow","M478 456 H668","straight","thing",["発見した",578,399]]]
  ]},
  {"title":"矢印をたどって答えを探す","lines":["3:1-2"],"structure":"1903年の賞を起点に矢印を逆にたどり、マリー・キュリーから研究先へ進む。視線は左から右へそろえる。","art":[
    ["prize",[],["box","ノーベル物理学賞",220,379,402,"award","trophy"],["text","1903年の賞",220,453,35,"award"]],
    ["person",[],["box","マリー・キュリー",820,267,375,"person","person"]],
    ["place",[],["box","パリ大学",1370,405,235,"place","globe"]],
    ["reverse",["prize","person"],["arrow","M432.00 379.00 Q447.89 189.56 621.50 267.00","arc","award",["賞から逆にたどる",615,407]]],
    ["where",["person","place"],["arrow","M1018.50 267.00 Q1152.10 300.29 1241.50 405.00","arc","place",["研究した場所",1141,214]]]
  ]},
  {"title":"4つの作業が答えにつながる","lines":["4:1-3"],"structure":"名前を抜くところから図をたどるところまでを一列で追う。同じ人をまとめる作業の下には、ノードが二つのままでは進めない例を置く。","art":[
    ["extract",[],["box","名前を\n抜き出す",152,235,245,"person","search",{"size":47,"height":144}]],
    ["types",[],["box","種類を\n付ける",548,235,245,"place","tag",{"size":47,"height":144}]],
    ["merge",[],["box","同じ人を\nまとめる",944,235,245,"person","person",{"size":47,"height":144}]],
    ["read",[],["box","図から\n答える",1340,235,245,"award","graph",{"size":47,"height":144}]],
    ["a",["extract","types"],["arrow","M288 235 H412","straight"]],
    ["b",["types","merge"],["arrow","M684 235 H808","straight"]],
    ["c",["merge","read"],["arrow","M1080 235 H1204","straight"]],
    ["stalled",["merge"],["text","まとめない場合",944,377,35,"thing"],
      ["box","キュリー夫人",721,455,343,"person",null,{"size":41,"height":88}],
      ["box","マリー・キュリー",1167,455,397,"person",null,{"size":41,"height":88}],
      ["text","ノードが離れたまま",944,572,42,"thing"],
      ["line","M944 307 V357","thing"],
      ["scope","M692 508 Q703 530 749 530 H1144 Q1185 530 1196 508","thing"]]
  ]},
  {"title":"次の章では名前を抜き出す","lines":["4:4"],"structure":"同じ3枚の原文をもう一度使い、次章で文書から名前を抜き出すところに焦点を当てる。","art":[
    ["documents",[],["icon","paper",135,144,123],["icon","paper",293,144,123],["icon","paper",451,144,123],
      ["text","同じ3つの文書",293,263,39]],
    ["names",[],["box","名前を抜き出す",1020,145,345,"person","search"]],
    ["handoff",["documents","names"],["arrow","M523 145 H832","straight"]]
  ]}
]
~~~
