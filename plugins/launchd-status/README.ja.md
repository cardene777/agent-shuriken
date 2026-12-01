# Launchd Status

Macの各launchdジョブが動いたか、どう終わったか、次にいつ動くかを、何も変えずに表示します。

[English](README.md) · 日本語

このプラグインは、利用者のフォルダにあるlaunch agentのplistを読み、各ラベルの状態をlaunchdに尋ねます。
その状態と、plistに書かれたログの時刻、ログの大きさ、実行予定を合わせて1つの表にします。

## インストール

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install launchd-status@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add launchd-status@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install launchd-status@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/launchd-status/skills/launchd-status   # Gemini CLI
```

`SKILL.md`を読むほかのエージェントでは、各リリースに添付したスキルのzipを、そのエージェントのスキル用フォルダに展開します。
手順は[はじめに](../../docs/getting-started.ja.md#マーケットプレイスを使わずにインストールする)にあります。

## 使い方

実行予定のジョブが動いたか、なぜ失敗したか、予定で何が動くか、次にいつ動くかを尋ねると、このプラグインが始まります。
Claude Codeでは`/launchd-status:launchd-status`を実行し、Codexでは`$`を入力して**Launchd Status**を選ぶこともできます。

| 依頼 | 表示する物 |
|---|---|
| 「予定のジョブは動いた？」 | 各plist、読み込まれているか、状態、最後の終了値とログの時刻、次の実行、実行回数、ログの大きさ |
| 「`com.example.backup`は次にいつ動く？」 | そのジョブのプログラム、予定、パス、状態、次の実行 |
| 「`com.example.backup`はなぜ失敗した？」 | ジョブの詳細と、エージェントが読む物を先に伝えた後に、エラーログの末尾から指定した行数 |

既定の表は次の形です。

```text
LABEL               LOADED  STATE   LAST_EXIT  LAST_RUN          NEXT_RUN          RUNS  LOG_BYTES
com.example.backup  yes     ok      0          2033-05-18 02:33  2033-05-18 09:30  12    120
com.example.report  no      not loaded  -      -                 2033-05-19 08:00  -     0
```

## 必要な物

| 道具 | 要る時 |
|---|---|
| macOS | 常に要ります。launchdはmacOSのサービス管理です |
| Python 3 | 常に要ります。scriptは標準ライブラリだけを使います |

## 読む物と動かす物と送る物

[仕組み](docs/how-it-works.ja.md)に、各項目と次の実行時刻の求め方を載せています。

- `~/Library/LaunchAgents`の直下か、`LAUNCHD_STATUS_PLIST_DIR`で指定したフォルダにあるplistを読みます
- `launchctl list <label>`と`launchctl print gui/<uid>/<label>`だけを動かし、各呼び出しを5秒で打ち切ります
- 各plistが指定した標準出力と標準エラーのログファイルについて、更新時刻と大きさを読みます
- 利用者がジョブの失敗理由を尋ねた後、`--tail`を付けた時だけエラーログの本文を読みます
- 何も書かず、ジョブを変えず、何も保存せず、どこにも送りません

## ライセンス

[MIT](LICENSE)
