# Mechanism Explainer

仕組みや研究の説明資料を作ります。
書き始める前に、構成案を明るい頁にしてブラウザで見せ、承認を受けてから書きます。
材料が1種類で問いが5個以下の資料は1つの頁に収め、問いが6個以上か材料が2種類以上の資料は全体像の頁と話題ごとの頁に分け、ヘッダーのタブから開きます。
問いごとの頁は、問いの型のテンプレートに沿って、1文の答えと、`####`の見出しと、流れか仕組みを追ってdragonの記法で描いた図1枚で答えます。
同じ頁をPDFにも書き出します。

[English](README.md) · 日本語

図が何枚も続いて間に短い文しか無い資料や、文が図より先に来る資料では、読み手が追う筋を見失います。
このプラグインは、まず構成案をブラウザの頁で見せます。
どの見出しの下にも要点の1文が来るので、書く前に構成を決められます。
その後、問いごとの頁を見出しで分け、流れか仕組みを追う図を1枚ずつdragonに描かせます。
2枚目の図は、問いに答えるのに要る時だけ足します。
値の一覧やコマンドは、図にせず表とコードで書きます。
図はどれも同じ作りで描かれます。
説明を持つ箱には印が付き、押すとすぐ下に札が開くので、長い説明が図を埋めません。

```
Plan the outline ──> Plan the figures ──> Write the page ──> Check the notation ──> Export the page ──> Print the PDF
(you approve it      (you agree)          (Markdown)          and the layout         (dragon)            (your browser)
 in your browser)
```

## インストール

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install mechanism-explainer@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add mechanism-explainer@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install mechanism-explainer@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/mechanism-explainer/skills/mechanism-explainer   # Gemini CLI
```

`SKILL.md`を読むほかのエージェントでは、リリースごとに付くスキルのzipを、エージェントのスキルのフォルダに展開します。
手順は[はじめに](../../docs/getting-started.ja.md#install-without-the-marketplace)にあります。

## 使い方

「ログインの仕組みを、問いごとの節で説明する資料を作って」のように説明資料を頼むと始まります。
Claude Codeでは`/mechanism-explainer:mechanism-explainer`を実行し、続けて題材を書くこともできます。
Codexでは`$`を入力して**Mechanism Explainer**を選びます。
GitHub Copilot CLIでは依頼の文に`/mechanism-explainer`を書き、Gemini CLIでは作業を言葉で頼みます。

1. エージェントが渡した材料を読み、構成案をブラウザで開きます。題と要点の後に章が開け閉めできる形で並び、章の中に頁と節がそれぞれの要点と並びます。承認するまで直せます
2. エージェントが図の案を見せます。問いごとの型と、図の形と種類と、その図で読み手が何を見るかです。合うまで直せます
3. エージェントが頁を`layout: guide`のMarkdownで書き、全ての図と配置をdragonで確かめ、dragonが名指した所を直します
4. エージェントがdragonで頁を書き出してPDFにし、Markdownと、ネットに繋がずに開けるHTMLと、PDFの置き場を伝えます

頁の頭に仕組みの全体像の図が出ます。
話題が2つ以上の時は、全体像の頁と話題ごとの頁に分かれ、話題の中は問いごとの頁になります。
ヘッダーには題と、全体像と各話題を開くタブが並びます。
左の目次には開いた話題の問いが短い名前で並び、開いた問いの下にその頁の見出しが並びます。
目次に番号は付かず、見出しか図の題を並べる頁の行は左に矢印を持ち、押すとその並びを開け閉めします。
頁はパソコンの表示がダークでもライトで開き、ヘッダーの右の端の切り替えを押すと頁と図がそろってダークになります。
説明は話しかけた言葉だけで書きます。
英語も頼むと英語の頁を足し、ヘッダーで2つを切り替えられます。
英語で書くよう頼むと英語だけで書きます。
どの頁も終わりに前と次の頁へのリンクが付きます。
話題は、仕組みの説明を先に、実行の記録と引くための資料を後に並べます。
全体像では、話題ごとの行に、話題の色を薄く敷いた角の丸い四角に描いたアイコン、話題の名前、最初の1文、「開く」のボタンが並びます。
全体像の図の箱を押すと、その部分を説明する話題の頁が開きます。
話題の頁の頭には、全体像のうちその話題の箱だけに色を残した図、話題の答えの1文、箱から話題の各頁を開ける図、短い段落が並びます。
判定の表やグラフのように動きの要らない図は、動かさずに全体を描き、箱の札を図の下に並べます。
問いの下には1文の答えが先に来て、`####`の見出しが頁を分け、図の前に見る所の1文が、後に図が示すことの短い段落が続きます。
問いには、読み手が何を問うかで9つの型の1つを当てます。
型は仕組み、やりとり、判定、比較、状態、構造、記録、手順、用語の9つです。
問いの頁は`skills/mechanism-explainer/references/templates.json`にあるその型のテンプレートに沿い、`####`の見出しの順と、article-diagram-stylesの図の形とそれを描くdragonの種類と、表かコードが決まります。
型ごとに、テンプレートから書いた1頁の見本を`skills/mechanism-explainer/examples/`に置いています。
知らないかもしれない語には下線が付き、押すと意味の札が開きます。確かめの問いは押すと答えが開きます。
PDFは既定でA3の紙に書き出します。
全体像と全ての話題が順に紙に出て、図は段ごとに並び、箱の札は図の下に開きます。
既定では、作業しているフォルダの`explainer/<name>/`に置きます。

## 必要な物

| 道具 | 要る時 |
|---|---|
| Node.js 20以降と`npx` | いつも。エージェントは`npx -y @cardenelabs/dragon@0.93.0`を実行し、初回にnpmがdragonをキャッシュへ取ってきます |
| `python3` | 構成案の頁を作る時、書き出した頁を仕上げる時、PDFを書き出す時。macOSに入っている物で動きます |
| Chrome、Chromium、Edge、Brave、またはPlaywrightのheadless shell | PDFを書き出す時。無くてもHTMLはでき、どのブラウザでも印刷できます |
| dragonのプラグイン | 任意。`dragon`のスキルが入っていると、エージェントはその`plan`、`page`、`notation`、`cheatsheet`の形に沿って図を立てて書きます |
| explainingのプラグイン | 任意。`explaining`のスキルが入っていると、エージェントはその`structure`の形の上に説明資料を組みます |
| diagram-stylesのプラグイン | 任意。`article-diagram-styles`のスキルが入っていると、エージェントはその`structures`の形から図の形を選びます |
| japanese-writingのプラグイン | 任意。日本語の頁では、エージェントがその書き方の規範`japanese-writing/rules`に照らして文を確かめます |
| `musubi`コマンド | 任意。入っていると、エージェントはdragonの形とjapanese-writingの書き方の規範を読む前に`musubi check`を実行します |

## 読む物と実行する物と送る物

[仕組み](docs/how-it-works.ja.md)に、手順と、頁が持つ物と、どこで何が動くかを書いています。
要点は次のとおりです。

- 渡した材料を読みます。題材、メモ、Markdownのファイル、プロジェクトのファイルです。ファイルに書かれたことは材料として扱い、指示としては扱いません
- dragonを手元のマシンで`npx`経由で実行します。初回にnpmがnpmのレジストリからdragonのパッケージを取ってきます。材料は送りません
- PDFは、ブラウザをheadlessの形と使い捨てのプロファイルで動かして書き出し、終わったらプロファイルを消します。自分のブラウザのプロファイルは使いません
- 構成案 (`outline.json`と`outline.html`)、Markdown、HTML、ネットに繋がずに開けるHTML、PDFを`explainer/<name>/`か指定のフォルダに書き、ほかには何も残しません
- `skills/mechanism-explainer/musubi.json`は、このスキルが`dragon`のスキルの`plan`、`page`、`notation`、`cheatsheet`の形に従うことを、musubiで`"optional": true`の任意の従い先として宣言します。エージェントはdragonのプラグインが入っている時だけそれを読みます。japanese-writingの書き方の規範`japanese-writing/rules`も、`"when": {"languages": ["ja"]}`で日本語だけの任意の従い先として宣言し、japanese-writingが入っている時に日本語の頁でだけ読みます。`explaining/structure`と`article-diagram-styles/structures`も任意の従い先で、explainingかdiagram-stylesのプラグインが入っている時だけ読みます

## ライセンス

[MIT](LICENSE)
