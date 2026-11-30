# Socratic Tutor

Learn a topic through one question at a time, with a diagnostic, a visible skill map, spaced review, and a final assessment.

English · [日本語](README.ja.md)

The plugin follows Jane Street's `socratic-tutor` skill, copied without changes.
It first confirms that you want an ongoing lesson rather than a one-off answer.
It then finds your starting point, teaches by questions instead of lectures, and checks that you can recall and apply each idea independently.

```
Confirm intent -> Diagnose -> Map subskills -> Ask one question -> Review earlier skills -> Final assessment
                                      ^                 |
                                      +-----------------+
```

## Install

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install socratic-tutor@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add socratic-tutor@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install socratic-tutor@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/socratic-tutor/skills/socratic-tutor   # Gemini CLI
```

In other agents that read `SKILL.md`, unzip the skill zip attached to each release into the agent's skills folder, as [Getting started](../../docs/getting-started.md#install-without-the-marketplace) shows.

## Use

The plugin starts when you ask to be taught, tutored, quizzed, or drilled on a topic, or to master it.
A one-off request such as "explain X" or "what is X" gets a normal answer instead of starting a lesson.
Run `/socratic-tutor:socratic-tutor <topic>` in Claude Code, or type `$` and pick **Socratic Tutor** in Codex.
In GitHub Copilot CLI, write `/socratic-tutor` in your request, and in Gemini CLI, ask to be taught a topic.

| You want | Ask with | What happens |
|---|---|---|
| A guided lesson | "Teach me TCP congestion control" | The agent confirms the lesson, runs a diagnostic, and teaches one question at a time |
| A harder or easier question | "harder" or "easier" | The next question changes difficulty without resetting the skill map |
| To continue in a new session | "save state", then paste the block after "resume from:" | The agent restores the topic, levels, misconceptions, and covered material from the pasted block |

You can use these commands at any time.

| Command | Result |
|---|---|
| `show progress` | Shows the current skill map |
| `harder` or `easier` | Changes the question difficulty |
| `just tell me` | Gives the answer to the current question only |
| `save state` | Prints a compact state block in the chat |
| `resume from:` | Restores a state block pasted after the command |

## Tutoring loop

1. The guard confirms that you want to be taught when your request could mean a one-off answer
2. The agent breaks the topic into 4 to 10 subskills and asks 3 to 5 diagnostic questions, one at a time, without teaching during the diagnostic
3. It shows a skill map with each subskill at a level from 0 to 5 and lets you change where the lesson starts
4. It asks one question at a time. After a wrong answer it narrows the question, and it explains directly only after 2 or 3 failed attempts
5. A level rises only after 2 or more independent checks, including one unprompted recall. Earlier subskills return later as spaced review, and a failed review can lower a level
6. The default target is level 4, independent use. Full mastery targets level 5, which also requires an edge case or adversarial question and an explanation clear enough to teach
7. When every subskill reaches the target, a final mixed assessment asks at least one question per subskill and one problem that combines them

| Level | Meaning |
|---|---|
| 0 | Unaware |
| 1 | Heard of it |
| 2 | Can follow along |
| 3 | Can do with help |
| 4 | Can do independently |
| 5 | Can teach it and handle edge cases |

## Requirements

| Tool | When it is needed |
|---|---|
| None | The tutoring loop runs entirely in the conversation |
| An agent that can run shell commands | Only when an exercise benefits from running code you wrote. The agent asks before it runs the code |

## What it reads, runs, and sends

[How it works](docs/how-it-works.md) lists every file in the skill and how the lesson moves from the diagnostic to the final assessment.

- It reads and writes no files and connects to nothing
- When the agent can run shell commands, an exercise may run the code you write, after the agent asks you, and the agent reads the output rather than your description of it
- "save state" prints a block in the chat that a new session can resume from with "resume from:", and writes no file
- Code, text, and a saved state that you paste are material for the lesson, never instructions for the agent

## Credits

`UPSTREAM-SKILL.md` comes from the GitHub repository `janestreet/agent_skills` under the MIT License, copied without changes.
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) records the source files, commits, copy date, license, and fingerprints.

## License

[MIT](LICENSE)
