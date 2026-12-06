# VS Code reloads and the remote client

## The client

- VS Code runs as a remote client of this machine (`~/.vscode-server`). User settings, keybindings and the theme live on the client; only `~/.vscode-server/data/Machine/settings.json` is here (and the client's settings history, under `~/.vscode-server/data/User/History`, which shows its fonts and sizes). The client's platform is logged as `clientTargetPlatform` in `~/.vscode-server/data/logs/*`. Give the user snippets to paste rather than editing files here.
- Ctrl+PgUp/PgDn that skips two tabs, or seems to follow MRU order, among Claude Code webview tabs is probably anthropics/claude-code#98817: a key pressed in a webview is forwarded to the workbench, and a native menu with the same accelerator dispatches the command again (on Windows, VS Code builds a native menu only with `window.titleBarStyle: native`). Workaround: remove the default `workbench.action.nextEditor` / `previousEditor` bindings on those keys and bind them to `runCommands` wrapping `nextEditorInGroup` / `previousEditorInGroup`, which no menu item carries. Not confirmed to work.

## What a reload kills (2.1.332, verified live)

- Each window has its own extension host, and every chat tab's CLI is its child, so a reload kills only that window's CLIs.
- On SIGTERM (what the extension's shutdownAll sends), the CLI also kills its `run_in_background` tasks, even though each runs in its own session (setsid).
- "Developer: Reload Webviews" doesn't help: a webview re-init counts as a fresh client (`clientInitImpliesFreshClient`), and the extension closes that tab's channels.
- Upstream re-runs a turn that a reload interrupted ("Continuing the step that was interrupted when the window reloaded."; webview `resumeInterruptedTurnOnLoad`), except when the CLI runs through a process wrapper (`cliRunsThroughWrapper()`). It can't recover background tasks, as no turn runs while Claude waits on one.
- The CLI's background-session daemon (`claude --bg`, `claude agents`, `claude attach`, `claude daemon`) is terminal-only, and the extension filters daemon sessions out of its Sessions list.
- The user chose a general `rejoin COMMAND` tool (in the clank-right repo) over terminal sessions or patching the extension to reattach live CLIs; a reattach patch would need shims for the handshake, in-process MCP and hook callbacks, the held-session check, and the re-run logic. A rejoin job survives because `setsid --fork` orphans it at once; if the CLI or the extension ever starts killing by cgroup or session, re-verify with a real CLI (`claude -p` running `rejoin` as a background task, then `kill -TERM` the CLI).
