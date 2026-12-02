# Skill Usageの仕組み

[English](how-it-works.md) · 日本語

この頁では、Skill Usageが読むファイル、数える記録、集計の計算方法と、スキルの選び方の測定が1回の実行をどう判定するかを説明します。
集計は`skills/skill-usage/scripts/skill_usage.sh`がBash、`jq`、`date`で行います。
スキルの選び方の測定は`skills/skill-usage/scripts/skill_selection.py`がPython 3の標準ライブラリ、Claude Code、`git`で行います。

## 読むファイル

スクリプトは1つのログのフォルダを選び、回されたファイルの後に現在のファイルを読みます。
agent-noticesは、現在のログが1MBを超えると`.1`へ移します。

| モード | 最初のファイル | 次のファイル |
|---|---|---|
| スキル | `skill-calls.jsonl.1` | `skill-calls.jsonl` |
| MCPの道具 | `mcp-calls.jsonl.1` | `mcp-calls.jsonl` |

どちらのファイルも無い時は、探した場所、ログを有効にする設定、agent-noticesプラグインを報告します。
ファイルがあっても有効な呼び出しが無ければ、空だと報告します。

`--installed`では、次の場所の1階層下にある`SKILL.md`も読みます。
存在しないフォルダは飛ばします。

| 読み元 | フォルダ |
|---|---|
| Claude Codeの利用者スキル | `$HOME/.claude/skills` |
| Claudeプラグインのスキル | `$HOME/.claude/plugins/cache/<marketplace>/<plugin>`にある各プラグインの最新バージョンのフォルダ |
| Codexの利用者スキル | `$HOME/.codex/skills` |
| 共通エージェントのスキル | `$HOME/.agents/skills` |
| プロジェクトのスキル | `./.claude/skills` |
| 追加のスキル | `--dir`で指定した各フォルダ |

## 数える行

1行ずつJSONとして読みます。
壊れたJSONと、選んだモードに合わない記録は、何も知らせずに飛ばします。

```json
{"v":1,"skill":"repo-progress","start":"2033-05-18T09:42:10.123Z","end":"2033-05-18T09:42:14.123Z","duration_ms":4000,"ok":true}
```

| 決まり | スキル | MCPの道具 |
|---|---|---|
| 書式の版 | `v`が`1` | `v`が`1` |
| 時刻 | `start`が文字列で、ミリ秒を外すとISO 8601のUTC時刻として読める | 同じ |
| 名前 | `skill`が文字列 | `server`と`tool`が文字列 |

## 各列の計算方法

| 列 | 計算 |
|---|---|
| `NAME` | `skill`。MCPのモードでは`server/tool` |
| `COUNT` | 期間内に始まった有効な呼び出しの数 |
| `MEAN_SEC` | 0以上の数である`duration_ms`だけの平均を1000で割って切り捨てます。対象が無ければ0です |
| `SUCCESS` | `ok`が`true`の呼び出しを有効な呼び出し全てで割ります。表では丸めた百分率です |
| `LAST_CALL` | 最も新しい`start`からミリ秒を外した時刻 |

行は呼び出しの数が多い順に並べ、同じ数なら名前の順に並べます。

`--installed`の表では、次の値を使います。

| 列 | 計算 |
|---|---|
| `NAME` | スキルのフォルダ名。プラグインのスキルでは先頭に`<plugin>:`を付けます |
| `SOURCE` | そのスキルがあるスキル用フォルダ |
| `DESC_CHARS` | frontmatterの`description`の文字数。YAMLの折り畳みブロック`>`とリテラルブロック`\|`が作る改行を含みます |
| `CALLS_30D` | 直近30日で`skill`欄が`NAME`と完全に一致する有効な呼び出しの数 |
| `CLOSEST` | 説明の重なりが最も大きい、一覧内の別のスキル |
| `OVERLAP` | 2つの説明の単語集合をJaccard係数で比べ、丸めた百分率 |

単語集合には、英字と数字が3文字以上続く部分を小文字にして、一般的な英語の不要語を除いた物を入れます。
中国語、日本語、韓国語の文字が続く部分では、隣り合う2文字の組も全て入れます。
Jaccard係数は共通する集合の大きさを両方を合わせた重複無しの集合の大きさで割った値で、同じ集合は100%、共通部分が無い集合は0%です。

## 期間

| 表示 | 現在の時刻で終わる範囲 |
|---|---|
| `24h` | 86,400秒 |
| `7d` | 604,800秒 |
| `30d` | 2,592,000秒 |

現在の時刻は、繰り返せるテストでは`SKILL_USAGE_NOW`から取り、それ以外では`date +%s`から取ります。

## モード

| モード | 出力 |
|---|---|
| 引数なし | `24h`、`7d`、`30d`の3つの表 |
| `--mcp` | MCPのログを使い、`server/tool`でまとめます |
| `--period 24h\|7d\|30d` | 1つの表。`--json`と組み合わせると1つのJSON配列 |
| `--skill <name>` | 1つのスキルの3期間の集計と、有効な呼び出しの直近30件までを古い順に表示 |
| `--installed` | 入っているスキルの説明の長さ、30日間の呼び出し、最も近い説明を表示 |
| `--sort calls\|length\|overlap\|name` | 入っているスキルを、呼び出しが少ない順、説明が長い順、重なりが大きい順、名前順で表示 |
| `--dir <folder>` | `--installed`へフォルダを追加。複数回指定できます |
| `--json` | 表の代わりに短いJSON |

`--skill`と`--mcp`は組み合わせられません。
不明な引数と誤った期間は終了状態64で終わります。
誤った`--sort`の値も終了状態64で終わります。

## 環境変数

| 変数 | 働き |
|---|---|
| `SKILL_USAGE_LOG_DIR` | このフォルダを直接使います |
| `XDG_DATA_HOME` | 直接のフォルダが無ければ`$XDG_DATA_HOME/agent-notices`を使います |
| `HOME` | どちらの上書きも無ければ`$HOME/.local/share/agent-notices`を使います |
| `SKILL_USAGE_NOW` | この秒単位の値を全ての期間の終わりとして使います |
| `SKILL_USAGE_CLAUDE_BIN` | `skill_selection.py`が起動するClaude Codeのコマンド。無ければ`claude`です |

## スキルの選び方の測定

`skill_selection.py`は、`--requests`のファイルにある各依頼を1回ずつClaude Codeへ送り、依頼1件につき1行を`--results`のファイルへ足します。
Claude Codeの中でだけ動き、エージェントは測る前に毎回、依頼の件数を見せて確かめます。

### 依頼

依頼のファイルの各行は1つのJSONオブジェクトです。

```json
{"id": "progress-1", "kind": "skill", "expected": "repo-progress:repo-progress", "accepts": [], "prompt": "Where does each of my repositories stand?"}
```

| 欄 | 決まり |
|---|---|
| `id` | 文字列。ファイルの中で1回だけ使います |
| `kind` | 1つのスキルが読み込まれるべき時は`skill`、どのスキルも読み込まれるべきでない時は`none` |
| `expected` | `skill`の時に、エージェントが呼ぶ名前。`--installed`が出す名前と同じです |
| `accepts` | ほかに正しいと数える名前の一覧。省けます |
| `prompt` | 依頼として送る文 |

`--requests`か`--results`が無い時、`--settings`がJSONのオブジェクトでない時、依頼が上の決まりに合わない時、`claude`のコマンドが見つからない時は、何も始めずに標準エラーへ理由を書いて終了状態2で終わります。

### 1回の実行で起動する物

各実行は、Pythonの`tempfile`で作った使い捨てのフォルダで次のコマンドを起動します。フォルダには`README.md`と小さな`calc.py`を置き、`git init`で空のリポジトリにするため、中を見て回る実行も普通のプロジェクトを見ます。
1回の呼び出しの実行は全て同じフォルダを使い、スクリプトが終わる時にフォルダを消します。

```text
claude -p <prompt> --output-format stream-json --verbose --no-session-persistence --strict-mcp-config --max-turns <turns> --settings <settings> --tools Skill,Read,Grep,Glob [--model <name>]
```

| フラグ | 理由 |
|---|---|
| `--output-format stream-json --verbose` | 出来事を1つずつJSONの1行で出させ、最初の道具の呼び出しをその場で見るため |
| `--no-session-persistence` | 実行を会話の記録に残さないため |
| `--strict-mcp-config` | `--mcp-config`を渡さないので、MCPサーバーを1つも起動しないため |
| `--settings` | `--settings`の値に`"disableAllHooks": true`を足した物。hookを動かさず、このスキルが読むログにも何も届かないようにするため |
| `--tools Skill,Read,Grep,Glob` | `Skill`の道具と読むだけの道具に絞るため |
| `--max-turns` | `--turns`の値。既定は3です |
| `--model` | `--model`を渡した時だけ付けます |

実行には、スクリプトの環境から`CLAUDECODE`と`CLAUDE_CODE_ENTRYPOINT`を除いた物を渡し、今の会話の中に入れ子になったClaude Codeではなく、新しいClaude Codeとして始めさせます。
標準入力は空にし、標準エラーは捨てます。
同時に動かす実行は`--jobs`の数までで、既定は4です。

### 1回の実行の判定

スクリプトは出来事を1行ずつ読みます。

| 出来事 | 扱い |
|---|---|
| `Skill`という名前の最初の`tool_use` | その`input.skill`を最初のスキル、`input.args`をその引数とします。ここで実行をプロセスグループごと止めるため、スキル自体は動きません。行は`ok`です |
| それより前の別の名前の`tool_use` | その名前を`tools_before`に足します |
| 終わりまで進んだか、回数の上限で終わった`result` | 最初のスキルが無い`ok`の行です |
| 利用の上限やサインインの失敗など、ほかのエラーを伝える`result` | 行は`unknown`です |
| `--timeout`の秒数で止めた時など、`Skill`の呼び出しも`result`も無い時 | 行は`unknown`です |

各行は`id`、`kind`、`expected`、`accepts`、`first_skill`、`skill_args`、`tools_before`、`status`、`duration_sec`を持ちます。
結果のファイルと、無かった時に作るそのフォルダは利用者だけが読めるようにし、既にある結果のファイルもモード600にします。

### 割合

報告には、結果のファイルにある各`id`の最も新しい行を使います。
`first_skill`が`expected`と同じか、`accepts`のどれかであれば正しいと数えます。

| 行 | 計算 |
|---|---|
| `ran N, not judged M` | `N`個の`id`のうち、最も新しい行が`unknown`の物が`M`個 |
| `wrong pick X/Y (P%)` | 判定できた`skill`の行`Y`件のうち、正しくない物が`X`件。`another skill`と`no skill`に分けます |
| `needless load X/Y (P%)` | 判定できた`none`の行`Y`件のうち、スキルを読み込んだ物が`X`件 |

判定できた行が1件も無い割合は`X/0 (not measured)`と出します。
`unknown`の行はどちらの割合にも入れません。スキルを読み込まなかったと数えると、測っていない選び方を報告することになるためです。
3行の後には、正しくなかった依頼ごとに`another skill: <expected> -> <first_skill>`、`no skill: <expected>`、`needless load: <id> -> <first_skill>`のどれかを1行ずつ出します。

### 測定が止まった時

各実行が終わるたびに行を足すため、止まった測定でも終わった分の行は残ります。途中で切れた行は、ファイルを読む時に飛ばします。
同じコマンドをもう一度実行すると、`ok`の行が既にある`id`の依頼を全て飛ばし、`unknown`の物を含む残りを測って新しい行を足します。
利用者がCtrl-Cで止めた時は、動いているClaude Codeを全て止め、それらの行は書かずに終了状態130で終わります。

## 絶対にしないこと

`skill_usage.sh`は、ログへ書く、ログを回す、ログを空にする、ログを消すことをしません。
ほかのプラグインを動かさず、ネットワークのサービスを呼ばず、どの記録も外へ送りません。
設定などの状態を保存しません。

`skill_selection.py`は、各実行を最初の`Skill`の呼び出しで止めるため、スキルを動かすことはありません。
書くのは`--results`のファイルと、無かった時に作るそのフォルダと、使い捨てのフォルダだけで、起動するのはClaude Codeと`git`だけです。
自分では何も送りません。依頼の文は、ほかの依頼と同じように利用者自身のClaude Codeを通してAnthropicへ届きます。
