# Agent Guards

Claude CodeとCodexで、エージェントが鍵のファイルを読むか上書きする、1Passwordに控えた値を出す、鍵をGitHubへ送る、強制pushを打つ、ホームのフォルダを消す、デスクトップが動くのに要るプロセスを止める、の手前で止めるフックです。

[English](README.md) · 日本語

シェルの命令を代わりに打つエージェントは、設定を探す途中で`~/.ssh/id_ed25519`や`.env`を読み、読んだ物をIssueに貼り、断られたpushを通すために`git push --force`を打ち、空白を1つ間違えて`rm -rf ~ /tmp/build`を打つことがあります。
どれも命令1つで起き、打った後には戻せません。
このプラグインは、エージェントが打つ全てのシェルの命令と、全てのファイルの読み取りと書き換えの前に動くフックを6つ足し、こうした命令を、エージェントが次の手を決められる理由を付けて断ります。
Claude Codeでは、設定の変更を監視して弱くなった設定を知らせるフックも動きます。
4つのフックは同じプロセスの中で2つ以上の検査を回すので、18の検査が起動するプロセスは6つのフックの分だけです。
フックは命令を許可しません。
下の強制削除の検査だけはClaude Codeで断る代わりに確認し、どのフックも確認も拒否もしなかった命令は、今までどおりエージェントの許可の決まりへ進みます。

## インストール

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install agent-guards@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add agent-guards@agent-shuriken
```

フックは次の会話から動きます。
Codexは、信用したプラグインのフックだけを動かします。
Codexの会話で`/hooks`を開き、agent-guardsの9つのフックを信用してください。
そのうち1つが設定の見張りを起動しますが、Codexでは何もしません。
更新でフックが変わると、Codexはそのフックを変更済みにして止めるので、`/hooks`でもう一度信用してください。

## 各検査が断る物

各検査は自分の変数で外れます。
括弧でほかの検査の名前を添えた検査は、そのフックの中で動きます。

| 検査 | 断る物 | 通す物 | 外す変数 |
|---|---|---|---|
| 秘密の読み取り | `.env`のファイル、秘密鍵、`.pem`と`.key`のファイル、`secrets`フォルダの中のファイル、`~/.aws/credentials`や`~/.npmrc`や`~/.netrc`のような認証のファイル、シェルの履歴、macOSのアプリの個人データ (キーチェーン、メッセージ、メール、カレンダー、Safari、Cookie、Chrome、Firefox、1Password、連絡先)、Claude Codeの会話の記録を、シェルの命令でもRead toolでも読むこと。読むファイルが変数や命令の置き換えから来る読み取りも断ります | `.env.example`、`.env.sample`、`.env.template`、`.env.test`、公開鍵、そのほかの全てのファイル | `AGENT_GUARDS_SECRET_READ=off` |
| 秘密の書き込み | 同じ秘密のファイルと`secret-paths`の一覧の置き場に、`>`、`>>`、`tee`、`cp`、`mv`、`sed -i`、`truncate`、`dd`で書くこと、Claude CodeのWrite、Edit、MultiEdit、NotebookEditのtoolで書くこと、それらを足す、直す、移す、消すCodexのパッチ。これらのファイルはgitに無いので、上書きすると戻せません | `.env.example`とそのほかの全てのファイルへの書き込み、書く先が変数から来る書き込み | `AGENT_GUARDS_SECRET_WRITE=off` |
| 1Password | 1PasswordのCLIの`op`の命令のうち、控えた値を出せる物。例えば`op read`、`op item get`、`op document get`、`op run`、`op inject`、`op signin`と、項目を作るか消す命令。`bash -c`と`$(...)`の中も見ます | `op whoami`、`op account list`、`op vault list`、`op item list`、`op document list`、`op document create`、`op document edit`、`op --version`、`op help`。`.env`を読まずに1Passwordへ控えられます | `AGENT_GUARDS_ONEPASSWORD=off` |
| 外へ送る文 | `gh issue`、`gh pr`、`gh release`、`gh gist`、`gh api`の命令と`git commit`で、命令の行か本文のファイルかステージした変更に、GitHub、AWS、Anthropic、OpenAI、Google、Slack、Stripeの鍵や秘密鍵の塊やURLの中のパスワードのような鍵の形の値が在るもの。鍵の種類と行を出し、値は出しません。`--body "$(cat file)"`や`--body -`のように読めない本文も断り、`--body-file <path>`の形を示します | 鍵の形の値が無い文 | `AGENT_GUARDS_OUTBOUND=off` |
| git | `git push --force`とその別の形、`git reset --hard`、`--no-verify`、`git clean -f`、`git checkout -- .`、`git restore`など、コミットしていない変更を捨てる形。`git push origin --delete main`や`git push origin :main`のように遠くの既定のブランチを消すpushをどのブランチから打っても断ります。コミットがほかに無いか状態を読めないブランチの`git branch -D`は、Claude Codeでは本人に確認し、Codexでは拒否します | 普通のpush、ブランチの切り替え、`git clean -n`、`git restore --staged`、ほかのブランチを消すpush、ほかの手元のブランチか既定のブランチに在る、リモート追跡ブランチへpush済み、またはスカッシュマージされて変更したファイルが既定のブランチと同じ内容であるブランチの`git branch -D`、そのほかの全てのgitの命令 | `AGENT_GUARDS_GIT=off` |
| 削除 | ルート、ホームのフォルダ、今のフォルダ、最上位のシステムのフォルダ、`*`に対する`rm -r`と`mv`、それらに対する`-delete`付きの`find`、それらに対する`chmod -R`と`chown -R`と`chgrp -R`。権限を変えると、消した時と同じくフォルダに入れなくなることがあります | 名指したファイルやフォルダの削除と権限の変更、例えば`rm -rf ./build`と`chmod -R 755 ./build` | `AGENT_GUARDS_DELETE=off` |
| 設定 | `~/.claude/settings.json`か`.claude/settings.local.json`で保護する値を弱くする変更。フックの無効化、denyかaskの規則の削除、フックの変更、権限かsandboxの緩和、広すぎるallowの規則、`AGENT_GUARDS_*`の変数への`off`の設定、プラグインの無効化を含みます | 設定を強くする変更、関係しない設定、プロジェクトとポリシーの設定、skill | `AGENT_GUARDS_SETTINGS=off` |
| ハードリンク (秘密の書き込み) | 別名 (ハードリンク) を持つファイルへの、file tool、Codexのパッチ、`>`、`tee`、`cp`、`truncate`、`dd`での書き込み。害の無い名前から、別の名前の鍵のファイルを上書きできるため | 名前が1つのファイル、新しいファイル、名前を置き換える`mv`と`ln`と`sed -i` | `AGENT_GUARDS_HARD_LINKS=off` |
| 起動ファイルの鍵 (秘密の書き込み) | 鍵のような名前 (`_KEY`、`_TOKEN`、`_SECRET`、`_PASSWORD`で終わる) の変数にそのまま書いた値か、鍵の形の値を、`.zshrc`、`.bashrc`、`.profile`、fishの設定などのシェルの起動ファイルへ書くこと。dotfilesのフォルダとchezmoiの元の名前も含み、file tool、Codexのパッチ、`echo ... >> ~/.zshrc`のような命令で書く物を見ます。ファイルと変数を出し、値は出しません | `"$(security find-generic-password -s NAME -w)"`のように起動の時に読む値、`REPLACE_ME`のような置き換え用の値、そのほかの全ての行 | `AGENT_GUARDS_STARTUP_KEYS=off` |
| チェーン (外へ送る文) | 送り先が`127.0.0.1`、`localhost`、`::1`でないか読めない、`cast send`、`cast publish`、`cast rpc`と`cast erc20-token`の送る形、`forge script --broadcast`、`forge create`、`hardhat ignition deploy` | このPCのチェーンへの同じ命令と、`cast call`のような読むだけの命令 | `AGENT_GUARDS_CHAIN=off` |
| 他人のリポジトリ (外へ送る文) | `own-owners`の一覧が在る時に、一覧に無い持ち主のリポジトリへ`gh`か`gh api`で送るissue、pull request、コメント、レビュー、題と本文の書き換えと、そうしたリポジトリへの`git push`と、GraphQLのmutationと、変数で渡したリポジトリ | 自分の持ち主への送信、読むだけの命令、ラベルの変更、一覧が無い時の全ての送信 | `AGENT_GUARDS_OTHER_REPOS=off` |
| 題の接頭辞 (外へ送る文) | `conventions`のファイルに`title-prefixes <prefix> ...`が在る時に、`gh issue create`、`gh pr create`、それぞれの`edit`、対応する`gh api`の送り先で、自分のリポジトリへ送るissueとpull requestの題がどの接頭辞でも始まらない物 | 接頭辞で始まる題、題を渡さない命令、ほかの持ち主のリポジトリへの送信、その行が無い時の全て | `AGENT_GUARDS_TITLE_PREFIX=off` |
| 題の拒否 (外へ送る文) | `conventions`のファイルに`title-rejects <pattern> [reason]`の行が在る時に、同じ命令で自分のリポジトリへ送るissueとpull requestの題の全体に、Pythonの正規表現が一致する物 | コンパイルできる正規表現のどれにも一致しない題、題を渡さない命令、ほかの持ち主のリポジトリへの送信、その行が無い時の全て | `AGENT_GUARDS_TITLE_REJECTS=off` |
| システム (削除) | `mount`、`umount`、`chroot`、`pfctl`、`mkfs`と、管理者の権限でシェルのスクリプトを走らせる`osascript`。`sudo`と`bash -c`の後ろも見ます | `grep mount notes.txt`のように引数に在るだけの同じ名前と、ほかの`osascript`のスクリプト | `AGENT_GUARDS_SYSTEM=off` |
| 既定のブランチ (gitと秘密の書き込み) | `AGENT_GUARDS_DEFAULT_BRANCH=on`の時か、`conventions`のファイルに`default-branch`の行が在る時だけ、取り出したブランチが既定のブランチであるリポジトリで、gitが無視しないファイルを変えるWrite、Edit、MultiEdit、NotebookEditのtoolとCodexのパッチ、`git add`、`git commit`、`git push`、`git merge`、`git rebase`を断ります。`git -C <folder>`、`cd <folder>`の後、リンクしたworktree、切り離したHEADの上も見ます。`cd`か`-C`のパスが変数から来る時も断ります | ほかのブランチの上での同じ操作、gitが無視するファイル、リポジトリの外のファイル、まだコミットが無いリポジトリ、タグだけを送るpush、`default-branch-repos`の一覧のリポジトリ | `AGENT_GUARDS_DEFAULT_BRANCH=off`で、行が在っても外れる。`AGENT_GUARDS_DEFAULT_BRANCH=on`か`default-branch`の行が在るまで動かない |
| パッケージマネージャー (git) | `conventions`のファイルに`package-manager <name>`が在る時に、npm、pnpm、yarn、bunのうち選んでいない物で依存を変える命令。例えば`npm install`、`npm ci`、`yarn add`、引数の無い`yarn`、`bun add`で、`sudo`、`env`、`bash -c`の後ろも見ます。理由に、選んだ物で打つ命令を書きます | スクリプトの実行、`npx`や`pnpm dlx`のようなパッケージを走らせる命令、選んだパッケージマネージャーの全ての命令、その行が無い時の全て | `AGENT_GUARDS_PACKAGE_MANAGER=off` |
| コミットの題 (git) | `conventions`のファイルに`commit-prefixes <prefix> ...`が在る時に、1行目がどの接頭辞でも始まらない`git commit -m`、`--message`、`-F` | 接頭辞で始まる題、新しいメッセージを書かない`--amend`と`--fixup`、エディタを開くコミット、その行が無い時の全て | `AGENT_GUARDS_COMMIT_SUBJECT=off` |
| CI (秘密の書き込みとgit) | `conventions`のファイルに`no-ci`が在る時に、`.github/workflows/`、`.gitlab-ci.yml`、`.circleci/`、`Jenkinsfile`、`azure-pipelines.yml`、`bitbucket-pipelines.yml`、`.travis.yml`、`.drone.yml`、`.buildkite/`、`.husky/`、lefthookのファイル、`.pre-commit-config.yaml`への書き込み。新しいファイルも今在るファイルも、file tool、Codexのパッチ、シェルの書き込みで書く物を断ります。`npx`や`pnpm exec`の後ろも含めて、`husky init`、`husky install`、`lefthook install`、`pre-commit install`も断ります | それらのファイルの削除、ほかのファイルへの書き込み、その行が無い時の全て | `AGENT_GUARDS_CI=off` |
| 新しい依存 (gitと秘密の書き込み) | `conventions`のファイルに`no-new-deps [owner/name ...]`が在る時に、パッケージを名指して依存を足す命令。例えば`npm install <package>`、`pnpm add`、`yarn add`、`bun add`、`pip install`、`python -m pip install`、`uv add`、`uv pip install`、`uv tool install`、`cargo add`、`cargo install`、`go get`、`go install`、`gem install`、`brew install`で、`sudo`と`bash -c`の後ろと`&&`の後も見ます。新しい行がそれを走らせるWrite、Edit、MultiEdit、Codexのパッチも断ります。理由に命令を書き、先に持ち主へ尋ねるように言います | `npm install`、`pnpm install`、`npm ci`、`yarn install`、引数の無い`yarn`、`pip install -r requirements.txt`、`pip install -e .`、`uv sync`、`echo`の後や文の中で触れるだけの物、Markdownのような説明の文書、その行が名指さないリポジトリ、その行が無い時の全て | `AGENT_GUARDS_NO_NEW_DEPS=off` |
| プロセス (削除) | PID 1、PID 0、`-1`のような負のPIDへの`kill` (`-1`は全てのプロセスに信号を送ります)。`ps`がlaunchd、WindowServer、Finder、systemd、sshdのようなシステムのプロセスと答えるPIDへの`kill`。システムのプロセスの名前か、`pgrep`がそれに当てるパターンへの`pkill`と`killall`。ユーザーだけでプロセスを選ぶ`pkill`と`killall`。`Terminal`、`iTerm2`、ghostty、konsoleのような、エージェント自身の窓を閉じるターミナルのアプリを止める命令。`kill $PID`や`kill $(pgrep -f node)`のように変数か命令の置き換えから来る対象。`sudo`と`bash -c`の後ろも見ます | `2>&1`のようなリダイレクトを付けた物も含む、ほかのPIDへの`kill`、`kill $!`、`kill %1`、どの対象への`kill -0`の確かめ、システムのプロセスに当たらないパターンへの`pkill -f`、`killall node` | `AGENT_GUARDS_PROCESSES=off` |

削除の見張りは、同じ命令が先に決めた変数と削除の前に置いた変数を、その値として読むので、`x=~; rm -rf $x`は`rm -rf ~`と同じく断り、`x=build; rm -rf $x`は通します。
どの見張りも、`echo`か`printf`が`-c`もスクリプトのファイルも持たないシェルへパイプで渡す文と、そのシェルの`<<<`の後の文を命令として読むので、`echo 'rm -rf ~' | bash`と`bash <<< 'rm -rf ~'`は断り、`echo 'ls' | bash`は通します。
どの見張りも、`echo`か`printf`が`xargs`へパイプで渡す語を`xargs`が走らせる命令の一部として読むので`echo ~ | xargs rm -rf`を断り、`$'...'`の文字列をbashが作る文として読むので`eval $'rm -rf ~'`も断ります。
削除の見張りは、語を`$IFS`で分けて波括弧を広げるので`{rm,-rf,~}`と`rm${IFS}-rf${IFS}~`を断り、`rm -rf docs/../..`や`rm -rf $(pwd)`のように今のフォルダかその上に届くパスは`rm -rf .`と同じく断ります。
ホームのフォルダに在る鍵の置き場、パスワードの保管場所、ログインの時に起動する物の置き場、シェルの起動とログアウトのファイル、`~/.codex/sessions`、`~/.codex/archived_sessions`、`~/.claude/projects`に在るClaude CodeとCodexの会話の記録 (`rm -rf ~/.aws`、`rm -rf ~/.password-store`、`rm -rf ~/Library/LaunchAgents`、`rm -f ~/.zshrc`、`rm -rf ~/.codex/sessions`)、一時フォルダの外でシステムのフォルダの中に在る置き場 (`rm -rf /usr/local`)、ほかの利用者のホームのフォルダ (`rm -rf /Users/<name>`) に対する`rm`、`mv`、`find -delete`も断ります。`rm -rf .git`は断り、`rm -f .git/index.lock`は通します。
削除の見張りは1つの命令の中の`cd`をたどるため、`cd ~/.codex/sessions && rm -rf 2026`を断ります。`echo x > ~/.codex/sessions/a.jsonl`のように会話の記録へ上書きする命令も断ります。
`find -delete`と同じく、`find`から削除する`xargs`の命令へパイプで渡す形は開始場所で検査するため、`find /tmp -type f | xargs rm`は断り、名前を指定した項目は通します。Python、Perl、Ruby、Node.jsへ渡したコードが`shutil.rmtree`のような削除の呼び出しで会話の記録を消す時も断ります。
削除の見張りは、`bash <<EOF`のようにシェルへ渡すヒアドキュメントの本文を読みます。`python3 -c "open('<record>', 'w')"`のように、インタープリターのコードが会話の記録を書き込み用に開く時も断ります。
`rm -rf /tmp/*`のように一時フォルダ全体を一度に空にする命令も断りますが、AIが`mktemp -d`で作ったフォルダのように名前を指定した項目は通します。

断ったgit、既定のブランチ、パッケージマネージャー、新しい依存、コミットの題、issueとpull requestの題の接頭辞、gitのフックの道具、削除、システム、プロセス、チェーン、他人のリポジトリの命令は、先頭に`!`を付けた同じ命令と一緒に返るので、本当に打つ時は自分で打てます。
Claude Codeでは、先頭に`!`を付けて打った行は本人の命令としてシェルで動きます。
Codexでは、その命令を端末で打ちます。

変数は、Claude Codeでは`~/.claude/settings.json`の`env`に、Codexではシェルの起動ファイルに書きます。

## 設定の見張り

設定の見張りはCodexでは何もしません。
Codexには設定変更の出来事が無いため、共通のフックのファイルに在る`ConfigChange`の登録を読み飛ばします。
Codexはプラグインのフックを起動する時に`PLUGIN_ROOT`を設定し、この変数が在ると設定の見張りはすぐに終わります。

設定の見張りは、`~/.claude/settings.json`と、会話の作業フォルダに在る`.claude/settings.local.json`を読みます。
設定のファイルごとに、保護するkeyの控えを`~/.local/share/agent-guards/settings/`へ書きます。
`ConfigChange`を断った時は、1回だけ知らせる通知を`~/.local/share/agent-guards/settings-notices/`へ書きます。
`XDG_DATA_HOME`を設定している時は、`~/.local/share`の代わりに使います。

設定の見張りは、設定のファイルを書き換えません。
断った`ConfigChange`は、弱くなった設定を今の会話へ読み込ませませんが、保存した変更は次の会話で反映されます。
次の`SessionStart`は弱くなったkeyを知らせ、その後で控えを更新します。
今までのフックが、断った会話の次のシェルの命令、ファイルの読み取り、ファイルの書き換えで、断ったkeyを1回だけ知らせます。
検索やwebの取得のように、どのフックも見ないtoolには知らせません。

Claude Codeは、「Yes, and don't ask again」か`/permissions`で保存した権限の規則について、`ConfigChange`を送りません。
設定の見張りは、次の`SessionStart`でその規則を見つけます。
`AGENT_GUARDS_SETTINGS=off`を設定すると、データのフォルダを作らずに設定の見張りを外します。

## 自分の置き場

3つの一覧のファイルで、このPCの置き場を足せます。
4つ目の一覧のファイルには、自分の物であるGitHubの持ち主を書きます。
置き場の一覧には、1行に1つの置き場を書きます。
`~/`で始まる行はホームのフォルダから数え、`/`を含まない行はどこに在ってもファイルの名前で当て、`#`で始まる行は説明として読み飛ばします。
ファイルが無ければ何も足しません。

| ファイル | 働き |
|---|---|
| `~/.config/agent-guards/secret-paths` | 置き場の中身ごと、読み取りと書き込みを断ります |
| `~/.config/agent-guards/protected-paths` | 置き場の中身ごと、削除と移動と`chmod -R`と、コピーやリンクや`tee`や`dd`やリダイレクトでの上書きと、`git rm`を断ります。そこから読むことと、エージェント自身のfileの道具での書き込みは通します |
| `~/.config/agent-guards/default-branch-repos` | メモのリポジトリのように、わざと既定のブランチで作業するリポジトリを書きます。そこでは既定のブランチの検査が全て通ります。遠くの既定のブランチを消すpushは、そこでも断ります |
| `~/.config/agent-guards/own-owners` | 各行に自分の物であるGitHubのユーザーか組織を書き、ほかの持ち主のリポジトリへの送信を断ります。無ければ、送り先で断る送信はありません |

```
# ~/.config/agent-guards/secret-paths
~/Documents
~/work/keys
*.dump
```

```
# ~/.config/agent-guards/own-owners
your-github-name
your-organization
```

## 自分の決まり

5つ目のファイル`~/.config/agent-guards/conventions`には、自分のプロジェクトに決めた決まりを1行に1つずつ書きます。
各行がその検査を動かし、ファイルか行が無ければ何も断りません。

| 行 | 働き |
|---|---|
| `package-manager <name>` | `<name>`は`npm`、`pnpm`、`yarn`、`bun`のどれかで、ほかの3つで依存を変える命令を断ります |
| `commit-prefixes <prefix> ...` | コミットの題を、どれかの接頭辞で始めさせます。空白を含む接頭辞は引用符で囲みます |
| `title-prefixes <prefix> ...` | 自分のリポジトリへ送るissueとpull requestの題を、どれかの接頭辞で始めさせます。空白を含む接頭辞は引用符で囲みます |
| `title-rejects <pattern> [reason]` | Pythonの正規表現をissueかpull requestの題全体から探します。1行を1つの決まりとして扱い、コンパイルできない正規表現は飛ばします。`"`か`\`を含む正規表現は、一重引用符で囲むと書きやすくなります |
| `no-ci` | CIのファイルと、手元のgitのフックの道具を書かせません |
| `no-new-deps [owner/name ...]` | `pip install requests`のように依存を足す命令とファイルの行を、名指したリポジトリで断ります。名前はGitHubのリモートの`owner/name`と大文字と小文字を区別せずに比べます。名前が無い時は、決まりが効く所の全てで断ります |
| `default-branch` | 既定のブランチの上での編集と、`git add`、`git commit`、`git push`、`git merge`、`git rebase`を、`AGENT_GUARDS_DEFAULT_BRANCH=on`と同じく断ります。`AGENT_GUARDS_DEFAULT_BRANCH=off`は、行が在っても外します |

```
# ~/.config/agent-guards/conventions
package-manager pnpm
commit-prefixes ✨ 🐛 🔧 📝 ✅ 🎨 ⚡ 🔐 🔥 🚚 ⏪
title-prefixes "✨ feat" "🐛 fix" "🔧 refactor" "📝 docs"
title-rejects '(?<![0-9A-Za-z#.-])[0-9]{3}(?![0-9A-Za-z.])' "Say what the number guards instead of the number"
no-ci
no-new-deps your-github-name/your-project
default-branch
```

決まりが効くのは自分のリポジトリです。
GitHubのリモートが`own-owners`の一覧の持ち主だけを指すリポジトリ、GitHubのリモートが無いリポジトリ、どのリポジトリにも無いフォルダがこれに当たります。
ほかの持ち主のプロジェクトのクローンでは、そのプロジェクトのパッケージマネージャー、コミットの書き方、CIを通します。
`own-owners`の一覧が無い時は、どこでも決まりが効きます。
リポジトリを名指した`no-new-deps`の行は、持ち主を問わず、GitHubのリモートがそのどれかであるクローンだけで効きます。
`default-branch`の行は、変数と同じく全てのリポジトリで効き、`default-branch-repos`の一覧のリポジトリだけを外します。

`XDG_CONFIG_HOME`を設定していると、ファイルは`$XDG_CONFIG_HOME/agent-guards/`に置きます。

## 記録

命令を調べるフックは既定では何も書きません。
設定の見張りは、上の説明のとおり、保護するkeyの控えと1回だけ知らせる通知を書きます。
`AGENT_GUARDS_RECORD=on`にすると、断るたびに、時刻、フック、断った種類の1行を`~/.local/share/agent-guards/refusals.log`に足します。
その行は命令も値も持ちません。

## 必要な物

| 必要な物 | 使う所 |
|---|---|
| Python 3 | 全てのフック。無いと、全てのフックが毎回断り、Python 3を入れるかフックを外すように言います |
| `bash` | フックの起動 |
| `git` | コミットでステージした変更と、`gh`の送信かpushを打つクローンのリモートの読み取り |
| `ps`と`pgrep` | `kill`、`pkill`、`killall`が名指すプロセスを調べる。無いと、それらの命令はエージェントの許可の決まりへ進みます |

## 読む物と動かす物と送る物

- Claude CodeやCodexがシェルの命令とファイルの読み取りと書き換えの前に送る出来事、`gh`の命令が名指す本文のファイル、コミットの前のステージした変更と`git add`が名指すファイル、書き込みが名指す各ファイルの名前の数、rebaseしているブランチを示すリポジトリの`.git`のファイル、4つの一覧のファイル、`conventions`のファイル、`git commit -F`が名指すファイルの1行目を読みます。Claude Codeでは、設定の見張りが`~/.claude/settings.json`と作業フォルダの`.claude/settings.local.json`も読みます。通知が在る時は、今までのフックが出来事の会話に対応する1回だけの通知を読みます
- コミットのリポジトリで`git rev-parse`、`git diff`、`git ls-files`を動かし、`gh`の送信かpushを打つクローンでリモートを読むために`git config`、`git symbolic-ref`、`git remote get-url`を動かします。ブランチを消すpushの既定のブランチと、強制で消すブランチを持つほかのブランチを読むために`git symbolic-ref`、`git rev-parse`、`git for-each-ref`を動かし、`kill`、`pkill`、`killall`が名指すプロセスを調べるために`ps`と`pgrep`を動かします。`AGENT_GUARDS_DEFAULT_BRANCH=on`の時か`default-branch`の行が在る時は、ファイルの編集ごとと、add、commit、push、merge、rebaseごとに、そのリポジトリで`git rev-parse`、`git symbolic-ref`、`git config`、`git check-ignore`も動かします。`conventions`のファイルと`own-owners`の一覧が在る時か、リポジトリを名指した`no-new-deps`の行が在る時は、決まりで断るかもしれないリポジトリのリモートを読むために`git config`を動かします。ほかは何も動かしません
- どこにも何も送りません。設定の見張りは、保護するkeyの控えと1回だけ知らせる通知をデータのフォルダへ残します。ほかのフックは、`AGENT_GUARDS_RECORD=on`にしない限り何も残しません
- フックを持つプラグインはOpenAIのプラグインの公式ディレクトリに載せられないので、載せていません。このマーケットプレイスから入れます

各フックが従う決まりは[仕組み](docs/how-it-works.ja.md)にあります。

## ライセンス

MIT
