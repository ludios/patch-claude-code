# Working in this repo

- `patch-claude-code` was renamed from `patch-claude-code-font` (2026-10-24), as it patches more than fonts. The `.orig-font` backup suffix stays: changing it would make the script treat already-patched files as pristine.
- Run the tests with `uv run --with pytest --with hypothesis pytest -q`. They cover the patcher's machinery, not its patterns against real bundles.
- `~/bin/fix-vscode-server` runs it (through the `~/bin/patch-claude-code` symlink) after extension updates.
- The design goal for the chat: no text rendered smaller than normal, both monospace (editor.fontSize) and chat-font text. Each extension release tends to add components with hardcoded `.85em`/`.9em` sizes.
- The user tunes the dark-theme colors of the prompt bubbles by hand; expect more tweaks to that rule.
- The comments in `patch-claude-code` were rewritten on 2026-12-24, because the user found them wild: each review had added another qualification to them. Keep them calm:
  - The first sentence of a comment on a pattern is an imperative that says what the user gets. A comment on a constant says what the constant is. After the first sentence come only the things that somebody would get wrong when an update breaks the pattern, in short paragraphs or a list. Don't use labels such as "Details:", which invite more qualifications.
  - When a comment needs another qualification, rewrite the paragraph that needs it, or leave the fact to the commit message or ai-notes.
  - The module docstring defines the words that the comments share (such as "upstream" and "fold row"). The docstring of `patterns()` explains the CSS-module hashes. Don't explain these again.
  - The longer comments are in `git show ad6691a5ce31:patch-claude-code`.
  - The final texts are the best of four rewrites, by Astra, GPT 6 Pro, Neon and Claude. The brief, every raw answer (each with a list of the facts that it dropped) and the scripts are in ~/.ai-code-reviews/patch-claude-code-comment-rewrites-2026-12-24/. Astra's texts won most often. Its weak spot is that it turns definitions of constants into commands.
  - The rewrites blurred some conditions ("x-height" became "size"), so have the new text checked against the old one, and compare the syntax trees without docstrings.
- In `patch-claude-code`, wrap comments and docstrings at 100 columns, counting a tab as 4 columns; a paragraph break inside a comment is a bare `#` line. When an edit leaves short lines in a comment, re-fill the whole comment. The JS files and the tests were not rewrapped; ask before applying this to them.
- In the constants and the patterns of `patch-claude-code`, put a blank line before each comment block, except right after an opening bracket. Without a blank line, a constant or pattern below a commented one looks as if the comment were about it too, so leave the blank line out only if that is true.
- Patterns that depend on each other go in one group (a nested list in `patterns()`); `apply_patterns` keeps a group's result only if every pattern in it matched. Patterns can't be grouped across files, so a CSS patch that relies on a JS patch should key on a mark that only the JS patch adds (as `data-pcc-selectable` does).
- Something pushes commits to `gh/master` within minutes of committing, after which `git-reword` refuses them. Get commit messages right the first time.
- `~/.vscode-server/extensions` is synced by Syncthing, which leaves `*.sync-conflict-*` copies there; a synced, already-patched file can be backed up as if it were pristine. That happened on 2026-12-06 to the leftover 2.1.331 directory (no package.json, so VS Code doesn't load it): its `.orig-font` files hold patched code, so most patterns would miss there. The script skips directories without a package.json; they can be deleted.
- The repo is public on GitHub: never put private strings (names, emails, blocked-strings contents) in it.
