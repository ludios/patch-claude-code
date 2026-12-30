A script that patches the installed [Claude Code extension for VS Code](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code), to make its chats easier to read and to add some features.

![A chat that looks like an IRC log, with a time beside each row, blue lines for the prompts, and dark tiles in the background](README.chat.png)

The script and its patches were written by LLMs, mostly Claude (Opus 5.5 and 5.6, Fable 5.2). Anthropic doesn't support this, so use it at your own risk.

Reading:

- A chat looks like an IRC log: `HH:MM:SS`, a vertical line, the text. The color of a time is that of the status, such as green for a tool call that succeeded.
- Your prompts are easy to find: each is a line across the whole chat, blue in dark themes. They are shown in full, and don't stay pinned to the top.
- In dark themes, each project has a random tiled background of its own, so that you can tell your windows apart. `/bg-new` picks another one, and `/bg-undo` goes back.
- Code and tool output use your `editor.fontFamily` and `editor.fontSize`. Other text uses Inter Display, if you have it.
- Inline code doesn't have a gray box around it, and paragraphs and tables have more space.
- In Focus view, a row of folded tool calls says what the latest ones did, such as "Edit stations.py ▸ Run the tests", instead of only "2 tool calls".
- Long commands wrap, and clipped output says how many lines are hidden.
- A long chat keeps 2,400 rows instead of 600. When you reopen one, the messages from before a compaction load by themselves.

Clicking and copying:

- Copying from a chat gives Markdown, or just the code if you select only code.
- A click on a commit ID shows that commit in VS Code.
- You can select the text of a question that Claude asks you.
- A click on the context pie shows what is in the context, instead of compacting the conversation right away.
- Signing in shows you a URL, instead of opening your default browser.

Status:

- The input box shows how many tokens are in context, not only when the context is half full.
- A chat's tab has a spinning logo while Claude or a background task runs. After a turn, the chat says which background tasks are still running.
- The number of thinking tokens is shown in full, and stays there when the thought ends.

Accounts and models:

- Each folder can have its own Claude account. Click on the account in the status bar to choose another one or add one. All accounts share your settings, hooks, skills and sessions, so you can continue a chat under another account.
- The model picker has Mythos 5.2, Fable 5.2, and Opus 5.6, 5.5, 4.8 and 4.6, but not Sonnet or Haiku. The default is Opus 5.6. To change this, edit `MODEL_LINEUP` and `DEFAULT_MODEL` in the script.

NixOS:

- The `claude` binary in the extension runs.

To use it, you need Linux, Python 3.10 or newer, and `node` (on NixOS, also `patchelf`):

```sh
git clone https://github.com/ludios/patch-claude-code
patch-claude-code/patch-claude-code
```

Then run "Developer: Reload Window" in VS Code.

- Run the script again after every update of the extension. If an update has broken some of the patches, the script leaves them out and tells you which.
- `patch-claude-code --undo` restores the original files.
- The script only looks in `~/.vscode-server/extensions`, where VS Code puts extensions if you use Remote SSH or WSL. For a local VS Code, change `EXTENSIONS_ROOT` in the script to `~/.vscode/extensions`. This isn't tested.
- Leave the setting `claudeCode.newLook` off, because most of the visual changes are only for the old look.
- If you don't want one of the changes, delete its line from the list in `patterns()` in the script. (But `model picker` doesn't work without `claude account`.)
- If `~/bin/claude` is a symlink to the `claude` of an older version of the extension, the script points it at the newest one.

This repository also has [outbound-firewall](outbound-firewall), a hook for Claude Code. It blocks tool calls that could send your name, your email address or other strings of your choice to the internet, even if they are encoded. The top of the file says how to install it, and what it can't catch.
