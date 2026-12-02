# Skill Usage

各スキルとMCPの道具が何回呼ばれ、どれだけ時間が掛かり、どれが失敗したかを、何も変えずに見せます。

[English](README.md) · 日本語

Skill Usageは、agent-noticesが書いた呼び出しのログを、直近1日、1週間、1か月の集計にします。
よく使うスキル、遅い呼び出し、失敗する呼び出しと、ログに一度も現れないスキルを見つけられます。

## インストール

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install skill-usage@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add skill-usage@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install skill-usage@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/skill-usage/skills/skill-usage   # Gemini CLI
```

`SKILL.md`を読むほかのエージェントでは、各リリースに添付したスキルのzipを、そのエージェントのスキル用フォルダに展開します。
手順は[はじめに](../../docs/getting-started.ja.md#マーケットプレイスを使わずにインストールする)にあります。

## 使い方

このプラグインは、どのスキルを使っているか、どの呼び出しが失敗するか、どのスキルを使っていないかを尋ねると始まります。
呼び出して始めることもできます。Claude Codeでは`/skill-usage:skill-usage`を実行し、Codexでは`$`を入力して**Skill Usage**を選びます。
GitHub Copilot CLIでは依頼の中に`/skill-usage`と書き、Gemini CLIではやりたいことを伝えます。

既定の報告は次の形です。

```text
=== last 24h ===
NAME                              COUNT  MEAN_SEC  SUCCESS  LAST_CALL
diagram-composer                      5        18      80%  2033-05-18 09:42:10
repo-progress                         2         4     100%  2033-05-18 08:20:03
```

| 引数 | 結果 |
|---|---|
| なし | 直近24時間、7日、30日の表 |
| `--mcp` | スキルの代わりにMCPのサーバーと道具を集計 |
| `--period 24h\|7d\|30d` | 1つの期間だけを表示 |
| `--skill <name>` | 1つのスキルの全期間と直近30回の呼び出し |
| `--installed` | 入っているスキルの説明の長さ、30日間の呼び出し、最も近い説明を表示 |
| `--sort calls\|length\|overlap\|name` | `--installed`の並び順。既定は`calls` |
| `--dir <folder>` | スキルのフォルダを追加。複数回指定できます |
| `--json` | 短いJSON。ほかの引数と組み合わせられます |
| `--help` | コマンドの案内 |

入っているスキルの報告には、呼び出しが0件のスキルも出ます。

```text
NAME                              SOURCE                                            DESC_CHARS  CALLS_30D  CLOSEST                          OVERLAP
repo-progress                     /skills/repo                                             156          0  techdebt                              18%
```

### スキルの選び方を測る

Claude Codeでは、依頼に対して正しいスキルが読み込まれるかを`skill_selection.py`で測ることもできます。
たとえば「私の依頼で正しいスキルが読み込まれるか測って」と頼みます。
依頼の集まりがまだ無ければ、エージェントが入っているスキルの説明から依頼を書き起こし、どのスキルも読み込むべきでない依頼も含めて、直してもらうために見せます。
測る前には毎回、依頼の件数と、1件ごとにClaude Codeを1回起動して利用者のプランを使うことを伝え、同意を得てから始めます。

```text
ran 6, not judged 0
wrong pick 2/4 (50.0%): another skill 1, no skill 1
needless load 1/2 (50.0%)
another skill: repo-progress:repo-progress -> techdebt:techdebt
no skill: compare-report:compare-report
needless load: plain-1 -> techdebt:techdebt
```

設定を比べる時は、`--settings '{"skillListingMaxDescChars":120}'`のように設定ごとに1回ずつ測り、結果をそれぞれ別のファイルに書きます。
同じ設定でも測るたびに結果が揺れるため、小さな差は根拠になりません。
途中で止まった測定は、同じコマンドをもう一度実行すると続きから測ります。

## 必要な物

| 道具または設定 | 要る時 |
|---|---|
| Bash | 常に |
| `jq` | 常に |
| agent-noticesプラグインと`AGENT_NOTICES_SKILL_LOG=on` | スキルの呼び出しを数える時 |
| `AGENT_NOTICES_MCP_LOG=on` | MCPの呼び出しを数える時 |
| Claude Code、Python 3、`git` | スキルの選び方を測る時。Claude Codeの中でだけ動きます |

対応する設定を有効にした後の呼び出しだけを数えます。
Codexにはスキルの呼び出しの出来事が無いため、スキルのログはClaude Codeだけを扱います。

## 読む物と動かす物と送る物

[仕組み](docs/how-it-works.ja.md)に、入力の決まりと計算方法を載せています。

呼び出しの集計と`--installed`は読むだけです。

- agent-noticesのログのフォルダにある`skill-calls.jsonl.1`の後に`skill-calls.jsonl`を読みます。MCPでは`mcp-calls.jsonl.1`の後に`mcp-calls.jsonl`を読みます
- `--installed`では、利用者のClaude Code、Claudeプラグインのキャッシュ、Codex、共通エージェントのスキル用フォルダ、現在のフォルダの`.claude/skills`、各`--dir`で指定したフォルダにある`SKILL.md`を読みます
- 動かす物は`jq`と`date`だけです
- 何も書かず、状態を保存しません
- どのサービスにも何も送りません

スキルの選び方の測定`skill_selection.py`だけが、Claude Codeを動かし、文を送り、ファイルを残します。エージェントは測る前に毎回確かめます。

- 依頼1件ごとに`claude -p`を1回動かします。hook、会話の記録、MCPサーバーを切り、道具は`Skill`、`Read`、`Grep`、`Glob`だけにして、`git init`で作って最後に消す使い捨てのフォルダで動かします
- 最初のスキルの呼び出しで止めるため、スキル自体は動きません
- 依頼の文を、手で打つ依頼と同じように利用者自身のClaude Codeを通してAnthropicへ送ります。スクリプトはほかに何も送りません
- 依頼のファイルと、設定ごとに1つの結果のファイルを`~/.local/share/skill-usage/selection/`に残し、利用者だけが読めるようにします

## ライセンス

[MIT](LICENSE)
