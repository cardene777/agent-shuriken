# 第2章 文の型で抜き出す

~~~json
[
  {"title":"文の型で抜き出す","lines":["title"],"structure":"章の番号と題名を下線付きで一枚に書く。"},
  {"title":"文の型で名前とつながりを拾う","lines":["opening"],"structure":"文書を文の型に当てはめ、名前とつながりを拾うまでを左から右へ並べる。","art":[
    ["source",[],["stack",150,232,0.76,3],["text","文書",150,320,38]],
    ["pattern",[],["box","文の型",620,228,222,"ink",null,{"size":37,"height":74,"pictureKind":"sentence-pattern","pictureHeight":100}]],
    ["result",[],["box","名前とつながり",1120,228,337,"thing","graph"]],
    ["read",["source","pattern"],["arrow","M280 227 H495","straight"]],
    ["extract",["pattern","result"],["arrow","M745 227 H937","straight","thing"]]
  ]},
  {"title":"人が読める量を超えたら","lines":["1:1-2"],"structure":"三枚を手で読む例から、一万の山をコンピューターに渡す例へ進む。まだ名前とつながりを見分けられないことを、コンピューターの疑問符で示す。","art":[
    ["small",[],["icon","paper",132,180,95],["icon","paper",249,180,95],["icon","paper",366,180,95],
      ["text","少ないときは人が読む",249,292,41]],
    ["large",[],["stack",720,200,0.93,5],["text","1万の文書",720,337,51]],
    ["reader",[],["robot",1190,197,"question",0.85],["text","名前とつながりはどこ？",1190,375,38]],
    ["more",["small","large"],["arrow","M429 184 H562","straight"]],
    ["delegate",["large","reader"],["arrow","M869 195 H1048","straight"]]
  ]},
  {"title":"例文の言葉を型に当てはめる","lines":["1:3-4"],"structure":"文書1の原文を書いてから、人、場所、物を色で指し示す。原文の該当語から下の型の空欄へ、互いに交わらない線を結ぶ。","art":[
    ["example",[],["doc","文書1","$research",688,168,1330]],
    ["slots",[],["box","人",400,435,160,"person"],["text","は",522,435,36],["box","場所",650,435,170,"place"],
      ["text","で",784,435,36],["box","物",914,435,155,"thing"],["text","を研究した",1120,435,39]],
    ["person",["example","slots"],["arrow","M418 251 Q414 320 400 384","arc","person"]],
    ["place",["example","slots"],["arrow","M670 251 Q662 315 650 384","straight","place"]],
    ["thing",["example","slots"],["arrow","M832 251 Q842 316 914 384","arc","thing"]],
    ["type",["slots"],["introduced-label","文の型",738,521,39,"award"]]
  ]},
  {"title":"空欄に入った語を図にする","lines":["2:1-2"],"structure":"文書1に型を当てて名前を拾う。三つのノードを描いてから、マリー・キュリーからパリ大学と放射能にそれぞれ矢印を引く。","art":[
    ["source",[],["doc","文書1","$research",686,149,1330]],
    ["person",["source"],["box","マリー・キュリー",300,411,394,"person","person"]],
    ["place",[],["box","パリ大学",1070,341,257,"place"]],
    ["thing",[],["box","放射能",1070,548,223,"thing"]],
    ["place-edge",["person","place"],["arrow","M508.00 411.00 Q712.39 334.56 930.50 341.00","branch","place",["研究した場所",698,299]]],
    ["thing-edge",["person","thing"],["arrow","M508.00 411.00 Q734.89 456.59 947.50 548.00","branch","thing",["研究した",727,526]]]
  ]},
  {"title":"「発見した」に合う型","lines":["2:3-4"],"structure":"原文の「発見した」を示し、「研究した」の型には×を添える。下に「発見した」の型と拾った組を並べる。","art":[
    ["source",[],["doc","文書3","$discovery",695,108,1315]],
    ["mismatch",["source"],["cross",230,263,22],["box","研究した",423,263,240,"thing"],
      ["text","の型では拾えない",731,263,40,"thing"],
      ["line","M246 279 H303","thing"]],
    ["pattern",["mismatch"],["box","人",288,410,154,"person"],["text","は",418,410,36],["box","物",548,410,154,"thing"],
      ["text","を発見した",751,410,39],
      ["scope","M199 455 Q212 469 246 469 H819 Q846 469 860 455","thing"]],
    ["pair-person",["pattern"],["box","ピエール・キュリー",400,550,445,"person"]],
    ["pair-object",[],["box","ラジウム",1080,550,221,"thing"]],
    ["read-out",["pair-person","pair-object"],["arrow","M637 550 H956","straight","thing",["発見した",791,501]]]
  ]},
  {"title":"文の型を提案した研究と試す道具","lines":["2:5"],"structure":"ハーストの論文を提案者の横に添え、論文は分類を拾う研究として示す。spaCyは現在型を試せる道具として別に添える。","art":[
    ["author",[],["person","peep-curls","ハースト",175,239]],
    ["proposal",[],["paper","下位語を集める",1992,487,245,350]],
    ["author-paper",["author","proposal"],["line","M226 250 Q270 243 312 244"]],
    ["tool",["method-tool"],["icon","tool",956,149,105],["text-left","spaCy",887,244,48]],
    ["try",["tool"],["text-left","型を試せる道具",887,305,37]],
    ["method-tool",["proposal","tool"],["arrow","M674 245 H875","straight","ink",["今試すなら",775,200]]]
  ]},
  {"title":"分かっている組で別の文を探す","lines":["3:1-3"],"structure":"ピエール・キュリーとラジウムの分かっている組を起点にする。両方の名で別の文書を探し、見つかった一文を下に置く。","art":[
    ["manual",["known"],["illustration","sentence-pattern",1083,192,68],["text","手で型を足すのは大変",1083,265,32,"ink"]],
    ["known",[],["box","ピエール・キュリー",413,89,443,"person"],["box","ラジウム",969,89,245,"thing"],
      ["line","M634.5 89 Q753 84 846.5 89","thing"],["text","発見した",748,42,37,"thing"]],
    ["example",[],["doc","別の文書","$found",660,455,1265]],
    ["search",["known","example"],["arrow","M660 88 V375","straight"],["icon","search",456,208,76],
      ["text","両方の名前で探す",456,281,39]]
  ]},
  {"title":"新しい型でもう1つの組を拾う","lines":["3:4-5"],"structure":"「見つけた」が残る位置をそろえて、元の文、新しい型、別の文を上から順に示す。別の文に入った二つの名前を下の組に結ぶ。","art":[
    ["top",[],["quote","$found",670,112,40]],
    ["pattern",["top"],["box","人",384,240,154,"person"],["text","は",561,240,36],["box","物",738,240,154,"thing"],
      ["text","を見つけた",936,240,39],["line","M384 134 V203","person"],["line","M738 134 V203","thing"]],
    ["new-source",["pattern"],["quote","$polonium",670,367,40],["text","別の例文",273,314,32,"thing"]],
    ["pair-person",[],["box","マリー・キュリー",306,547,390,"person"]],
    ["pair-object",[],["box","ポロニウム",807,547,263,"thing","thing",{"size":37,"height":74,"pictureHeight":130,"pictureAt":[1025,547]}]],
    ["left",["new-source","pair-person"],["line","M306 390 V510","person"]],
    ["right",["new-source","pair-object"],["line","M807 390 V510","thing"]],
    ["relation",["pair-person","pair-object"],["arrow","M515 547 H662","straight","thing",["見つけた",588,492]]]
  ]},
  {"title":"組から型を作って次の組を拾う","lines":["3:6"],"structure":"組から型、型から新しい組という二つの矢印で繰り返しを表す。繰り返しを使った論文を下に年代順に添える。","art":[
    ["known",[],["box","組",352,196,200,"person"]],
    ["pattern",[],["box","型",949,196,200,"thing",null,{"size":37,"height":74,"pictureKind":"sentence-pattern","pictureHeight":100}]],
    ["discover",["known","pattern"],["arrow","M463 187 Q650.5 40 838 187","arc","thing",["型を作る",650,68]]],
    ["again",["known","pattern"],["arrow","M838 205 Q650.5 351 463 205","return","person",["組を拾う",651,328]]],
    ["dipre",[],["paper","DIPRE",1998,411,498,270],["text","ブリン",411,612,37]],
    ["snowball",[],["paper","Snowball",2000,896,498,300],["text","アギッチェインとグラバーノ",896,612,36]],
    ["source-rule",["again","dipre","snowball"],["line","M309 425 Q325 384 420 383 H605 Q638 383 651 362 Q664 383 696 383 H886 Q987 383 1015 431","award"]]
  ]},
  {"title":"間違った組が増えるしくみ","lines":["3:7"],"structure":"誤った型から出た組が、次に二つになるところを上から順に示す。矢印はそれぞれの組へ独立して伸ばす。","art":[
    ["wrong",[],["box","誤った型",650,105,270,"ink"],["cross",837,105,22]],
    ["first",[],["box","最初の誤った組",650,336,310,"thing"]],
    ["first-link",["wrong","first"],["arrow","M650 156 V283","straight"]],
    ["left",[],["box","別の誤った組",375,594,310,"thing"]],
    ["right",[],["box","さらに別の組",925,594,310,"thing"]],
    ["grow-left",["first","left"],["arrow","M650.00 384.00 Q518.59 475.34 375.00 546.00","branch"]],
    ["grow-right",["first","right"],["arrow","M650.00 384.00 Q781.41 475.34 925.00 546.00","branch"]]
  ]},
  {"title":"受賞を表す文の型","lines":["4:1"],"structure":"文書2でキュリー夫人、1903年、ノーベル物理学賞を色分けし、人、年、賞の空欄に対応させる。","art":[
    ["source",[],["doc","文書2","$award",685,167,1320]],
    ["slots",[],["box","人",330,454,156,"person"],["text","は",449,454,37],
      ["box","年",562,454,156,"year"],["text","に",698,454,37],
      ["box","賞",833,454,156,"award"],["text","を受けた",1018,454,37]],
    ["person",["source","slots"],["arrow","M356 250 Q351 330 330 403","arc","person"]],
    ["time",["source","slots"],["arrow","M559 250 Q562 322 562 403","straight","year"]],
    ["award",["source","slots"],["arrow","M798 250 Q807 327 833 403","straight","award"]]
  ]},
  {"title":"別々に残る同じ人の名前","lines":["4:2-3"],"structure":"上の研究と下の受賞には別々の人物名が残り、発見の組も別にある。同じ人かどうかはノードの間に疑問を置き、判定を後の章に残す。","art":[
    ["marie",[],["box","マリー・キュリー",271,173,384,"person"]],
    ["paris",[],["box","パリ大学",1006,110,245,"place","place",{"size":37,"height":74,"pictureHeight":135}]],
    ["matter",[],["box","放射能",1006,237,215,"thing"]],
    ["meet-place",["marie","paris"],["arrow","M474.00 173.00 Q666.69 100.02 872.50 110.00","branch","place",["研究した場所",676,82]]],
    ["meet-thing",["marie","matter"],["arrow","M474.00 173.00 Q674.33 246.51 887.50 237.00","branch","thing",["研究した",677,258]]],
    ["wife",[],["box","キュリー夫人",271,418,351,"person"]],
    ["question",["marie","wife"],["dashed-line","M271 209 V381","thing"],["text","＝？",361,298,51,"thing"],
      ["text","後の章で解く",550,298,34]],
    ["prize",[],["box","ノーベル物理学賞",1006,418,401,"award"]],
    ["award",["wife","prize"],["arrow","M461 418 H791","straight","award",["1903年に受けた",628,370]]],
    ["pierre",["wife"],["box","ピエール・キュリー",271,566,436,"person"]],
    ["radium",[],["box","ラジウム",1006,566,224,"thing"]],
    ["discovery",["pierre","radium"],["arrow","M505 566 H880","straight","thing",["発見した",677,518]]]
  ]},
  {"title":"型にない言い回しは拾えない","lines":["4:4"],"structure":"見つけた型と、型に無い「見いだした」の文を上下で比べる。合わない動詞に×を添え、言い回しを決めずに拾う方法へつなぐ。","art":[
    ["sentence",[],["quote","$identified",665,123,41],["icon","paper",117,123,122]],
    ["different",["sentence"],["line","M880 147 V292","thing"],["cross",936,219,27]],
    ["pattern",["different"],["box","人",362,315,156,"person"],["text","は",490,315,37],
      ["box","物",621,315,157,"thing"],["text","を見つけた",879,315,42],
      ["scope","M265 365 Q277 387 319 387 H939 Q975 387 994 365","thing"]],
    ["next",["pattern"],["text","次は型を決めずに拾う",710,472,37,"thing"]]
  ]}
]
~~~
