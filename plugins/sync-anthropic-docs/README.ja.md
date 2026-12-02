# Sync Anthropic Docs

Anthropicの公開文書の変更を追い、更新が必要なエージェントの指示を報告します。頼まれない限り、ファイルの変更やIssueの起票はしません。

[English](README.md) · 日本語

このプラグインは、初回の実行で比較の基準を記録します。
2回目からは、Claude Codeの変更履歴の新しいバージョン、Claude Codeの文書で追加、変更、削除されたページ、Claude APIの文書で追加、削除されたページ、Claudeのブログの新しい記事を報告します。
`--api-pages`を付けると、Claude APIの文書で本文が変わったページも報告します。

## インストール

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install sync-anthropic-docs@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add sync-anthropic-docs@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install sync-anthropic-docs@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/sync-anthropic-docs/skills/sync-anthropic-docs   # Gemini CLI
```

`SKILL.md`を読むほかのエージェントでは、各リリースに添付したスキルのzipを、そのエージェントのスキル用フォルダに展開します。
手順は[はじめに](../../docs/getting-started.ja.md#マーケットプレイスを使わずにインストールする)にあります。

## 使い方

Anthropicの公開文書が変わったか、最近のAnthropicの案内に合わせてエージェントの指示を直す必要があるかを尋ねると、このプラグインが始まります。
Claude Codeでは`/sync-anthropic-docs:sync-anthropic-docs`を実行し、Codexでは`$`を入力して**Sync Anthropic Docs**を選ぶこともできます。

| 依頼 | 動作 |
|---|---|
| 「Anthropicの文書に変更があるか調べて」 | 4つの公開情報を取得し、初回は記録、2回目からは比較して、影響を受ける指示のファイルを報告します |
| 「API文書の全ページも比べて」 | `--api-pages`を付け、Claude APIの文書で本文が変わったページも検出します |

初回は、比較の基準を記録したことだけを表示します。
2回目からは、変更された項目を読み、`CLAUDE.md`、`AGENTS.md`、skills、rules、hooksと比べます。
影響を受けるファイルと直し方を報告しますが、頼まれない限り、変更、起票、送信はしません。

## 必要な物

| 道具 | 要る時 |
|---|---|
| Python 3 | 常に要ります。標準ライブラリだけを使います |
| ネットワーク接続 | Anthropicの4つの公開情報を確かめる時に要ります |

## 読む物と動かす物と保存する物と送る物

[仕組み](docs/how-it-works.ja.md)に、読み取り方、比較、失敗した時の動作を載せています。

- `https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md`を読みます
- `https://code.claude.com/docs/llms.txt`と、その一覧からつながる文書の各ページを読みます
- `https://platform.claude.com/llms.txt`を読みます。`--api-pages`を付けると、その一覧からつながる各ページも読みます
- `https://claude.com/blog/rss.xml`を読み、フィードの各項目のリンクを記録します
- `User-Agent: sync-anthropic-docs`を送り、転送に従います。各リクエストの待ち時間は20秒です
- Pythonのscriptだけを動かし、外のコマンドは動かしません
- 情報源のアドレス、ページのSHA-256、バージョン、ブログの項目のリンク、直近の報告だけを、本人だけが読める`state.json`に保存します
- 本人の情報、本人のファイル、エージェントの指示は、どの情報源にも送りません
- 本人に頼まれない限り、指示を変えず、Issueを起票せず、メッセージを送りません

## ライセンス

[MIT](LICENSE)
