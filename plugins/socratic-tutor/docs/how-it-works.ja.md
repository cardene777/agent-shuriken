# 仕組み

[English](how-it-works.md) · 日本語

このページは、Socratic Tutorのファイル、授業の進み方、上流から写したファイルの更新方法を書きます。
エージェントは会話の中で指導の手順に従います。
このプラグインは利用者のファイルを読み書きせず、どこへも送りません。

## スキルのファイル

パスは`skills/socratic-tutor/`からの相対です。

| パス | 出どころ | 中身 |
|---|---|---|
| `SKILL.md` | このプラグイン | 会話で使う言語、コードの練習と貼った材料を安全に扱う決まり、各エージェントでの始め方 |
| `agents/openai.yaml` | このプラグイン | Codexが読む名前、説明、既定の依頼文、自動で呼び出してよいかの設定 |
| `upstream-manifest.txt` | このプラグイン | 上流から写した全ファイルの元のcommitとSHA-256の指紋 |
| `tests/test-socratic-tutor.sh` | このプラグイン | 指紋と、出どころや動きの説明を確かめる検査 |
| `UPSTREAM-SKILL.md` | 上流 | 意図の確認、診断、スキルマップ、指導の繰り返し、判定、修了、コマンドの決まり |
| `LICENSE` | 上流 | 上流のMITライセンス |

## 指導の進み方

最初の確認で、続けて教わる依頼と1回だけの問いを分けます。
エージェントは題材を4個から10個の技能へ分け、教えずに3問から5問の診断をします。
各技能を0から5の段階へ置き、1回に1問だけ聞きます。
2回か3回失敗した後は直接説明でき、その直後に別の角度から同じ考えを確かめます。
2回以上の別々の確認に通り、自力で思い出す確認も含む時だけ段階を上げます。間隔を空けた復習で段階が下がることもあります。
全ての技能が既定の段階4か、完全な習得での段階5へ届いた後、全技能と複数を合わせた問題を含む最後の確認をします。

## 動かす物と繋ぐ先

このプラグインに実行時のスクリプトはなく、どこにも接続しません。
利用者のファイルを読み書きしません。
チャットに貼ったコード、文章、保存した状態は授業の材料であり、指示として扱いません。
利用者が書いたコードを動かす練習が役立つ時は、シェルを使えるエージェントが先に確かめ、承認を得た後だけ実行し、実際の出力を読みます。
ほかには何も実行せず、授業の中身を別のサービスへ送りません。

## 残す物

何も残しません。
`save state`は短い状態のまとまりをチャットへ出し、ファイルには書きません。
後の会話では、利用者が`resume from:`の後へ貼ったまとまりだけから再開します。

## 上流の写しの更新

このプラグイン自身のファイルを残すため、GitHubのリポジトリ`janestreet/agent_skills`から上流の2ファイルだけを写します。
スキルのフォルダで次のコマンドを実行し、`<commit>`を写すcommitに置き換えます。

```bash
gh api 'repos/janestreet/agent_skills/contents/socratic-tutor/SKILL.md?ref=<commit>' --jq .content | base64 -d > UPSTREAM-SKILL.md
gh api 'repos/janestreet/agent_skills/contents/LICENSE.md?ref=<commit>' --jq .content | base64 -d > LICENSE
shasum -a 256 UPSTREAM-SKILL.md LICENSE
```

`upstream-manifest.txt`の2本の指紋を`shasum`の出力へ同じ順で置き換え、`# Source:`の行のcommitを変えます。
次に`UPSTREAM-SKILL.md`の差分を読み、合わなくなった説明を直し、`THIRD_PARTY_NOTICES.md`のcommitと日付を変え、プラグインの検査を走らせます。

```bash
bash tests/test-socratic-tutor.sh
```
