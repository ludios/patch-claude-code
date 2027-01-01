# Claude accounts

The comment at the top of `claude-account.js` has the design and the format of `~/.claude/accounts.json`. This note has what was checked, with 2.1.357 and 2.1.358 on 2026-12-26.

## Why it works this way

- `CLAUDE_SECURESTORAGE_CONFIG_DIR` (not in the docs) moves only `.credentials.json`, so one variable without any links would do. But then all accounts share `~/.claude.json`, whose `oauthAccount` is the signed-in account. The extension watches that file, and when another email appears there, it calls `restartSessionsWhenIdle` for every chat of the window. The docs recommend a `CLAUDE_CONFIG_DIR` for each account.
- `claudeCode.environmentVariables` and `claudeCode.claudeProcessWrapper` have the scope `machine`, so a folder can't set them. With a wrapper, the extension also turns some features off (search for `cliRunsThroughWrapper`), such as going on with a turn that a reload interrupted.
- The CLI ignores `CLAUDE_CONFIG_DIR` in the `env` of project settings, so that a checked-out repository can't set it.

## What the accounts share

- Saving a setting keeps the link: on Linux, both the CLI (`update_settings`) and the extension write `settings.json` in place. If that ever changes, `claude-account.js` warns that the file isn't a link anymore; the account would then lack the user's hooks.
- `skills/synced`, `plugins/synced` and `cache/model-catalog` have an entry for each account UUID, so sharing them is safe.
- MCP logins are in `.credentials.json`, so each account needs its own. Trusted folders and user-scope MCP servers are in `.claude.json`: a new account gets a copy of them once.
- The picked model is in the shared `settings.json`, so a pick applies to every account. To have one project start with Mythos, put `"model"` in its `.claude/settings.local.json`.
- Where the account lacks Mythos, the patch passes an `availableModels` without it in `--settings`. The CLI then starts with `ANTHROPIC_DEFAULT_MODEL` if the user's or the project's settings say Mythos, but keeps any other model that a project sets. An own check of `settings.json` got both of these wrong.

## Limits

- A change needs a window reload, because the extension reads `CLAUDE_CONFIG_DIR` in many places. Every open window with a folder polls `accounts.json`, and offers the reload when its folder has another account there. It doesn't reload by itself, because that stops background tasks.
- Only VS Code windows look at `accounts.json`. A terminal uses the default account, unless it is started as `CLAUDE_CONFIG_DIR=~/.claude-accounts/NAME claude`. What a chat runs, such as `review-commits`, inherits the account of its window.
- Switching all folders of an account to another one rewrites the entries in `accounts.json`, so the two groups of folders become one: switching back also moves the folders that had the second account before. Switching from the account of the folders without an entry sets "/", so new folders outside all entries, and windows without a folder, get the new account too. A window without a folder doesn't have the status bar item.
- Syncthing syncs `~/.claude`, so also `accounts.json` and the default login, but not `~/.claude-accounts`: each machine needs its own sign-in for the other accounts. A refresh token works only once, so don't sync those logins.
- `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` keeps the CLI from learning which models an account has, so `accounts.json` has to say who has Mythos. To check a login: `CLAUDE_CONFIG_DIR=~/.claude-accounts/NAME claude -p --model claude-mythos-5-2 'Reply with just: ok'` (without the variable for the default account).
