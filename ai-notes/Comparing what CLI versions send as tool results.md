# Comparing what CLI versions send as tool results

Written on 2026-12-15, to check anthropics/claude-code#116934: on Windows, the extension's 2.1.346 is reported to give Bash tool results that are 3 to 7 times larger than 2.1.339 gives. On Linux, this doesn't reproduce, so nothing was changed here.

## Result

- The linux-x64 CLIs of 2.1.339, 2.1.346 and 2.1.348 sent identical tool results (after replacing each run's own directory names and ids) for 16 scripted Bash commands, and wrote transcript lines of the same sizes. The whole last request (system prompt, tool definitions, messages) differed by less than 300 characters between versions.
- Variants that were run, each on all three versions: zsh and bash; startup files that print; the extension's entrypoint and env vars; the cached feature flags of the real `~/.claude.json`; a git repository with commands that change, add, commit and delete files.
- The prompts captured for Linux (`~/code/crawling/claude-code-size-analysis/prompt-history/opus`, `git diff 2.1.339 2.1.346`) changed by a few lines only.
- Not covered: Windows (Git Bash, PowerShell), and feature flags fetched after 2026-09-21 (see below).
- In the issue's own figures, each session's mean Bash result grew by about 4,000 characters (3,068 to 4,351), whatever its mean on 2.1.339 was (1,093 to 2,281). That suggests text added to every result, not a changed limit. This is a guess; nobody confirmed a cause in the issue.

## Method

- Take `extension/resources/native-binary/claude` from the vsix files in `~/code/crawling/claude-code-size-analysis/vsix`, and `patchelf --set-interpreter` it.
- Run a script under `unshare --map-current-user --net --pid --fork --kill-child --keep-caps` that brings up `lo`, serves a stand-in for the Anthropic API (`http.server` is enough), and runs `claude -p PROMPT --output-format stream-json --verbose --permission-mode bypassPermissions --model MODEL` with `HOME` set to a new directory (an absolute path) and `ANTHROPIC_BASE_URL` set to the stand-in. Seed `HOME/.claude.json` as `seed_config` does in that project's `src/claude_harness.ts`.
- The stand-in answers each streamed Messages request that offers the Bash tool with the next scripted `tool_use`: the number of `tool_result` blocks in the request tells which one is next. After the last one, it answers with text. Other requests get a text reply. The last request then holds every tool result as the model would get it.
- With `CLAUDE_CODE_ENTRYPOINT=claude-vscode`, the CLI ignores `ANTHROPIC_API_KEY` ("Not logged in"); `ANTHROPIC_AUTH_TOKEN` works.
- For real sessions: group the `tool_result` sizes in `~/.claude/projects/*/*.jsonl` by each line's `version` field. Here, the mean Bash result stayed between 1,000 and 2,400 characters from 2.1.314 to 2.1.339.

## Facts learned on the way (same in all three versions)

- A Bash output of 19.9 KB came back in full; outputs of 48.8 KB and 106 KB were replaced by a `<persisted-output>` block with the path of the saved output and the first 2 KB.
- What shell startup files print goes into every Bash result, stdout and stderr: zsh reads `.zshenv` for each command, and bash reads `.bashrc`. Aliases and functions come from a snapshot file in `~/.claude/shell-snapshots`.
- `cachedGrowthBookFeaturesAt` in the real `~/.claude.json` is 2026-09-21: the feature flags aren't fetched anymore, presumably because the user's settings disable nonessential traffic. A change that Anthropic switches on with a flag may therefore behave differently here than for the people who report it.
- The extension's host code sets the same `CLAUDE_CODE_*` env vars for the CLI in 2.1.339, 2.1.346 and 2.1.348.
