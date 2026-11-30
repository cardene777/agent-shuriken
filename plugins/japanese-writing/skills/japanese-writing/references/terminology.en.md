# Handling terms

This document holds only general principles.
If there is a term list specific to the project, give it priority.

## Principles

1. Adopt terms that are established in the field.
2. Explain a term only at its first use, and keep the same notation after that.
3. For words whose Japanese translation is not standard, use the original word or the established katakana.
4. When a literal translation points to a different concept, do not use that literal translation.

## Which words to drop and which words to use

**The list of words is held by the term list of the repo in use (`CLAUDE.md` / `AGENTS.md` / `GLOSSARY.md`)**.
In a repo with no term list, treat the findings of the upstream `lint.py` and the seven types in 「読み手が何のことか分からない言い回しは、ふだんの言葉に戻す」 ("turn phrasing the reader cannot follow back into everyday words") of the upstream text as grounds for suspicion, and decide from context whether to fix.

Do not copy a table here.
If you copy it, adding a word leaves only one side out of date, and the reader can no longer decide which one is correct.

When you want to drop a word that is not in the list, add one line to the term list of the repo in use.
Before adding it, apply it to existing documents and look at the count, because if you add a word that is used in a correct Japanese sense,
false positives win and the check can no longer be trusted.

## Choose a verb that goes with a noun

Nouns have verbs that writers of technical documents usually combine with them.
Write familiar pairs such as `条件を満たす`, `値を返す`, and `設定を変更する`.
When readers see an unfamiliar pair, they have to reconsider what the sentence does.

When you are unsure about a verb, pass the noun to look up pairs counted from technical documents written by people.

```bash
PYTHONDONTWRITEBYTECODE=1 uv run --script <skill folder>/scripts/word_pairs.py verbs 条件
```

Each line has three fields: the particle, verb, and weight, ordered from the heaviest pair.
The weight counts each occurrence in a document written in Japanese as 10, and each occurrence in a translation or `MDN Web Docs` as 1.
Starting from the top, skip verbs with little meaning such as `する`, `ある`, and `なる`, and choose a pair that fits the meaning of the sentence.
When the noun is not in the tables, follow the wording of official documents that use that noun.

The Agency for Cultural Affairs guide 「公用文作成の考え方」 recommends using a native Japanese verb as the predicate when that makes the text easier to understand.
Choose verbs readers use in daily life, such as `与える` instead of `付与する` and `始める` instead of `開始する`.
You may use a Sino-Japanese verb in definitions and specifications that need precision.

The following examples are ordered by the number of pairs, with verbs that carry little meaning removed.

| Noun | Common pairs |
|---|---|
| 条件 | 条件を満たす、条件が成立する、条件を指定する |
| 値 | 値を返す、値を指定する、値を設定する |
| 設定 | 設定を変更する、設定を保存する |
| 処理 | 処理を行う、処理を中断する、処理を実行する |
| 結果 | 結果を返す、結果を表示する |
| ファイル | ファイルが存在する、ファイルを作成する、ファイルに保存する、ファイルを開く |
| エラー | エラーが発生する、エラーを報告する、エラーが起きる |
| 権限 | 権限を持つ、権限を与える、権限を付与する |
