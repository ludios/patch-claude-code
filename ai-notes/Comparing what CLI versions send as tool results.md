# Comparing what CLI versions send as tool results

Written on 2026-12-15, to check anthropics/claude-code#116934. Its title says that, on Windows, Bash tool results are 3 to 7 times as large with the VS Code extension 2.1.346 as with 2.1.339 (measured from transcripts; the sessions use Git Bash and PowerShell). A scripted comparison on Linux didn't show any difference, so I didn't change anything in this repo.

## Result

- The linux-x64 CLIs of 2.1.339, 2.1.346 and 2.1.348 sent the same text in every tool result (after replacing each run's own directory names and ids) for 16 scripted Bash commands. The transcript line of each result, and its `toolUseResult` field, had the same length in all three. The JSON of the whole last request (system prompt, tool definitions, messages) was at most 300 characters longer or shorter in one version than in another.
- Variants, each run on all three versions: zsh and bash; startup files that print; `claude -p`, and the extension's way of starting the CLI (its arguments, entrypoint and fixed env vars, with the prompt sent on stdin after an `initialize` control request); with and without the cached feature flags of the real `~/.claude.json`; a git repository with commands that change, add, commit and delete files.
- The first requests captured for Linux (`~/code/crawling/claude-code-size-analysis/prompt-history/opus`, `git diff 2.1.339 2.1.346`) changed by a few lines only.
- Not covered: Windows; a real session under VS Code (this machine's transcripts don't have any session newer than 2.1.339); outputs near the size at which the CLI saves an output to a file; feature flags as Anthropic serves them today (see below).
- The issue's first table gives each session's mean Bash result on both versions: the mean on 2.1.346 is between 3,068 and 4,351 characters above the mean on 2.1.339, for means on 2.1.339 between 1,093 and 2,281. A similar difference for different starting points fits text that is added to every result, but means can't tell that apart from a change to some results only. The issue doesn't confirm a cause.

## Method

- Take `extension/resources/native-binary/claude` from the vsix files in `~/code/crawling/claude-code-size-analysis/vsix`. On NixOS, point its interpreter at a working loader: `patchelf --set-interpreter "$(patchelf --print-interpreter "$(readlink -f "$(which node)")")" BINARY`.
- Run a script under `unshare --map-current-user --net --pid --fork --kill-child --keep-caps` that brings up `lo`, serves a stand-in for the Anthropic API (`http.server` is enough), and runs the extracted binary, by its path, as `claude -p PROMPT --output-format stream-json --verbose --permission-mode bypassPermissions --model MODEL`.
- Give the CLI a new working directory, and an environment that the script lists in full: `PATH`, `SHELL`, `TERM`, `HOME` (a new directory; an absolute path, or the CLI resolves it against its working directory), `ANTHROPIC_BASE_URL` (the stand-in), `ANTHROPIC_API_KEY` (any text), `DISABLE_AUTOUPDATER=1` and `DISABLE_TELEMETRY=1`. Seed `HOME/.claude.json` as `seed_config` does in `src/claude_harness.ts` of claude-code-size-analysis.
- For each streamed Messages request that offers the Bash tool, the stand-in's answer is the next scripted `tool_use` (as server-sent events; `message_of` and `sse` in that harness show the shape): the number of `tool_result` blocks in the request tells which one is next. After the last one, the answer is text. Requests that don't offer Bash get a text answer. Assert that the last request holds one `tool_result` for each command; those blocks are what the CLI sends to the API.
- With `CLAUDE_CODE_ENTRYPOINT=claude-vscode`, the CLI uses `ANTHROPIC_API_KEY` only if `HOME/.claude.json` approves the key (`customApiKeyResponses`); without that, the result is "Not logged in". `ANTHROPIC_AUTH_TOKEN` works too.
- The extension's arguments can be read from `/proc/PID/cmdline` of a session's `claude` process. In stream-json input mode, write a line `{"type":"control_request","request_id":"…","request":{"subtype":"initialize"}}`, then a line `{"type":"user","message":{"role":"user","content":PROMPT},"parent_tool_use_id":null,"session_id":""}`, and close stdin after the `result` line arrives on stdout.
- For real sessions: in each top-level transcript (`~/.claude/projects/*/*.jsonl`; subagents' transcripts lie deeper), match every `tool_result` block to the `tool_use` block with the same id to get the tool's name, and group the character counts of the results' text by tool and by the line's `version` field. On this machine, the mean Bash result of each version from 2.1.314 to 2.1.339 was between 1,000 and 2,400 characters.

## Facts learned on the way (same in all three versions)

- A Bash output of 19,892 characters was sent whole. For outputs that the CLI called 48.8KB and 106.3KB, it sent a `<persisted-output>` block instead: the path of a file with the output, and a "Preview (first 2KB)".
- What a shell startup file prints, on stdout or stderr, goes into every Bash result if the shell reads that file for each command. zsh reads `.zshenv` each time. bash read `.bashrc` each time when the CLI's environment didn't have `SHLVL`, and didn't read it with `SHLVL=1`. In zsh, the aliases and functions that the startup files define were available in commands through a snapshot file in `~/.claude/shell-snapshots`.
- The extension's host code assigns the same `CLAUDE_CODE_*` env vars with fixed values for the CLI in 2.1.339, 2.1.346 and 2.1.348. A reviewer reported that 2.1.346 and 2.1.348 can add `CLAUDE_CODE_SPEND_TAGS` and `CLAUDE_CODE_SPEND_TAGS_ORGANIZATION` (not checked here).

## Feature flags on this machine

`cachedGrowthBookFeaturesAt` in the real `~/.claude.json` is 2026-09-21, and `~/.claude/settings.json` sets `DISABLE_TELEMETRY` and `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`. Whether a session here reads that old cache or uses built-in defaults wasn't checked; the comparison gave the same results with the cache and without it. Either way, a change that Anthropic switches on with a flag may behave differently here than for the people who report it.
