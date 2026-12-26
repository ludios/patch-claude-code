# Reminders that the CLI injects

Written on 2026-12-26 with 2.1.357. Each injection is a transcript line with `type: "attachment"`; `attachment.type` names its kind. Not every such line is sent to the model (`prompt_snapshot` and `thinking_drop` look like bookkeeping).

## "One of your commands was slow" (since 2.1.354)

- The attachment is `critical_system_reminder` with `slowTurn: true`. The CLI's own rule: after a tool result that took 15 seconds or more, at most once in 60 seconds and 30 times in a turn, for models whose catalog entry has `slow_command_note` (Opus 5.6 has it; Fable 5.2 didn't get the note in a test), unless the flag `tengu_brisk_ladle` is off. By 2026-12-26 it had come about 1,085 times on this machine, at 793 characters each.
- `CLAUDE_CODE_AMBER_TRESTLE` (not in the docs) replaces the rule. It takes a JSON array: `[{"text":"TEXT","result_seconds":900,"max_per_turn":30,"min_gap_seconds":60}]`. Tested on 2.1.357 and 2.1.358:
  - It applies to every model, also to those that don't get the CLI's own note.
  - A value that doesn't parse, `[]`, or an object instead of an array turns the note off without any message. An empty or blank string leaves the CLI's own rule.
  - The schema also has `long_call_seconds` and `every_turn`; what they do wasn't tested. A rule with `long_call_seconds` but without `result_seconds` never fired.
  - The CLI replaces `{seconds}`, `{minutes}` and `{count}` in the text (read from the machine code, not tested).
- `slow_commands()` sets the variable to `[]` in the process that runs the extensions, unless it is set already. The chats' CLIs inherit it, and so does what they run. A `claude` started from a terminal doesn't get it.
- `"CLAUDE_CODE_AMBER_TRESTLE": "[]"` in the `env` of `~/.claude/settings.json` works too (tested on 2.1.358), and also covers terminals.
- The note comes with a tool result, so it can't interrupt a call. But the command can still be running then, if Bash has just moved it to the background; that result says so itself. By default, Bash does that after at most 10 minutes, so a limit of 15 minutes would hardly ever apply to a command.
- If the note comes back, check whether the variable's name is still in the binary (`rg -a -c CLAUDE_CODE_AMBER_TRESTLE BINARY`).

## The others, in the 150 newest transcripts (VS Code, 2.1.354 to 2.1.357)

- `queued_command`: about 2,250, mostly notifications of finished background tasks and messages between agents. Useful.
- `compact_file_reference` (about 940) and `task_status` (530, one for each running agent): most likely sent again after a compaction.
- `date`: about 450. A reviewer found that `CLAUDE_CODE_DISABLE_CURRENT_DATE=1` keeps the date out of the requests, although the transcript still gets the line. `edited_text_file` (a file changed since Claude read it): about 105.
- `silent_turn_reminder` ("The user hasn't heard from you in a while…"): 13, all in 2.1.355. Over all transcripts, about 6,000 from 2.1.246 to 2.1.355, and none in 2.1.357.
- `total_tokens_reminder` (`<total_tokens>N tokens left</total_tokens>`): about 85,600 over all transcripts, the last in 2.1.355. 2.1.357 can still send it: a reviewer got it with `CLAUDE_CODE_TOTAL_TOKENS_REMINDER=padded-countdown`.

## How to test and how this was found

- Test with a stand-in API, as in "Comparing what CLI versions send as tool results": answer the first request with a Bash call of `sleep 17`, and look for the text in the second request. Use Opus 5.6, and an environment without `CLAUDE_CODE_AMBER_TRESTLE`: a command that a patched chat runs inherits it. To use `bypassPermissions` under `unshare`, map the current user, not root.
- The binary has machine code, so read "Comparing two compiled claude binaries" in ~/code/crawling/claude-code-size-analysis/ai-notes first. In short: find the text's number in StringConstants, then the `mov r32, imm32` that loads it, then the function's callers.
- What gave the variable's name: the image's NamesOfSites section has one u16 for each property access, in the order of the code, and it is the number of a StringHeader. A function's accesses are therefore next to each other. The code names an access by a number that grows by 2 from one to the next; to find where a function's names start, look for a name that it must use (here `some`) at the right distance from an env var that it reads twice.
