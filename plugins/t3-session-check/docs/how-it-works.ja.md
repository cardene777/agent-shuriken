# T3 Session Checkの仕組み

[English](how-it-works.md) · 日本語

`skills/t3-session-check/scripts/t3_session_check.py`は、T3 Codeの`statev2.sqlite`を読み取り専用で開き、残り続けるスレッドの出来事を1つのMarkdownの報告にします。
Pythonの標準ライブラリだけを使い、状態を保存しません。

## 入力と読み方

| 入力 | 読む物 |
|---|---|
| `orchestration_events` | スレッドの出来事の種類、時刻、命令、書いた側、セッションの状態 |
| `projection_projects`と`projection_threads` | 表示名と、スレッドが今ある場所 |
| `projection_thread_pull_requests` | pull requestのマージによる片付けと放置による片付けを分けるための出どころと状態 |
| `logs/provider/events.<thread id>.log` | `session.exited`だけを読み、`eventId`、`createdAt`、`payload.exitKind`だけを使います |

データベースのURIには`mode=ro`を付け、SQLiteが使用中なら5秒まで待ちます。
データベースが無い時と読めない時は、空の報告にせず理由を1行出して終わるため、読めない状態を出来事なしと取り違えません。

## 分類の規則

| 原因 | 規則と理由 |
|---|---|
| `auto-settle (merged PR)` | 片付けの命令が`server:auto-settle:`で始まり、一覧から隠されていないpull requestがマージ済みか終了済みです |
| `auto-settle (inactive)` | 命令が同じ文字で始まり、一覧から隠されていないpull requestがありません。T3 Codeの放置による片付けの形です |
| `settled from the screen` | 自動ではない片付けをclientが書いています。clientに限ることで、server側の形が変わった時に誤分類しません |
| `deleted` | `thread.deleted`が削除を直接記録しています |
| `archived` | `thread.archived`が保管を直接記録しています |
| `idle stop (30 min)` | 近くに停止を説明する依頼がなく、直前の`thread.session-set`から29分以上空いています |
| `interrupted` | 直前10秒以内に`thread.turn-interrupt-requested`があります |
| `unknown` | 停止の規則に当たらないため、形が変わった出来事を誤った原因へ入れません |
| `unknown (settle)` | 既知の自動片付けでもclientの操作でもない片付けです |

放置の境界が29分なのは、T3 Codeの見回りが30分を使う一方で、providerが最後に応答した時刻は出来事の表に残らないためです。
セッションの時刻を動かすのは直前の`thread.session-set`だけです。taskの動きは時刻を動かさないため、長いtaskの後の放置停止も見落としません。
放置による停止と中断のどちらも`graceful`になりうるため、providerの`exitKind`は分類に使いません。

## 出来事をまとめる規則と除外

`import:`で始まるスレッドIDは、以前のセッションを取り込んだ物なので除きます。
出どころが`stack-dismissed`のpull requestは、T3 Codeの片付けの判断で隠されるため、pull requestの件数から除きます。
片付け、削除、保管の前後10秒以内にある停止は、その出来事へまとめます。
serverとproviderが同じスレッドの停止を10秒以内に2回書いた時は、最初の1件だけを数えます。

## Providerの終了値を当てる方法

`unknown`の停止では、最初に`provider:<eventId>:...`の形をした命令から出来事のIDを取り、同じIDの`session.exited`を探します。
命令に対応するIDが無ければ、`createdAt`と停止時刻を合わせます。
ログが無い時、対応する記録が無い時、`payload.exitKind`が文字列でない時は`unknown`にします。
providerのほかの記録と項目は報告へ出しません。

## 出力

行は古い順で、現地時刻、project、thread、原因、今ある場所、`exitKind`を表示します。
今ある場所は`list`、`settled`、`archived`、`deleted`のどれかです。
`exitKind`が入るのは`unknown`の停止だけで、ほかの行は`-`です。
表の後に合計、原因ごとの件数、時間内に調べた出来事の数を表示し、表の行が無い時も調べた数を残します。

## しないこと

- 会話、`logs/*.trace.ndjson`、`secrets/`を読みません
- 対応する`payload.exitKind`以外のproviderのログ本文を使いません
- ファイルへ書き込まず、T3 Codeを変えず、状態を保存せず、外のコマンドとネットワークを使いません
