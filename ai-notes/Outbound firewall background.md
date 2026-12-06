# Outbound firewall background

The mechanics are in `outbound-firewall`'s docstring; this note holds what the code doesn't say.

- Why it exists: the user doesn't want the prompt's `# userEmail` block stripped (they believe Anthropic checks it), so outbound tool calls that carry private strings are blocked instead, driven by a configurable list outside the repo.
- It is registered as a PreToolUse hook in `~/.claude/settings.json` with matcher `*`.
- A deny's reason reaches the model as "PreToolUse:Bash hook error: <reason>"; the top-level systemMessage shows only to the user, as "PreToolUse:Bash says: ...". (Verified with `claude -p`, a haiku model, `--settings` pointing at a test config, and bypassPermissions.)
- An unusable config and a too-big call ask rather than deny, because a deny reason would hand the model the config path or a quoted config line, and it might "fix" the config with the unhooked Write tool.
- A PreToolUse `updatedInput` without a `permissionDecision` runs the rewritten input and keeps the normal permission flow (verified on 2.1.309). To test that, pass `--setting-sources project`, since the user's own settings allow `Bash(*)`.
- The live hook also rewrites Claude's own Bash commands, heredoc bodies included, so a commit message that mentions `git -c user.name=…` must go through `git commit -F FILE` with a file written by the Write tool.
- Skipping the `git -c` pattern only while checking was rejected: a regex can't tell a real git option from data such as `curl -d "git -c …"`; dropping the options from the command is safe either way.
