# Agent Guardsの仕組み

[English](how-it-works.md) · 日本語

Claude CodeとCodexは、シェルの命令とファイルの読み取りと書き換えの前に各フックを起動し、呼び出しをJSONで標準入力に渡します。
フックは、断る時は理由を付けた拒否の判断を出します。
設定の通知を1回だけ出すこともあり、拒否も通知も無い時は何も出しません。
許可の判断は出さないので、断らなかった呼び出しも、エージェント自身の許可の決まりを通ります。
全てのフックは1つのPythonのファイル`hooks/lib/agent_guards.py`を使い、各`hooks/<name>.sh`がフックの名前を渡して起動します。
4つのフックは同じプロセスの中で2つ以上の検査を回すので、検査ごとにプロセスを起動しません。
各検査は自分の変数で外れ、検査が全て外れたフックはすぐに終わります。
既定のブランチの検査だけは逆で、`AGENT_GUARDS_DEFAULT_BRANCH=on`を設定するか、`conventions`のファイルに`default-branch`の行を書くまで動きません。
`AGENT_GUARDS_DEFAULT_BRANCH=off`は、行が在っても既定のブランチの検査を外します。
自分の決まりの検査は、`conventions`のファイルに選んだ物を書くまで何も断りません。

| フック | 検査 | 動く時 | 外す変数 |
|---|---|---|---|
| `secret-read.sh` | 秘密の読み取り | シェルの命令とRead toolの前 | `AGENT_GUARDS_SECRET_READ=off` |
| `secret-write.sh` | 秘密の書き込み | シェルの命令、Write、Edit、MultiEdit、NotebookEditのtool、Codexの`apply_patch`の前 | `AGENT_GUARDS_SECRET_WRITE=off` |
| `secret-write.sh` | ハードリンク | 秘密の書き込みと同じ呼び出しの前 | `AGENT_GUARDS_HARD_LINKS=off` |
| `secret-write.sh` | 起動ファイルの鍵 | 秘密の書き込みと同じ呼び出しの前 | `AGENT_GUARDS_STARTUP_KEYS=off` |
| `secret-write.sh` | 既定のブランチでの編集 | Write、Edit、MultiEdit、NotebookEditのtool、Codexの`apply_patch`の前 | `AGENT_GUARDS_DEFAULT_BRANCH=off`で、行が在っても外れる。`AGENT_GUARDS_DEFAULT_BRANCH=on`か`default-branch`の行が在るまで動かない |
| `secret-write.sh` | CIのファイル | `conventions`のファイルに`no-ci`が在る時の、秘密の書き込みと同じ呼び出しの前 | `AGENT_GUARDS_CI=off` |
| `secret-write.sh` | ファイルの中の新しい依存 | `conventions`のファイルに`no-new-deps`が在る時の、Write、Edit、MultiEditのtoolとCodexの`apply_patch`の前 | `AGENT_GUARDS_NO_NEW_DEPS=off` |
| `onepassword.sh` | 1Password | シェルの命令の前 | `AGENT_GUARDS_ONEPASSWORD=off` |
| `outbound.sh` | 外へ送る文 | シェルの命令の前 | `AGENT_GUARDS_OUTBOUND=off` |
| `outbound.sh` | チェーン | シェルの命令の前 | `AGENT_GUARDS_CHAIN=off` |
| `outbound.sh` | 他人のリポジトリ | シェルの命令の前 | `AGENT_GUARDS_OTHER_REPOS=off` |
| `outbound.sh` | 題の接頭辞 | `conventions`のファイルに`title-prefixes`が在る時の、シェルの命令の前 | `AGENT_GUARDS_TITLE_PREFIX=off` |
| `outbound.sh` | 題の拒否 | `conventions`のファイルに`title-rejects`が在る時の、シェルの命令の前 | `AGENT_GUARDS_TITLE_REJECTS=off` |
| `git.sh` | git | シェルの命令の前 | `AGENT_GUARDS_GIT=off` |
| `git.sh` | 既定のブランチでのgitの命令 | シェルの命令の前 | `AGENT_GUARDS_DEFAULT_BRANCH=off`で、行が在っても外れる。`AGENT_GUARDS_DEFAULT_BRANCH=on`か`default-branch`の行が在るまで動かない |
| `git.sh` | 新しい依存 | `conventions`のファイルに`no-new-deps`が在る時の、シェルの命令の前 | `AGENT_GUARDS_NO_NEW_DEPS=off` |
| `git.sh` | パッケージマネージャー | `conventions`のファイルに`package-manager`が在る時の、シェルの命令の前 | `AGENT_GUARDS_PACKAGE_MANAGER=off` |
| `git.sh` | コミットの題 | `conventions`のファイルに`commit-prefixes`が在る時の、シェルの命令の前 | `AGENT_GUARDS_COMMIT_SUBJECT=off` |
| `git.sh` | gitのフックの道具 | `conventions`のファイルに`no-ci`が在る時の、シェルの命令の前 | `AGENT_GUARDS_CI=off` |
| `delete.sh` | 削除 | シェルの命令の前 | `AGENT_GUARDS_DELETE=off` |
| `delete.sh` | システム | シェルの命令の前 | `AGENT_GUARDS_SYSTEM=off` |
| `delete.sh` | プロセス | シェルの命令の前 | `AGENT_GUARDS_PROCESSES=off` |
| `settings.sh` | 設定 | Claude Codeの`SessionStart`と`ConfigChange` | `AGENT_GUARDS_SETTINGS=off` |

## 設定の見張り

設定の見張りはCodexでは何もしません。
Codexには設定変更の出来事が無いため、共通のフックのファイルに在る`ConfigChange`の登録を読み飛ばします。
Codexはプラグインのフックを起動する時に`PLUGIN_ROOT`を設定し、この変数が在ると設定の見張りはすぐに終わります。

`ConfigChange`は、`user_settings`と`local_settings`について、変更したファイルと最後の控えを比べます。
出来事がパスを持たない時、利用者の設定は`~/.claude/settings.json`を使います。
手元の設定は、会話の作業フォルダに在る`.claude/settings.local.json`です。
`project_settings`、`policy_settings`、`skills`は、データのフォルダを作らずに読み飛ばします。

| 保護するkey | 弱くなったと判断する変更 |
|---|---|
| `disableAllHooks` | `true`にする |
| `permissions.deny`、`permissions.ask` | 控えに在る規則を消す |
| `hooks` | 出来事ごとに正規化したJSONで比べ、控えに在る項目を消すか変える |
| `permissions.defaultMode` | `dontAsk`か`plan`から、`default`か`manual`、`acceptEdits`、`auto`を経て、`bypassPermissions`へ近づける |
| `sandbox.enabled`、`sandbox.failIfUnavailable` | 有効なsandboxを無効にするか消す。または、使えない時に失敗する設定を`true`から`false`にする |
| `sandbox.allowUnsandboxedCommands`、`sandbox.autoAllowBashIfSandboxed`、`sandbox.filesystem.disabled` | `true`にする |
| `sandbox.excludedCommands` | 項目を足す |
| `skipDangerousModePermissionPrompt`、`enableAllProjectMcpServers` | `true`にする |
| `permissions.disableBypassPermissionsMode` | 控えに在ったkeyを消す |
| `permissions.allow` | `*`か、`Bash`、`Edit`、`Write`、`MultiEdit`、`NotebookEdit`だけの規則を足す。中身が`*`、`**`、`/**`、`//**`、`~/**`、`./**`の規則も含む |
| `env` | 大文字と小文字を区別せず、値が`off`である`AGENT_GUARDS_*`の項目を足す |
| `enabledPlugins` | `agent-guards@...`の項目を`false`にするか、`true`だった項目を消す |

初めて読めた内容は控えになり、何も出力しません。
設定を強くする変更と関係しない変更は、控えを置き換えます。
設定を弱くする変更は終了値2で断り、会話へ1回だけ知らせる通知を書き、debug logへkeyを出し、控えを変えません。
JSONとして読めないファイルも同じく断り、控えを変えません。
内部の予期しないerrorは変更を通してdebug logへ出します。見張りの不具合で、その後の設定変更を全て止め続けないためです。

`SessionStart`では、`~/.claude/settings.json`と、作業フォルダの`.claude/settings.local.json`が在れば読みます。
控えより弱くなったファイルとkeyを知らせ、agent-guardsがファイルを変えていないことを伝えた後、控えを置き換えます。
弱くなったkeyを見つけた時だけ`additionalContext`を出します。

`ConfigChange`を断った後は、今までのフックが、同じ会話の次のシェルの命令、ファイルの読み取り、ファイルの書き換えで、断ったkeyを知らせます。
通知を1回だけ取得し、権限の判断を変えずに`additionalContext`へ足します。
検索やwebの取得のように、どのフックも見ないtoolには知らせません。
「Yes, and don't ask again」か`/permissions`で保存した規則には`ConfigChange`が無いため、次の`SessionStart`で見つけます。

設定の見張りは、設定のファイルを書き換えません。
断った変更は保存されたままで、次の会話から反映され、`SessionStart`が知らせます。
控えは`$XDG_DATA_HOME/agent-guards/settings/`へ書きます。`XDG_DATA_HOME`が無い時は`~/.local/share/agent-guards/settings/`を使います。
通知は隣の`settings-notices/`へ書きます。
フォルダのmodeは700、ファイルのmodeは600で、同じフォルダの一時ファイルから置き換えます。
`AGENT_GUARDS_SETTINGS=off`を設定した時は、データのフォルダを作りません。

## 命令の読み方

フックは、シェルが分けるのと同じように命令を読みます。
`;`、`&&`、`||`、`|`、`&`、括弧、改行で命令を区切り、区切った1つずつを読みます。
先頭の変数の代入と、`sudo`、`doas`、`env`、`command`、`builtin`、`nohup`、`nice`、`time`、`timeout`、`exec`の語をそのオプションごと飛ばすので、`sudo rm -rf /`は`rm`として読みます。
値を取るオプションは値ごと飛ばすので、`sudo -u root rm -rf /`、`nice -n 10 rm -rf /`、`env -C /tmp rm -rf ~`も`rm`として読みます。
`if`、`then`、`else`、`elif`、`do`、`while`、`until`、`!`、`coproc`のシェルの語も飛ばすので、`if`、`while`、`until`、`for`の本体、`else`と`elif`の枝、`!`と`coproc`の後ろの命令も、その命令として読みます。
`env -S`の後の文字列は、envが分けるのと同じく、後に続く語として読みます。
`bash -c`、`sh -c`、`zsh -c`、`eval`の後の文と、`xargs`が走らせる命令と、`find`の`-exec`、`-execdir`、`-ok`、`-okdir`の後の命令と、`watch`が走らせる文は、3段まで別の命令として読みます。
`echo`か`printf`が、`-c`もスクリプトのファイルも持たない`bash`、`sh`、`zsh`へパイプで渡す文と、そのシェルの`<<<`の後の文も、同じ3段の中で別の命令として読むので、`echo 'rm -rf ~' | bash`は`rm -rf ~`として読みます。
`echo`か`printf`が`xargs`へパイプで渡す語は、`xargs`が走らせる命令に加えて読むので、`echo ~ | xargs rm -rf`は`rm -rf ~`として読みます。
`$'...'`の文字列は、bashがその中の`\`の書き方から作る文として読むので、`eval $'rm -rf ~'`は`eval 'rm -rf ~'`として読みます。
`$(...)`の置き換え、バッククォートの置き換え、`<(...)`と`>(...)`のプロセスの置き換えの文も、二重引用符の中でも、同じ3段の中で別の命令として読みます。`$((...))`は計算として扱い、単一引用符の中と`#`のコメントの後の文は読みません。
`bash`、`sh`、`zsh`、`dash`、`ksh`へ渡すヒアドキュメントの本文は命令として読みます。ほかのプログラムへ渡す本文は読みません。
`~`、`$HOME`、`${HOME}`はホームのフォルダにし、`~name`は利用者`name`のホームのフォルダにし、それ以外の変数と命令の置き換えは分からない物として残します。
削除の見張りは、bashと同じように語を`$IFS`で分けて波括弧を広げるので、`rm${IFS}-rf${IFS}~`と`{rm,-rf,~}`は`rm -rf ~`として読み、`$(pwd)`、`` `pwd` ``、`$PWD`は今のフォルダとして読みます。
削除の見張りは、同じ命令が先に決めた変数と削除の前に置いた変数も、その値として読むので、`x=~; rm -rf $x`は`rm -rf ~`として読み、`x=build; rm -rf $x`は通します。
bashは命令の語を、その前に置いた変数を決める前に展開するので、書いたままの語でも判定し、`HOME=/tmp/x rm -rf $HOME`も断ります。

## 秘密の読み取り

フックは、読む命令が受け取るファイルを見ます。
読む命令は`cat`、`head`、`tail`、`less`、`more`、`grep`、`rg`、`sed`、`awk`、`jq`、`cut`、`sort`、`diff`、`base64`、`source`とソースの中のほかの読む命令で、`<`の後のファイルと、`cp`、`scp`、`rsync`の元のファイルも見ます。
`grep`、`rg`、`sed`、`awk`、`jq`では、最初の語はファイルではなく検索の形かプログラムです。
`python`、`node`、`ruby`、`perl`、`php`、`bun`、`deno`では、`-c`か`-e`の後のコードの中の引用した文字列を見ます。
Read toolでは`file_path`を見ます。

| 秘密のファイルになる時 | 例 |
|---|---|
| 名前が`.env`か、`.env.`で始まる。ただし`.example`、`.sample`、`.template`で終わる名前と`.env.test`は除く | `.env`、`.env.local`、`.env.production` |
| 秘密鍵か、`.pem`、`.key`、`.p12`、`.pfx`、`.token`、`.secret`、`.private`で終わる | `id_ed25519`、`server.pem` |
| 名前に`_token`か`_key`を含み、ソースコードではない | `api_token.txt`、`service_key.json` |
| `secrets`か`.secrets`という名前のフォルダの中に在る | `secrets/api.txt` |
| 認証のファイルかシェルの履歴 | `~/.aws/credentials`、`~/.npmrc`、`~/.netrc`、`~/.git-credentials`、`~/.docker/config.json`、`~/.kube/config`、`~/.pgpass`、`~/.zsh_history`、`~/.config/gcloud/`と`~/.azure/`と`~/.gnupg/`の中のファイル |
| macOSのアプリの個人データ | `~/Library`の`Keychains`、`Messages`、`Mail`、`Calendars`、`Safari`、`Cookies`、`Group Containers`の中のファイルと、`~/Library/Application Support`のChrome、Firefox、1Password、連絡先のフォルダ |
| Claude Codeの会話の記録 | `~/.claude/history.jsonl`、`~/.claude/projects/*/*.jsonl` |
| `secret-paths`の一覧に在る | `~/Documents` |

読む命令のファイルが`cat "$FILE"`や`cat $(find . -name '*.key')`のように変数か命令の置き換えの時は、何を読むか分からないので断ります。
`xargs`が読む命令にファイルを渡す時は、命令のどれかの語が秘密のファイルなら断ります。
`find -exec`が見つけたファイルを`{}`で読む命令に渡す時は、`find . -name .env -exec cat {} \;`のように`find`の命令のどれかの語が秘密のファイルなら断ります。

## 秘密の書き込み

フックは、秘密の読み取りのフックが秘密と数えるファイルへの書き込みを断ります。
`secret-paths`の一覧の置き場も含みます。
これらのファイルはgitに無いことが多く、上書きすると戻せません。

| 所 | 見る物 |
|---|---|
| シェルの命令 | `>`、`>>`、`>\|`、`&>`、`>&`の後のファイル、`tee`が書くファイル、`cp`、`mv`、`install`、`ln`、`rsync`、`scp`の最後のファイル、`sed -i`と`perl -i`のファイル、`truncate`のファイル、`dd`の`of=` |
| Write、Edit、MultiEditのtool | `file_path` |
| NotebookEditのtool | `notebook_path` |
| Codexの`apply_patch` | パッチの中の`*** Add File:`、`*** Update File:`、`*** Delete File:`、`*** Move to:`の後のファイル |

`2>&1`のように出力を別の出力へ向ける形はファイルではありません。
`echo x > "$OUT"`のように書く先が変数か命令の置き換えから来る書き込みは通します。
そうしたファイルは、秘密のファイルよりも一時のファイルであることがずっと多いためです。

## ハードリンク

1つのファイルは、`ln`で作る別名 (ハードリンク) を持てます。
1つの名前から書くと全ての名前のファイルが変わるので、`notes.txt`のような害の無い名前から`.env`を上書きでき、名前だけでは中身が分かりません。
検査は、名前を2つ以上持つ普通のファイルへの書き込みを断ります。

| 所 | 見る物 |
|---|---|
| シェルの命令 | `>`、`>>`などの書き先のファイルと、名前の先のファイルへ書く`tee`、`cp`、`scp`、`truncate`、`dd`の`of=`が書くファイル |
| Write、Edit、MultiEdit、NotebookEditのtool | `file_path`と`notebook_path` |
| Codexの`apply_patch` | パッチが足すか変えるファイル |

`mv`、`ln`、`install`、`rsync`、`sed -i`、`perl -i`は名前を新しいファイルに置き換え、ほかの名前を元のまま残すので通します。
まだ無いファイルと、名前の数を読めないファイルは通し、シンボリックリンクは指す先のファイルで判断します。
断る時は、`cp`で名前が1つのファイルへ写し、そちらへ書くように言います。
Linuxのpnpmのように`node_modules`のファイルを共有の置き場へリンクする道具では、そこでの書き換えも断ります。

## 起動ファイルの鍵

検査は、シェルの起動ファイルへ書く中身を読み、鍵を断ります。

| 起動ファイル | 例 |
|---|---|
| 名前で決まるzshとbashの起動ファイル。置き場は問わない | ホームのフォルダかdotfilesのフォルダの`.zshrc`、`.zprofile`、`.zshenv`、`.zlogin`、`.bashrc`、`.bash_profile`、`.bash_login`、`.profile` |
| fishの設定 | `fish`という名前のフォルダの`config.fish` |
| chezmoiの元の名前で置いた同じファイル | `dot_zshrc`、`private_dot_zshrc.tmpl`、`dot_config/fish/config.fish` |

| 所 | 読む物 |
|---|---|
| Write tool | `content` |
| Edit toolとMultiEditの各編集 | `new_string` |
| Codexの`apply_patch` | パッチがファイルへ足す行 |
| 起動ファイルへ書くシェルの命令 | `echo 'export FOO_TOKEN=abc' >> ~/.zshrc`のような命令の全体 |

| 断る物 | 通す物 |
|---|---|
| 名前が`_KEY`、`_TOKEN`、`_SECRET`、`_PASSWORD`で終わり、値をそのまま書いた、zshとbashの`export NAME=value`と、fishの`set -x NAME value`か`set -gx NAME value` | `"$(security find-generic-password -s NAME -w)"`、`$OTHER`、`${OTHER}`のように起動の時に読む値、空の値、`REPLACE_ME`、`CHANGEME`、`TODO`、`xxx`のような置き換え用の値、コメントにした行 |
| 外へ送る文の検査が知るGitHubやAWSの鍵などの形。どの行に在っても断る | 鍵の形を持たない行 |

断る時はファイルと、変数か鍵の種類を出し、値は出しません。
値はmacOSのキーチェーンや1Passwordのような秘密の置き場に控え、起動の時に読むように言います。
このマーケットプレイスのsecure-dotfileのプラグインは、そうした値を移します。

## 1Password

フックは、1PasswordのCLIの全ての`op`の命令を読みます。
`&&`、`;`、パイプの後と、`bash -c`と`eval`の中と、`$(...)`とバッククォートの中も読みます。
1Passwordに控えた値を出さず、何も消さない命令だけを通します。

| 通す物 | 理由 |
|---|---|
| `op whoami`、`op account list`、`op vault list`、`op item list`、`op document list` | 名前とIDを出し、控えた値は出さない |
| `op document create`、`op document edit` | `.env`のようなファイルを、中身を出さずに控える |
| `op --version`、`op help`、`op`だけ | CLI自身の文を出す |

ほかの`op`の命令は全て断ります。
値は多くの命令と指定から出るためです。
例えば`op read`、`op item get` (`--reveal`のほか`--format json`、`--otp`、`--share-link`でも出す)、`op document get`、`op run`、`op inject`、セッションのトークンを出す`op signin`です。
`op item create`と`op item edit`も断ります。
命令の行に書いた値が会話に残るためです。
消す命令は、保管庫の項目を消すので断ります。
命令を読む前に、全体の指定`--account`、`--config`、`--encoding`、`--format`、`--session`を値ごと飛ばします。
断った命令は先頭に`!`を付けた形で返しません。
自分で打った`!`の命令が出した値も会話に入るためで、エージェントの外の端末で打ってください。

## 外へ送る文

フックは、文を送るか記録する命令を見ます。
対象は、作る、コメントする、直す、レビューする、閉じる`gh issue`、`gh pr`、`gh release`、`gh gist`の命令と、全ての`gh api`の命令と、`git commit`です。
次の所に鍵の形の値が無いかを調べます。

| 所 | 読む物 |
|---|---|
| 命令の行 | 命令の全体。文と一緒に外へ出るため |
| 本文のファイル | `--body-file`、`-F`、`--notes-file`の後のファイル、`gh api`の`-F field=@file`と`--input`、`git commit -F` |
| コミット | ステージした変更、`-a`かpathを付けた時の作業中の変更、同じ命令の前の`git add`が名指すファイル |

| 鍵の形 | |
|---|---|
| 決まった前置きを持つトークン | GitHub、npm、Anthropic、AWS、GitLab、Google、Slack、Stripe、PyPI、Hugging Face、DigitalOcean、Shopify、Linear、Doppler、SendGrid、OpenAI |
| ほかの形 | 秘密鍵の塊、`Authorization`ヘッダーの中のパスワード、URLの中のパスワード |

決まった前置きを持つ形は、gitleaks (MIT) の既定の規則に倣っています。
断る時は鍵の種類とファイルと行を出し、値は出しません。
`--body "$(cat file)"`、`--body -`、変数で名指した本文のファイル、ほかの命令から作ったコミットの文のように読めない文は断り、`--body-file <path>`か`git commit -F <path>`の形を示します。
命令の中に書いたヒアドキュメントから作った文は、文が命令に在るので読みます。

## チェーン

検査は、署名した取引をこのPCの外のチェーンへ送る命令を断ります。
送った取引は取り消せないためです。

| 送る命令 | 例 |
|---|---|
| `cast send`と`cast publish`。`cast s`と`cast p`も同じ | `cast send 0xabc "f()" --rpc-url https://rpc.example.org` |
| `cast rpc`で送る`eth_sendRawTransaction`と`eth_sendTransaction` | `cast rpc eth_sendRawTransaction 0x02f8 --rpc-url https://rpc.example.org` |
| `cast erc20-token`の`transfer`、`approve`、`mint`、`burn` | `cast erc20-token transfer 0xabc 0xdef 1 --rpc-url https://rpc.example.org` |
| `--broadcast`付きの`forge script`と、`forge create` | `forge script script/Deploy.s.sol --broadcast --rpc-url https://rpc.example.org` |
| `hardhat ignition deploy`。`npx`、`pnpm`、`yarn`、`bunx`、`npm exec`を通しても同じ | `npx hardhat ignition deploy ignition/modules/A.ts --network sepolia` |

送り先は、castの`--rpc-url`と`-r`、forgeの`--rpc-url`と`--fork-url`と`-f`、命令の前に書いた`ETH_RPC_URL=`から読みます。
URLが`http`、`https`、`ws`、`wss`を使い、ユーザー名とパスワードを持たず、ホストが`127.0.0.1`、`localhost`、`::1`の時に通します。
送り先の無い命令、変数で渡した送り先、`--rpc-url sepolia`のような`foundry.toml`の名前、`--flashbots`付きの`cast`は、このPCの中に留まるかを確かめられないので断ります。
Hardhatの配備は、`hardhat`と`localhost`のネットワークと`--network`の無い時は通し、`--network`か`HARDHAT_NETWORK=`がほかのネットワークを名指す時は断ります。
`cast call`、`cast mktx`、`cast wallet sign`、`--broadcast`の無い`forge script`のように、読むだけの命令と送らない署名は通します。
RPCのURLのpathはAPIの鍵を持つことがあるので、断る時はホストだけを出してURLの全体は出さず、先頭に`!`を付けた同じ命令で終えます。

## 他人のリポジトリ

検査は、自分の物でない持ち主のリポジトリへの送信を断ります。
送った物はすぐに公開され、取り消せないためです。
自分の物であるGitHubのユーザーと組織を`~/.config/agent-guards/own-owners`から1行に1つずつ読み、大文字と小文字を区別せずに比べます。
ファイルが無いか持ち主が1つも無い時は、どれが自分のリポジトリか分からないので、何も断りません。

| 送信 | 持ち主を読む所 |
|---|---|
| `gh issue create`、`gh pr create`、`gh issue comment`、`gh pr comment`、`gh pr review` | `-R`か`--repo`、`GH_REPO`、引数に渡したissueかpull requestのURL |
| 題か本文か添付を変える`gh issue edit`と`gh pr edit`と、コメントを付けた`gh issue close`と`gh pr close` | 同上 |
| `repos/<owner>/<name>/...`へのPOST、PATCH、PUT、DELETEか、指定の無いままフィールドを持つ`gh api` | エンドポイント |
| `git push` | 送る先のリモートのURL。名指したリモート、`--repo`、ブランチのpushのリモートの順に読み、無ければ`origin` |

| 持ち主を問わず断る物 | 理由 |
|---|---|
| `gh api graphql`のmutationと、検査が読めないquery | 送り先をIDで名指す |
| 変数で渡したリポジトリ、エンドポイント、リモート | 誰のリポジトリか分からない |

`-R`の無い`gh`の送信は、ghがクローンのリモートから選ぶリポジトリへ届き、フォークでは上流になります。
`gh repo set-default`で選んだリモートか、選んでいない時はどれかのリモートが一覧の外の持ち主を名指す時は断り、`-R`でリポジトリを名指すように言います。
読むだけの命令、ラベルと担当の変更、コメントの無いcloseは通します。
リモートを読むため、クローンの中で`git config`、`git symbolic-ref`、`git remote get-url`を走らせます。
断る時は、先頭に`!`を付けた同じ命令で終えます。

## git

| 断る物 | 理由 |
|---|---|
| `--force`、`-f`、`--force-with-lease`、`--force-if-includes`、`+`の付いた参照を持つ`git push` | 遠くのブランチの履歴を上書きする |
| 全てのgitの命令の`--no-verify`と`git commit -n` | リポジトリの検査を飛ばす |
| `git reset --hard` | コミットしていない作業を捨てる |
| `-f`を持ち`-n`を持たない`git clean` | 追跡していないファイルを消す |
| `--`、`.`、`-f`、`--force`、`--discard-changes`を持つ`git checkout`と`git switch` | コミットしていない変更を捨てる |
| `--staged`を持たないか、`--worktree`を持つ`git restore` | コミットしていない変更を捨てる |
| 遠くのリポジトリの既定のブランチを消すpush。例は`git push origin --delete main`、`git push origin -d main`、`git push origin :main`、`git push origin :refs/heads/main`で、どのブランチから打っても断る | 既定のブランチが、そこで作業する全員の手元から消える |
| コミットがほかに無いか状態を読めないブランチの`git branch -D`、`git branch --delete --force`、`git branch -df`は、Claude Codeでは本人に確認し、Codexでは拒否する | 許可すると、ほかのブランチに無いコミットが消える。`git branch -d`なら、取り込んでいないブランチをgit自身が断る |

遠くのリポジトリの既定のブランチは、その`refs/remotes/<remote>/HEAD`が指すブランチです。
それが無い時は、`main`と`master`と`init.defaultBranch`の値を既定のブランチとみなします。
ほかのブランチを消すpushは通ります。
ほかの手元のブランチか既定のブランチが先端を持つ時、リモート追跡ブランチが先端を持つ時、またはスカッシュマージされて変更したファイルが既定のブランチと同じ内容である時は、ブランチの強制削除を通します。
スカッシュマージの検査は、既定のブランチとのマージベースを求め、その後に対象のブランチが変えたファイルを列挙し、既定のブランチに在る同じファイルと比べます。
消すブランチを判別できない時、既定のブランチの参照が無い時、またはgitの呼び出しが失敗した時は、Claude Codeでは本人に確認し、Codexでは拒否します。
gitの検査は、エージェントが命令を打つフォルダから`cd <folder>`と`git -C <folder>`をたどり、命令が動くリポジトリを決めます。

## 既定のブランチ

`AGENT_GUARDS_DEFAULT_BRANCH=on`を設定するか、`conventions`のファイルに`default-branch`の行を書くと、gitのフックと秘密の書き込みのフックが、リポジトリの既定のブランチを取り出した状態での変更を断ります。
作業は専用のブランチで始まり、プルリクエストを通って既定のブランチに入ります。
変数も行も無い時、この検査は何もしないので、agent-guardsを更新しても、今既定のブランチでしている作業が急に断られることはありません。
`AGENT_GUARDS_DEFAULT_BRANCH=off`は、行が在ってもこの検査を外します。行は変数と同じく、自分のリポジトリに限らず全てのリポジトリで効きます。

| 断る物 | 通す物 |
|---|---|
| 取り出したブランチが既定のブランチであるリポジトリかリンクしたworktreeの中で、gitが無視しないファイルを変えるWrite、Edit、MultiEdit、NotebookEditのtoolとCodexのパッチ。新しいファイルも追跡済みのファイルも断る | ほかのブランチや切り離したHEADの上での同じ編集、gitが無視するファイル (`git check-ignore`で読む)、`.git`の中のファイル、どのリポジトリにも無いファイル、ほかのブランチを取り出したサブモジュールのファイル、まだコミットが無いリポジトリでの編集 |
| 既定のブランチの上での`git add`、`git commit`、`git push`、`git merge`、`git rebase`。命令を打つフォルダでも、`git -C <folder>`でも、`cd <folder>`の後でも断る | ほかのブランチの上での同じ命令、タグだけを送るpush (`--tags`、`tag <name>`、`refs/tags/<name>`、ブランチでなくタグである名前)、ほかの全てのgitの命令 |
| どのブランチにも乗っていない切り離したHEADの上での同じ5つの命令。rebaseの途中は、rebaseしているブランチで判断する | |
| `cd`か`-C`のパスが変数か命令の置き換えから来る時の同じ5つの命令。ブランチを読めないため | |

リポジトリの既定のブランチは、上の遠くのリポジトリと同じく、`refs/remotes/origin/HEAD`か、`main`と`master`と`init.defaultBranch`から決めます。
メモのリポジトリのように、わざと既定のブランチで作業するリポジトリは、agent-guardsの設定のフォルダの`default-branch-repos`に書きます。そこでは既定のブランチの検査が全て通ります。
遠くの既定のブランチを消すpushは、そこでもgitの検査が断ります。
断る時は、`git switch -c feat/<topic>`のように先にブランチを作るよう伝え、断った命令を先頭に`!`を付けて返すので、本人が自分で打てます。

## 自分の決まり

agent-guardsの設定のフォルダの`conventions`のファイルには、自分で決めた決まりを1行に1つずつ書き、各行がその検査を動かします。
`#`で始まる行、知らない行、書いていない行、ファイルが無い時は何も選ばないので、書くまで検査は何も断りません。

| 行 | 検査 | 断る物 | 通す物 |
|---|---|---|---|
| `package-manager <name>`。`<name>`は`npm`、`pnpm`、`yarn`、`bun`のどれか | パッケージマネージャー | ほかの3つで依存を変える命令。install、ci、add、update、removeと、`npm i`や`npm un`のような短い形と、引数の無い`yarn`で、`sudo`、`env`、`bash -c`の後ろも見ます。パッケージを名指すinstallはaddとして読みます。理由に、`npm install left-pad`に対する`pnpm add left-pad`のように、選んだ物で打つ命令を書きます | スクリプトの実行 (`npm run`、`npm test`、`yarn run`、`bun run`)、パッケージを走らせる命令 (`npx`、`npm exec`、`pnpm dlx`、`bunx`)、`--version`と`--help`、選んだパッケージマネージャーの全ての命令 |
| `commit-prefixes <prefix> ...` | コミットの題 | `-m`、`--message`、`-F`、`--file`で渡したメッセージの1行目が、どの接頭辞でも始まらない`git commit`。題として読むのは最初の`-m`だけです。引用符で囲んだ接頭辞には空白を含められます | 接頭辞で始まる題、新しいメッセージを書かない`--amend`と`--fixup`と`--squash`、エディタを開くコミット、`-F -`で標準入力から読むメッセージ、変数から来るメッセージ。変数から来るメッセージは、外へ送る文の検査が読めない物として断ります |
| `title-prefixes <prefix> ...` | 題の接頭辞 | `gh issue create`、`gh pr create`、それぞれの`edit`、対応するissueとpull requestの送り先への`gh api`で、自分のリポジトリへ送る題がどの接頭辞でも始まらない物。先頭の空白は無視し、引用符で囲んだ接頭辞には空白を含められます | 接頭辞で始まる題、題を渡さないかファイルやエディタから読む命令、ほかの持ち主のリポジトリへの送信、その行が無い時の全て |
| `title-rejects <pattern> [reason]` | 題の拒否 | 同じ命令で自分のリポジトリへ送るissueかpull requestの題全体に、Pythonの正規表現が一致する物。1行を1つの決まりとして扱い、最初に一致した行の理由だけを示します。`"`か`\`を含む正規表現は、一重引用符で囲むと書きやすくなります | コンパイルできる正規表現のどれにも一致しない題、題を渡さないかファイルやエディタから読む命令、ほかの持ち主のリポジトリへの送信、その行が無い時の全て、正規表現をコンパイルできない行 |
| `no-ci` | CIのファイル | file tool、Codexのパッチ、シェルの書き込みで、`.github/workflows/`、`.gitlab-ci.yml`、`.circleci/`、`Jenkinsfile`、`azure-pipelines.yml`、`bitbucket-pipelines.yml`、`.travis.yml`、`.drone.yml`、`.buildkite/`、`.husky/`、`lefthook.yml`とその別の名前、`.pre-commit-config.yaml`に書くこと。今在るワークフローに仕事を足すのもCIを足すことなので、新しいファイルも今在るファイルも断ります | パッチか`rm`でのそれらのファイルの削除と、ほかのファイルへの書き込み |
| `default-branch` | 既定のブランチ | 上の既定のブランチの節が断る編集と命令。`AGENT_GUARDS_DEFAULT_BRANCH=on`と同じです | その節が通す物。`AGENT_GUARDS_DEFAULT_BRANCH=off`は、行が在っても検査を外します |
| `no-ci` | gitのフックの道具 | `husky init`、`husky install`、`husky add`、`lefthook install`、`lefthook add`、`pre-commit install`。`npx`、`pnpm exec`、`pnpm dlx`などのパッケージを走らせる命令の後ろも見ます | これらの道具のほかの命令 |
| `no-new-deps [owner/name ...]` | 新しい依存 | 足すパッケージを名指す命令で始まる、シェルの命令の区切り。命令は`npm install`、`npm i`、`npm add`、`pnpm add`、`yarn add`、`bun add`、`pip install`、`pip3 install`、`python -m pip install`、`uv add`、`uv pip install`、`uv tool install`、`cargo add`、`cargo install`、`go get`、`go install`、`gem install`、`brew install`で、語の前と間のオプションを許し、`sudo`、`env`、`bash -c`の後ろと`&&`の後も見ます。理由に命令を書き、依存を足す前に持ち主へ尋ねるように言い、行を消すか`AGENT_GUARDS_NO_NEW_DEPS=off`にすれば外れると伝えます | `npm install`、`pnpm install`、`yarn install`、引数の無い`yarn`のようにパッケージの無い同じ命令と、`npm ci`と`uv sync`。`-r`、`--requirement`、`-c`、`--constraint`の後のファイル、`-e`と`--editable`の後のプロジェクト、`.`や`./...`のような手元のパスはパッケージと数えません |
| `no-new-deps [owner/name ...]` | ファイルの中の新しい依存 | WriteかMultiEditの新しい文、Editの`new_string`、Codexのパッチが足す行に、シェルとして読むとそれらの命令で始まる区切りを持つ行が在る物。例えば`pip install requests`を持つスクリプトです | `echo`か`printf`の後で触れるだけの物、`Run npm install left-pad to try it.`のような文、文の中でバッククォートに囲んだinstall、コメントにした行、書いてある依存だけを入れるスクリプト、名前が`.md`、`.mdx`、`.markdown`、`.txt`、`.rst`、`.adoc`で終わる説明の文書。説明の文書のコードの塊は読み手に命令を見せる物です |

決まりが効くのは自分のリポジトリです。
`git config`で読んだGitHubのリモートが`own-owners`の一覧の持ち主だけを指すリポジトリと、GitHubのリモートが無いリポジトリを自分の物とし、どのリポジトリにも無いフォルダも自分の物として扱います。
upstreamがほかの持ち主のforkを含め、ほかの持ち主のプロジェクトのクローンでは、そのプロジェクトのパッケージマネージャー、コミットとissueの題の書き方、CIを通します。
`own-owners`の一覧が無い時は、どこでも決まりが効きます。
リポジトリを名指した`no-new-deps`の行は、`git config`で読んだリモートの`owner/name`が名前のどれかであるクローンだけで効き、大文字と小文字を区別せず、持ち主も問いません。`https://github.com/owner/name.git`のようなHTTPSのリモート、ユーザー名の後に`github.com:owner/name.git`と書くSSHのリモート、`ssh://`のリモートを同じく読み、ファイルの書き込みはそのファイルを持つクローンで判断します。名前が無い時は、ほかの行と同じ所で効きます。
`default-branch`の行だけは例外で、変数と同じく、`default-branch-repos`の一覧のリポジトリを除く全てのリポジトリで効きます。

## 削除

| 断る物 | 例 |
|---|---|
| ルート、ホームのフォルダ、今のフォルダ、どう書いたパスでもホームか今のフォルダより上のフォルダ、`*`、`/usr`や`/Users`のような最上位のシステムのフォルダに対する`rm -r`か`mv` | `rm -rf /`、`rm -rf ~`、`rm -rf .`、`rm -rf docs/../..` |
| ホームのフォルダに在る鍵の置き場、パスワードの保管場所、ログインの時に起動する物の置き場、シェルの起動とログアウトのファイル、Claude CodeとCodexの会話の記録、またはそれを含むフォルダに対する`rm`、`mv`、`rmdir`、`unlink`、`find -delete`。対象は`.ssh`、`.aws`、`.config/gcloud`、`.azure`、`.gnupg`、`.docker`、`.kube`、`.npmrc`、`.git-credentials`、`.netrc`、`.pgpass`、`Library`の下のキーチェーン、メール、メッセージ、クッキー、ブラウザのデータ、パスワードの保管場所の`.password-store` (pass)、`.local/share/keyrings` (GNOME Keyring)、`Library/Application Support/Bitwarden`、`Library/Application Support/Bitwarden CLI`、`.config/Bitwarden CLI`、アプリごとのプライバシーの許可を持つ`Library/Application Support/com.apple.TCC`、ログインの時に起動する物を置く`Library/LaunchAgents`と`.config/systemd`、会話の記録を置く`~/.codex/sessions`、`~/.codex/archived_sessions`、`~/.claude/projects`、`.zshrc`、`.zprofile`、`.zshenv`、`.zlogin`、`.zlogout`、`.bashrc`、`.bash_profile`、`.bash_login`、`.bash_logout`、`.profile`です。`secret-paths`に足した置き場は、読むのを止めるだけです | `rm -rf ~/.aws`、`rm -rf ~/Library/Keychains`、`rm -rf ~/.password-store`、`rm -rf ~/Library/LaunchAgents`、`rm -f ~/.zshrc`、`rm -rf ~/.codex/sessions` |
| 削除の見張りは相対パスを調べる前に1つの命令の中の`cd`をたどり、会話の記録への上書きも断ります | `cd ~/.codex/sessions && rm -rf 2026`、`echo x > ~/.codex/sessions/a.jsonl` |
| `find -delete`なら断る場所から始めた`find`を、削除する`xargs`の命令へパイプで渡す形、`bash <<EOF`のようにシェルへ渡したヒアドキュメントの本文が会話の記録を消す物、Python、Perl、Ruby、Node.jsへ渡したコードが会話の記録を消すか書き込み用に開く物 | `find /tmp -type f \| xargs rm`、`python3 -c "shutil.rmtree('~/.codex/sessions')"`、`python3 -c "open('<record>', 'w')"` |
| 一時フォルダ全体を一度に空にする命令。AIが`mktemp -d`で作ったフォルダのように名前を指定した項目は通します | `rm -rf /tmp/*` |
| システムのフォルダの中の置き場に対する同じ命令。システムのフォルダは`/etc`、`/usr`、`/bin`、`/sbin`、`/var`、`/System`、`/Library`、`/opt`、`/root`、`/boot`、`/dev`、`/proc`、`/sys`、`/run`と、`/private`の下のシステムのフォルダです。`/tmp`、`/var/tmp`、`/var/folders`の下の一時フォルダ、`TMPDIR`のフォルダの中で名前を指定した項目は通し、ホームのフォルダと命令を走らせるリポジトリも通します | `rm -rf /usr/local`、`rm -f /etc/hosts` |
| `/Users`か`/home`の下に在る、ほかの利用者のホームのフォルダの中の置き場に対する同じ命令。`/Users`の下の共有のフォルダ`Shared`は除きます | `rm -rf /Users/<name>` |
| `.git`のフォルダに対する`rm -r`か`mv`。`.git/index.lock`のような中のファイル1つは消せます | `rm -rf .git` |
| それらの置き場から始める`-delete`か`-exec rm`付きの`find`。今のフォルダから始める時は、`-name`、`-path`、`-regex`が在れば通す | `find / -delete` |
| `protected-paths`の一覧の置き場かその中に対する`rm`、`mv`、`rmdir`、`unlink`、`find -delete` | `rm ~/work/keep/a.txt` |
| `protected-paths`の一覧の置き場かその中への上書き。そこを書き先にする`cp`、`install`、`ln`、`rsync`、`scp`、`mv` (`-t`か`--target-directory`で書き先を渡す形も含む)、`tee`、`dd of=`、`sed -i`、`truncate`と、リダイレクトの`>`、`>>`、`&>`。置き場から外へのコピーと、エージェントのWriteとEditの道具は通す | `cp build/claude ~/.local/bin/claude`、`echo x > ~/work/keep/a.txt` |
| `protected-paths`の一覧の置き場かその中に対する`git rm`。`-r`、`--cached`、`git -C <folder>`の形も含む | `git rm -r ~/work/keep` |
| それらの置き場か`protected-paths`の一覧の置き場に対する、`-R`か`--recursive`付きの`chmod`、`chown`、`chgrp`。木の全体から権限を外すと、消した時と同じく入れなくなるため。最初の語は権限か持ち主で、`-w`のような権限も権限として読む | `chmod -R 000 ~`、`chown -R nobody ~` |

## システム

検査は、PC全体を変え、戻しにくい命令を断ります。

| 断る物 | 理由 |
|---|---|
| `mount`と`umount` | PCにマウントする物を変える |
| `chroot` | 別のルートのフォルダの中で命令を走らせる |
| `pfctl` | macOSのファイアウォールであるパケットフィルタを変える |
| `mkfs`と`mkfs.*` | ディスクを初期化し、中身を消す |
| `do shell script ... with administrator privileges`を持つ`osascript` | `sudo`と同じく、管理者としてシェルのスクリプトを走らせる |

命令の読み方の節のとおり、`sudo`、`env`、`/sbin/mount`のような絶対パス、`bash -c`の後ろでも読みます。
`grep mount notes.txt`のように引数に在るだけの名前と、管理者の権限を使わない`osascript`は通します。
断る時は、先頭に`!`を付けた同じ命令で終えます。

## プロセス

検査は、PC全体に及ぶか、動かす前に調べられないプロセスを止める命令を断ります。

| 断る物 | 理由 |
|---|---|
| `kill -9 -1`や`kill -- -4242`のような、PID 1、PID 0、負のPIDへの`kill` | PID 1はlaunchdかinit、PID 0はエージェント自身のプロセスグループ、負のPIDはプロセスグループで、`-1`はユーザーが信号を送れる全てのプロセス |
| `ps -o pid=,comm= -p <PID>`がシステムのプロセスと答えるPIDへの`kill` | launchd、WindowServer、Finder、Dock、loginwindow、systemd、dbus-daemon、画面のサーバー、sshdのようなプロセスを止めると、デスクトップの作業、ログイン、PCそのものが止まる |
| システムのプロセスの名前への`killall`と、`pkill -f .`のように`pgrep`がPID 1かシステムのプロセスに当てる名前かパターンへの`pkill`と`killall -m` | 同じプロセスを名前で選ぶ |
| `pkill -u alice`のようにユーザーだけでプロセスを選ぶ`pkill`と`killall` | そのユーザーの全てのプロセスを、エージェントとそのターミナルも含めて止める |
| `ps`が答える名前で`Terminal`、`iTerm2`、ghostty、wezterm-gui、alacritty、kitty、gnome-terminal-server、konsole、xtermのどれかのターミナルのアプリへの`killall`、`pkill`、`kill` | アプリを止めると、エージェント自身の窓も含めて、そのアプリの全ての窓が閉じる |
| `$!`と`$$`以外の、変数か命令の置き換えから対象が来る`kill`、`pkill`、`killall` | 止めるプロセスを動かす前に調べられない。断る時は、PIDを調べて名指すように言う |

`pkill`は、信号を除いた同じオプションとパターンで`pgrep`に尋ねるので、調べるPIDは`pkill`が止めるPIDと同じです。
`2>&1`や`2>/dev/null`のようなリダイレクトはリダイレクトとして読み、その数をPIDと取りません。`kill 2 > out.txt`のように空白で離した数はPIDのままです。
bashは`kill`の`-s`と`-n`を全て読むので、最後の物が信号を決めます。`kill -0 -9 1`のように2つ目の`-<信号>`の語があると信号が定まらないので、プロセスを止める命令として判断します。
信号のオプションが1つだけの`kill -0`の確かめは信号を送らないので、`kill -0 $PPID`のようにどの対象でも通します。ジョブへの`kill %1`、`kill -l`、プロセスの無いPIDも通します。
命令の読み方の節のとおり、`sudo`、`env`、`bash -c`の後ろでも読みます。
断る時は、先頭に`!`を付けた同じ命令で終えます。

## 判断できない時

出来事を読めないか判断の途中で失敗したフックは、黙って通さずに、呼び出しを断ってそう伝えます。
Python 3が無いと、各フックは毎回断り、Python 3を入れるか検査を外すように言います。
各検査は、冒頭の表のとおり、自分の変数を`off`にすると外れ、検査が全て外れたフックはすぐに終わります。
既定のブランチの検査は、`AGENT_GUARDS_DEFAULT_BRANCH=on`を設定しているか`default-branch`の行が在る間だけ動き、自分の決まりの検査は、`conventions`のファイルに書いた行の分だけ動きます。

## 限界

- フックが見るのは、エージェントが送る命令の文だけです。命令が動かすスクリプトのファイルは読まないので、`bash cleanup.sh`の中身は調べません
- ランダムなパスワードのように決まった前置きを持たない鍵の形は見つけません
- `cat cmds.txt`か`curl`の出力を`sh`に渡すように、動かす時に作る命令は読みません。シェルへパイプで渡す文のうち、読むのは`echo`と`printf`が出す文だけです
- `for t in ...; do rm -rf $t; done`の`t`のように、繰り返しの中で決める変数は分からない物として残します
- ヒアドキュメントの本文は、`bash <<EOF`のように`bash`、`sh`、`zsh`、`dash`、`ksh`へ渡す時だけ読みます。ほかのプログラムへ渡す本文は読みません
- 書く先が変数から来る書き込みは断りません。`python3 -c "open('.env', 'w')"`のように、インタープリターのコードが会話の記録以外へ書く物も読みません
- `cp`でほかのファイルを上書きして書いた起動ファイルは、命令の文だけを読むので、鍵を調べません
- `hardhat run`やスクリプトが走らせる配備と、設定の`defaultNetwork`で選んだHardhatのネットワークは読みません
- `curl`でGitHubのAPIへ送るように、プログラム自身のコードがGitHubへ送る物は読みません
- `pgrep -f node | xargs kill`のように標準入力から読むPIDへの`kill`は、止めるプロセスを調べません。`ps`と`pgrep`の無いPCでは、`kill`、`pkill`、`killall`を通します
- 既定のブランチの検査が読むのは、ファイルのtoolとCodexのパッチと5つのgitの命令です。`echo x > notes.md`のようにシェルの命令が既定のブランチで書いたファイルは、コミットする時に初めて断ります
- パッケージマネージャーの検査は命令の名前を読むので、スクリプトの中で動くパッケージマネージャーと、手で書いたロックファイルは読みません
- 新しい依存の検査が読むのは命令と書くファイルの行なので、`package.json`、`requirements.txt`、`pyproject.toml`、`Cargo.toml`などの依存の一覧へ手で書いた依存と、`poetry add`のように一覧に無いパッケージマネージャーは読みません
