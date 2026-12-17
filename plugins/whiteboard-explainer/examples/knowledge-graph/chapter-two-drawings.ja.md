# 第2章 文の型で抜き出す

~~~json
[
  {"title":"文の型で抜き出す","lines":["title"],"structure":"章の番号と題名を下線付きで一枚に書く。"},
  {"title":"文の形から名前とつながりを拾う","lines":["opening"],"structure":"文書を文の型に当てはめ、名前とつながりを拾うまでを左から右へ並べる。","art":[
    ["source",[],["stack",150,232,0.76,3],["text","文書",150,320,38]],
    ["pattern",[],["box","文の型",620,228,222,"ink","tag"]],
    ["result",[],["box","名前とつながり",1120,228,337,"thing","graph"]],
    ["read",["source","pattern"],["arrow","M280 227 H495","straight"]],
    ["extract",["pattern","result"],["arrow","M745 227 H937","straight","thing"]]
  ]},
  {"title":"三つの文書から一万の文書へ","lines":["1:1-2"],"structure":"三枚を手で読む例から、一万の山をコンピューターに渡す例へ進む。まだ名前とつながりを見分けられないことを、コンピューターの疑問符で示す。","art":[
    ["small",[],["icon","paper",132,180,95],["icon","paper",249,180,95],["icon","paper",366,180,95],
      ["text","人が読む",249,292,41]],
    ["large",[],["stack",720,200,0.93,5],["text","1万",720,337,51]],
    ["reader",[],["robot",1190,197,"question",0.85],["text","名前？　つながり？",1190,375,38]],
    ["more",["small","large"],["arrow","M429 184 H562","straight"]],
    ["delegate",["large","reader"],["arrow","M869 195 H1048","straight"]]
  ]},
  {"title":"言い回しに文の型を当てる","lines":["1:3-4"],"structure":"文書1の原文を書いてから、人、場所、物を色で指し示す。原文の該当語から下の型の空欄へ、互いに交わらない線を結ぶ。","art":[
    ["example",[],["doc","文書1","$research",688,168,1330]],
    ["slots",[],["box","人",400,435,160,"person"],["text","は",522,435,36],["box","場所",650,435,170,"place"],
      ["text","で",784,435,36],["box","物",914,435,155,"thing"],["text","を研究した",1120,435,39]],
    ["person",["example","slots"],["arrow","M418 251 Q414 320 400 384","arc","person"]],
    ["place",["example","slots"],["arrow","M670 251 Q662 315 650 384","straight","place"]],
    ["thing",["example","slots"],["arrow","M832 251 Q842 316 914 384","arc","thing"]],
    ["type",["slots"],["text","文の型",738,548,41,"award"],["line","M340 490 Q390 510 738 510 Q1075 510 1182 490","award"]]
  ]},
  {"title":"空欄に入った語を図にする","lines":["2:1-2"],"structure":"文書1に型を当てて名前を拾う。三つの箱を書き終えてから、マリー・キュリーからパリ大学と放射能にそれぞれ矢印を引く。","art":[
    ["source",[],["doc","文書1","$research",686,149,1330]],
    ["person",["source"],["box","マリー・キュリー",300,411,394,"person","person"]],
    ["place",[],["box","パリ大学",1070,341,257,"place"]],
    ["thing",[],["box","放射能",1070,548,223,"thing"]],
    ["place-edge",["person","place"],["arrow","M511 394 Q710 341 928 341","branch","place",["研究した場所",698,299]]],
    ["thing-edge",["person","thing"],["arrow","M511 431 Q725 437 944 548","branch","thing",["研究した",727,526]]]
  ]},
  {"title":"発見した文には発見の型を足す","lines":["2:3-4"],"structure":"同じ原文を上に置き、研究した型との不一致と、発見した型で拾える組を上下に比べる。赤い×は違う動詞の比較だけに添える。","art":[
    ["source",[],["doc","文書3","$discovery",695,108,1315]],
    ["mismatch",["source"],["box","研究した",560,267,240,"thing"],["text","発見した",870,267,38,"thing"],
      ["line","M694 267 H779","thing"],["cross",735,267,21]],
    ["pattern",["mismatch"],["box","人",288,410,154,"person"],["text","は",418,410,36],["box","物",548,410,154,"thing"],
      ["text","を発見した",751,410,39]],
    ["pair-person",["pattern"],["box","ピエール・キュリー",400,550,445,"person"]],
    ["pair-object",[],["box","ラジウム",1080,550,221,"thing"]],
    ["read-out",["pair-person","pair-object"],["arrow","M637 550 H956","straight","thing",["発見した",791,501]]]
  ]},
  {"title":"文の型の提案と試すツール","lines":["2:5"],"structure":"ハーストの論文を提案者の横に添え、紙からspaCyへ矢印を引いて型を自分で試せることを示す。","art":[
    ["author",[],["person","peep-curls","ハースト",175,239]],
    ["proposal",[],["paper","下位語",1992,572,245,350]],
    ["author-paper",["author","proposal"],["line","M264 250 Q320 243 386 244"]],
    ["tool",[],["box","spaCy",1170,245,286,"ink","tool"]],
    ["try",["proposal","tool"],["arrow","M762 246 H1013","straight","ink",["自分の型を試す",887,193]]]
  ]},
  {"title":"分かっている組で別の文を探す","lines":["3:1-3"],"structure":"ピエール・キュリーとラジウムの分かっている組を起点にする。両方の名で別の文書を探し、見つかった一文を下に置く。","art":[
    ["search",[],["icon","search",660,325,100]],
    ["known",[],["box","ピエール・キュリー",413,89,443,"person"],["box","ラジウム",969,89,245,"thing"],
      ["line","M650 89 Q753 84 833 89","thing"],["text","発見した",748,42,37,"thing"]],
    ["down",["known","search"],["arrow","M660 132 V263","straight","ink",["両方の名前で探す",433,216]]],
    ["example",["search"],["doc","別の文書","$found",660,491,1265]],
    ["result",["search","example"],["line","M660 382 V413"]]
  ]},
  {"title":"新しい型でもう一つの組を拾う","lines":["3:4-5"],"structure":"「見つけた」が残る位置をそろえて、元の文、新しい型、別の文を上から順に示す。別の文に入った二つの名前を下の組に結ぶ。","art":[
    ["top",[],["quote","$found",670,112,40]],
    ["pattern",["top"],["box","人",306,240,154,"person"],["text","は",453,240,36],["box","物",610,240,154,"thing"],
      ["text","を見つけた",836,240,39],["line","M306 143 V193","person"],["line","M610 143 V193","thing"]],
    ["new-source",["pattern"],["quote","$polonium",670,367,40]],
    ["pair-person",[],["box","マリー・キュリー",355,546,390,"person"]],
    ["pair-object",[],["box","ポロニウム",1024,546,263,"thing"]],
    ["left",["new-source","pair-person"],["line","M355 402 V498","person"]],
    ["right",["new-source","pair-object"],["line","M812 402 Q956 439 1024 498","thing"]],
    ["relation",["pair-person","pair-object"],["arrow","M564 546 H879","straight","thing",["見つけた",724,496]]]
  ]},
  {"title":"組と型を繰り返し増やす","lines":["3:6"],"structure":"組から型、型から新しい組という二つの矢印で繰り返しを表す。繰り返しを使った論文を下に年代順に添える。","art":[
    ["known",[],["box","組",352,196,200,"person","person"]],
    ["pattern",[],["box","型",949,196,200,"thing","tag"]],
    ["discover",["known","pattern"],["arrow","M467 177 Q654 50 834 177","arc","thing",["型を作る",650,68]]],
    ["again",["known","pattern"],["arrow","M834 215 Q651 342 467 215","return","person",["組を拾う",651,328]]],
    ["dipre",[],["paper","DIPRE",1998,411,498,270],["text","ブリン",411,612,37]],
    ["snowball",[],["paper","Snowball",2000,896,498,300],["text","アギッチェインとグラバーノ",896,612,36]],
    ["source-rule",["again","dipre","snowball"],["line","M295 406 Q315 384 420 383 H605 Q638 383 651 362 Q664 383 696 383 H886 Q987 383 1028 406","award"]]
  ]},
  {"title":"間違った型でも組が増えてしまう","lines":["3:7"],"structure":"誤った型から出た組が、次に二つになるところを上から順に示す。矢印はそれぞれの組へ独立して伸ばす。","art":[
    ["wrong",[],["box","人 と 物",650,105,270,"ink"],["cross",837,105,22]],
    ["first",[],["box","間違った組",650,336,280,"thing"]],
    ["first-link",["wrong","first"],["arrow","M650 156 V283","straight"]],
    ["left",[],["box","間違った組",375,594,280,"thing"]],
    ["right",[],["box","間違った組",925,594,280,"thing"]],
    ["grow-left",["first","left"],["arrow","M601 386 Q540 467 404 543","branch"]],
    ["grow-right",["first","right"],["arrow","M699 386 Q760 467 896 543","branch"]]
  ]},
  {"title":"受賞した文の型も足す","lines":["4:1"],"structure":"文書2でキュリー夫人、1903年、ノーベル物理学賞を色分けし、人、年、賞の空欄に対応させる。","art":[
    ["source",[],["doc","文書2","$award",685,167,1320]],
    ["slots",[],["box","人",330,454,156,"person"],["text","は",449,454,37],
      ["box","年",562,454,156,"year"],["text","に",698,454,37],
      ["box","賞",833,454,156,"award"],["text","を受けた",1065,454,37]],
    ["person",["source","slots"],["arrow","M356 250 Q351 330 330 403","arc","person"]],
    ["time",["source","slots"],["arrow","M559 250 Q562 322 562 403","straight","year"]],
    ["award",["source","slots"],["arrow","M798 250 Q807 327 833 403","straight","award"]]
  ]},
  {"title":"二つの名前の箱が別のまま残る","lines":["4:2-3"],"structure":"上の研究と下の受賞には別々の人物名が残り、発見の組も別にある。同じ人かどうかは箱の間に疑問を置き、判定を後の章に残す。","art":[
    ["marie",[],["box","マリー・キュリー",271,173,384,"person"]],
    ["paris",[],["box","パリ大学",1006,110,245,"place"]],
    ["matter",[],["box","放射能",1006,237,215,"thing"]],
    ["meet-place",["marie","paris"],["arrow","M477 159 Q649 110 869 110","branch","place",["研究した場所",676,82]]],
    ["meet-thing",["marie","matter"],["arrow","M477 191 Q676 237 883 237","branch","thing",["研究した",677,258]]],
    ["wife",[],["box","キュリー夫人",271,418,351,"person"]],
    ["question",["marie","wife"],["line","M271 222 v32 M271 339 v29","person"],["text","＝？",271,296,51,"person"],
      ["text","後の章で解く",484,296,34]],
    ["prize",[],["box","ノーベル物理学賞",1006,418,401,"award"]],
    ["award",["wife","prize"],["arrow","M461 418 H791","straight","award",["1903年に受けた",628,370]]],
    ["pierre",["wife"],["box","ピエール・キュリー",271,566,436,"person"]],
    ["radium",[],["box","ラジウム",1006,566,224,"thing"]],
    ["discovery",["pierre","radium"],["arrow","M505 566 H880","straight","thing",["発見した",677,518]]]
  ]},
  {"title":"型に無い言い回しは拾えない","lines":["4:4"],"structure":"見つけた型と、型に無い「見いだした」の文を上下で比べる。合わない動詞に×を添え、言い回しを決めずに拾う方法へつなぐ。","art":[
    ["sentence",[],["quote","$identified",665,123,41]],
    ["different",["sentence"],["cross",880,245,27],["line","M880 163 V204","thing"],["line","M880 283 V326","thing"]],
    ["pattern",["different"],["box","人",362,385,156,"person"],["text","は",490,385,37],
      ["box","物",621,385,157,"thing"],["text","を見つけた",879,385,42]],
    ["next",["pattern"],["text","次の章　型を決めずに拾う",710,497,41,"award"],
      ["line","M540 539 Q710 548 880 539","award"]]
  ]}
]
~~~
