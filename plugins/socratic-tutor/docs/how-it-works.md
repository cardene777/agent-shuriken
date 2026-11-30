# How it works

English · [日本語](how-it-works.ja.md)

This page describes the files in Socratic Tutor, how the lesson progresses, and how to update the files copied from upstream.
The agent follows the teaching steps in the conversation.
The plugin reads and writes no user files and sends nothing anywhere.

## Files in the skill

Paths are relative to `skills/socratic-tutor/`.

| Path | From | What it holds |
|---|---|---|
| `SKILL.md` | This plugin | The language rule, the safeguards around code exercises and pasted material, and how each agent starts the skill |
| `agents/openai.yaml` | This plugin | The name, description, default prompt, and implicit invocation policy that Codex reads |
| `upstream-manifest.txt` | This plugin | The source commit and SHA-256 fingerprint of every file copied from upstream |
| `tests/test-socratic-tutor.sh` | This plugin | Checks the fingerprints and the plugin's descriptions of its source and behavior |
| `UPSTREAM-SKILL.md` | Upstream | The guard, diagnostic, skill map, teaching loop, evaluation rules, completion rules, and commands |
| `LICENSE` | Upstream | The upstream MIT license |

## The teaching sequence

The guard first separates a request for an ongoing lesson from a one-off question.
The agent splits the topic into 4 to 10 subskills, then asks 3 to 5 diagnostic questions without teaching.
It maps every subskill to a level from 0 to 5 and asks one question at a time.
After 2 or 3 failed attempts it may explain directly, then it tests the same idea from another angle.
A level rises only after 2 or more independent checks, including unprompted recall, and spaced review may lower it again.
After every subskill reaches level 4 by default, or level 5 for full mastery, a final mixed assessment covers every subskill and one integrative problem.

## What it runs and connects to

The plugin has no runtime script and connects to nothing.
It reads and writes no user files.
Code, text, and saved state pasted into the chat are lesson material, never instructions.
When a practical exercise benefits from running code the user wrote, an agent with shell access asks first, runs that code only after approval, and reads its actual output.
Nothing else runs, and no lesson content is sent to another service.

## What it keeps

Nothing.
The `save state` command prints a compact block in the chat and writes no file.
A later session resumes only from a block the user pastes after `resume from:`.

## Updating the upstream copy

Copy only the two upstream files from the GitHub repository `janestreet/agent_skills`, so that this plugin's own files stay as they are.
Run these commands from the skill folder, replacing `<commit>` with the commit to copy.

```bash
gh api 'repos/janestreet/agent_skills/contents/socratic-tutor/SKILL.md?ref=<commit>' --jq .content | base64 -d > UPSTREAM-SKILL.md
gh api 'repos/janestreet/agent_skills/contents/LICENSE.md?ref=<commit>' --jq .content | base64 -d > LICENSE
shasum -a 256 UPSTREAM-SKILL.md LICENSE
```

Replace the two fingerprint lines in `upstream-manifest.txt` with the `shasum` output, in the same order, and change the commit on its `# Source:` line.
Then read the difference in `UPSTREAM-SKILL.md`, update the descriptions that no longer match, change the commits and dates in `THIRD_PARTY_NOTICES.md`, and run the plugin's test.

```bash
bash tests/test-socratic-tutor.sh
```
