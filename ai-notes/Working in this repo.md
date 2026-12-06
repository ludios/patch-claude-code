# Working in this repo

- `patch-claude-code` was renamed from `patch-claude-code-font` (2026-10-24), as it patches more than fonts. The `.orig-font` backup suffix stays: changing it would make the script treat already-patched files as pristine.
- Run the tests with `uv run --with pytest --with hypothesis pytest -q`. They cover the patcher's machinery, not its patterns against real bundles.
- `~/bin/fix-vscode-server` runs it (through the `~/bin/patch-claude-code` symlink) after extension updates.
- The design goal for the chat: no text rendered smaller than normal, both monospace (editor.fontSize) and chat-font text. Each extension release tends to add components with hardcoded `.85em`/`.9em` sizes.
- The user tunes the dark-theme colors of the prompt bubbles by hand; expect more tweaks to that rule.
- In `patch-claude-code`, wrap comments and docstrings at 100 columns, counting a tab as 4 columns; a paragraph break inside a comment is a bare `#` line. When an edit leaves short lines in a comment, re-fill the whole comment. The JS files and the tests were not rewrapped; ask before applying this to them.
- Patterns that depend on each other go in one group (a nested list in `patterns()`); `apply_patterns` keeps a group's result only if every pattern in it matched. Patterns can't be grouped across files, so a CSS patch that relies on a JS patch should key on a mark that only the JS patch adds (as `data-pcc-selectable` does).
- Something pushes commits to `gh/master` within minutes of committing, after which `git-reword` refuses them. Get commit messages right the first time.
- `~/.vscode-server/extensions` is synced by Syncthing, which leaves `*.sync-conflict-*` copies there; a synced, already-patched file can be backed up as if it were pristine. That happened on 2026-12-06 to the leftover 2.1.331 directory (no package.json, so VS Code doesn't load it): its `.orig-font` files hold patched code, so most patterns miss there. Old directories like it (and the empty 2.1.300 and 2.1.319) can be ignored or deleted.
- The repo is public on GitHub: never put private strings (names, emails, blocked-strings contents) in it.
