# Launchd Statusの仕組み

[English](how-it-works.md) · 日本語

`skills/launchd-status/scripts/launchd_status.py`が各plistを読み、そのラベルの状態をlaunchdに尋ねます。
Pythonの標準ライブラリだけを使い、状態を保存しません。

## 項目と出どころ

| 項目 | 出どころ |
|---|---|
| `label` | plistの`Label`です。この項目が無ければplistのファイル名を使います |
| `loaded` | `launchctl list <label>`が成功したか |
| `state` | 読み込みの結果、プロセスID、最後の終了値 |
| `last_exit` | `launchctl list <label>`の`LastExitStatus` |
| `last_run` | `StandardOutPath`と`StandardErrorPath`のうち新しい方の更新時刻 |
| `next_run` | `StartCalendarInterval`か、`last_run`を起点にした`StartInterval`のうち現在時刻より後の最初の時刻 |
| `runs` | `launchctl print gui/<uid>/<label>`の`runs` |
| `log_bytes` | 標準出力と標準エラーの重複しないパスについて、ファイルの大きさを合計した値 |

各launchctlの呼び出しは5秒で打ち切ります。
`list`が失敗するか時間切れになった時は、ジョブが読み込まれていないと扱います。
`print`が失敗するか時間切れになった時は、`runs`を不明にします。

## 状態

| 状態 | 意味 |
|---|---|
| `not loaded` | plistはありますが、`launchctl list`がラベルを見つけませんでした |
| `running` | ジョブが読み込まれ、`launchctl list`がプロセスIDを返しました |
| `failed` | ジョブが読み込まれ、プロセスIDが無く、最後の終了値が0以外です |
| `ok` | ジョブが読み込まれ、ほかの状態に当てはまりません |

## 次の実行時刻の求め方

`StartCalendarInterval`は、1つの辞書か辞書の一覧を使えます。
現在時刻より後の分を現地時刻で調べ、1,500日以内で最初に一致する時刻を返します。
`Minute`、`Hour`、`Day`、`Weekday`、`Month`の無い項目は全ての値に一致し、曜日の0と7は日曜日です。

`StartInterval`では、`last_run`を起点に間隔を進め、現在時刻より後の最初の時刻を返します。
どちらのログファイルも無ければ起点の時刻が分からないため、`next_run`を空にします。

## 環境変数

| 変数 | 用途 |
|---|---|
| `LAUNCHD_STATUS_PLIST_DIR` | plistのフォルダです。既定は`~/Library/LaunchAgents`です |
| `LAUNCHD_STATUS_LAUNCHCTL` | 検査で`launchctl`の代わりに使う実行ファイルです |
| `LAUNCHD_STATUS_NOW` | 検査で現在時刻として使う、1970年からの秒数です |
| `LAUNCHD_STATUS_SYSTEM` | 検査で、検出したOSの代わりに使う名前です |

## しないこと

- `list`と`print`以外のlaunchctlの副命令を動かしません
- ジョブを読み込み、解除、開始、停止、有効化、無効化しません
- plistとログファイルを書き、動かし、消しません
- データを保存せず、ネットワークへ送りません
