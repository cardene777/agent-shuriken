# T3 Session Check

最近のT3 Codeのスレッドが一覧から消えた理由や、セッションが止まった理由を、何も変えずに説明します。

[English](README.md) · 日本語

このプラグインは、T3 Codeが手元に残す出来事のデータベース`statev2.sqlite`を読み、自動と手動の片付け、削除、保管、放置による停止、中断、不明な停止に分けます。
不明な停止には、対応するproviderの`exitKind`だけを添えます。

## インストール

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install t3-session-check@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add t3-session-check@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install t3-session-check@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/t3-session-check/skills/t3-session-check   # Gemini CLI
```

`SKILL.md`を読むほかのエージェントでは、各リリースに添付したスキルのzipを、そのエージェントのスキル用フォルダに展開します。
手順は[はじめに](../../docs/getting-started.ja.md#マーケットプレイスを使わずにインストールする)にあります。

## 使い方

T3 Codeのスレッドが消えた理由、セッションが止まった理由、スレッドが今どこにあるかを尋ねると、このプラグインが始まります。
Claude Codeでは`/t3-session-check:t3-session-check`を実行し、Codexでは`$`を入力して**T3 Session Check**を選ぶこともできます。

| 依頼 | 表示する物 |
|---|---|
| 「T3 Codeのスレッドが消えた理由は？」 | 直近24時間の片付け、削除、保管、停止を古い順に表示します |
| 「このT3 Codeのセッションはなぜ止まった？」 | 原因と今ある場所に加え、原因が不明ならproviderの`exitKind`を表示します |
| 「直近48時間を調べて」 | `--hours 48`を使った同じ報告です |

報告は次の形です。

```text
| time | project | thread | cause | where now | exitKind |
|---|---|---|---|---|---|
| 2033-05-18 09:30:00 | example | update docs | auto-settle (merged PR) | settled | - |
```

## 必要な物

| 道具 | 要る時 |
|---|---|
| Python 3 | 常に要ります。SQLiteの機能を含む標準ライブラリだけを使います |
| T3 Codeのuserdata | 既定は`~/.t3/userdata`です。`--userdata`か`T3_USERDATA_DIR`で別のフォルダを指定できます |

## 読む物と動かす物と送る物

[仕組み](docs/how-it-works.ja.md)に、各原因と、時間の境界を使う理由を載せています。

- `<userdata>/statev2.sqlite`をSQLiteの読み取り専用モードで開き、待ち時間を5秒にします
- スレッドの出来事、現在のprojectとthreadの情報、一覧から隠されていないpull requestの状態を読みます
- 原因が不明な停止だけ、そのスレッドのproviderの出来事から`session.exited`を読み、`payload.exitKind`だけを取り出します
- 会話、`logs/*.trace.ndjson`、`secrets/`は読みません
- Pythonのscriptだけを動かし、外のコマンドもネットワーク接続も使いません
- 何も書き込みません。T3 Codeを変えず、保存せず、どこにも送りません

## ライセンス

[MIT](LICENSE)
