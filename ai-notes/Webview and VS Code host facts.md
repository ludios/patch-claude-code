# Webview and VS Code host facts

Verified on the extension versions named; re-check after big updates.

## Rendering

- The webview runs React 18.3.1 (ref callbacks can't return cleanups).
- Select assistant replies by `[data-testid=assistant-message]`; `data-assistant-message` exists only from about 2.1.329.
- The markdown component (`.root_<hash>`) also renders expanded thoughts (inside the assistant message, but deeper: in a `<details>`, under `.thinkingContent_`), and compaction summaries, option previews, slash-command results and banners, which are not under an assistant message. Markdown inside `.slashCommandResultMessage_` and `.previewBody_` is all monospace, so its inline code keeps the stock style.
- Narration summaries (2.1.354) are thinking blocks that the webview shows as reply text: `[data-testid=assistant-message] > div.narrationSummary_<hash> > span.root_<hash>`, then a label ("summary", "summarized" or none). Stock CSS makes the last paragraph inline, so its vertical margins do nothing. Style them with replies through `REPLY_TEXT`; if upstream renames `narrationSummary_`, the patcher doesn't warn.
- Space between the chat's rows (2.1.354, old look): a message row pads itself by 8px at the top and bottom, and Focus view's fold rows (`[data-testid=focus-fold-row]`) not at all. Stock CSS gave replies with a timestamp or buttons more; the patcher keeps them at 8px. The new look does something similar by itself (both at the bottom, shown on hover). Nothing in the page's DOM says that Focus view is on, apart from the fold rows. Since a fold row's text can reach the right edge (it lists its tool calls), a stamp below such a row and buttons above it are 3px closer to their own reply (`top:-3px`, `bottom:-5px`), which puts them midway between the two texts. The patcher's offsets (these, and otherwise `top:-6px` and `bottom:-8px`) assume that padding, a stamp and a button box 16px high, and prompts that aren't sticky (another pattern sees to that); if upstream changes one of these, the patcher doesn't warn.
- The tool-header classes also render in the Agent map's rows (`li.toolCall_`, flex, last child `overflow:hidden`), where `line-height:1` clips descenders; the patch scopes it to `.toolSummary_`.
- The extension feeds VS Code's `chat.fontSize` (default 13) into `--vscode-chat-font-size`, live; the body, the prompt input and about 40 rules size from it. The theme and the chat font size are client settings that this server can't read; theme-dependent CSS keys on the body's `.vscode-dark` / `.vscode-light` / `.vscode-high-contrast` classes.
- Text at its parent's x-height, whatever the two fonts: `font-size:2ex;font-size-adjust:.5`, plus `line-height:1` where a taller line would show. (`font-size-adjust:from-font` uses the element's own font, so it doesn't work.)
- An inline element's 2px vertical padding made Chrome draw its text 1 device px below the baseline at 125% and 175%; `padding:0` fixed it.
- On Linux, Chrome matches the font only as "Inter Display" (fontconfig's name), not as `InterDisplay`.
- Stock `.root_HASH code{word-break:break-word}` makes inline code's min-content about one character, so tables squeeze columns of it. `overflow-wrap:break-word` doesn't lower min-content, and `word-break:normal` is needed to beat an inherited `break-word`.
- A word joiner (U+2060) between text and an inline SVG doesn't keep Chrome from wrapping the SVG onto a line of its own; a negative margin that makes the SVG take up no width does.
- An animated (SMIL) SVG works as a webview panel's tab icon.

## Focus view's fold rows (2.1.354)

- A fold is built from the messages between two replies (`toolCallCount`, `calls`, `progress`, ...). `calls` has the main thread's tool calls only, while `toolCallCount` also counts those of subagents (and each file of a Read of several files, and calls in messages that upstream trimmed), so a row can say "14 tool calls" and list fewer. Tools whose renderer is `hidden` (ToolSearch) are in neither.
- The patcher lists the calls in the old look only; the new look's rows have words of their own ("Ran 4 commands").
- A summary is the text of the call's drawn header, taken from its React elements without rendering them. On nine real sessions with 43 different tools, all 1,560 summaries agreed with the headers drawn outside Focus view, except Monitor's three (its header is only "Monitor", so the summary adds its description). A tool whose header puts its text in a prop other than `children` or `url` would lose that text.
- The list stays on one line, cut off at its left so that the latest calls show, by the user's choice (2026-12-23). They first asked for a list that wraps, but it was too tall in real chats (rows of 20 to 30 calls took 7 to 9 lines).
- Text in all fold rows is always as dim as upstream made it on hover, and doesn't change on hover, by the user's choice (2026-12-23). It is dimmed by its color: the pulsing `.runningLabel_` ("Running Bash…", and the labels of subagent rows) has an animation that overrides any opacity set on it.
- The rows of running subagents (`[data-testid=focus-subagent-row]`; with five or more, three of these and a `focus-subagent-overflow-row`, "+N more agents") have the fold row's class too. They come right after the row of the fold that started them, also while that fold is unfolded, or if that fold isn't known, after the latest fold with tool calls. In the old look, stock CSS leaves 0px between these rows; the patcher makes that 8px by a margin.
- That margin doesn't reach two rare cases, which stay as upstream draws them: a subagent row drawn by a mod (its outer element doesn't have the fold row's class), and the first subagent row in a chat without any fold that has tool calls (these rows are then in a `.turn_` element of their own at the chat's end).
- Every streamed update makes all the summaries again. That took 0.4 ms of 6 ms of main-thread time per update in the saved session with the most tool calls (569 summaries), so they aren't cached.

## The VS Code webview host

- The host (`src/vs/workbench/contrib/webview/browser/pre/index.html`, `@layer vscode-default`) sets `html{scrollbar-color}`, which makes Chrome ignore `::-webkit-scrollbar` rules; an unlayered `html{scrollbar-color:auto}` restores them.
- Chrome paints backgrounds and masks under an element's own scrollbar (or scrollbar-gutter), even when clipped to padding-box or content-box. Only `background-attachment:local` on the scroll container keeps them out.
- The host underlines only `p > a`, by `text-decoration: var(--text-link-decoration)` (from `accessibility.underlineLinks`; none by default), and has `a code{text-decoration:underline}` on VS Code main (not in 1.143/1.144). Chrome's default underline stays on every other link.

## Selection and focus

- The app root `.root_<hash>` sets `user-select:none`; only chat rows (`.timelineMessage_`), dialogs and errors set it back. The whole permission-request area (`.permissionRequestContainer_`, which also holds Bash and other permission prompts) is unselectable; ask before patching the other prompts.
- With `user-select:text`, text inside a `<button>` can be drag-selected; a drag that starts and ends on one option fires a click on it; a click on selected text empties the selection only after the click's listeners run. A guard that checked the selection in a setTimeout was wrong: a React handler called from a timer gets a non-sync lane, and Chrome selects on any pointer movement, so wobbly clicks got dropped. Hence SELECTABLE_CLICK.
- A press on non-focusable content focuses the nearest focusable ancestor; the permission container's onFocus then moves the focus on, and Chrome starts no selection for a press whose focus a handler moved. A focusable box (`tabIndex:-1`) inside stops that. A mouse-focused tabindex element matches `:focus-visible` after any key press, hence `outline:none`. The user chose to keep the focus on the box after a plain click on the question.

## Footer and tabs

- The input footer (`data-fit-stage` on `.inputFooter_`) re-fits in stages: 0 = everything; 1 = Agents and remote-control pills shrink to icons; 2 = the model pill moves to its own `.modelPillRow_`. It fits when the item widths plus gaps are at most its width + 1, resets to 0 on resize, and re-fits by itself when pill text changes (a MutationObserver).
- A click on the context pie shows the "Context usage" dialog, by the user's choice (2026-12-22; the other choice was a pie that ignores clicks). Without the patch, that click sends `/compact` in the old look (checked in 2.1.354). In the old look, the dialog doesn't have a Compact button, so a click in it doesn't compact either. The command menu's `/compact` entry still does. The menu's `/context` entry opens the same dialog, while a `/context` that is typed and sent past the menu goes to the CLI.
- Message timestamps follow the CLI's `timeFormat` setting (in `~/.claude/settings.json`), so 24-hour stamps needed no patch. Check for a built-in setting before writing a patch.
- The Sessions list opens tabs through `open_in_editor` → `claude-vscode.editor.open` with fullEditor=true, which sets `window.IS_FULL_EDITOR`: editor background instead of the sidebar's, hidden header title and buttons, and no automatic diff for Edit/Write prompts; saved per tab. The patcher makes those ordinary tabs (the user may want more session information in the header later). Reopen Closed Session, "Open in Primary Editor" and vscode:// links still open full-editor tabs.

## Older messages (2.1.354)

- The webview trims long chats, on reopening and live: past 600 rows, `h3e` drops older rows of each kind that is over its budget (prompts, replies and notices are one kind; tool calls and thoughts another, with a floor of 300). The "Show older messages" button shows only if rows of the first kind were dropped, so a turn with very many tool calls loses the older ones without a sign in the old look (a real chat kept 500 of 1,956 rows). And the button loads only what precedes one place, not the tool calls dropped after it.
- The extension's transcript reader returns the last compaction's summary, the messages that the compaction preserved, and what follows. The button then loads what precedes them, page by page (`getOlderMessages` in extension.js): a page ends at an assistant message after 200 messages or 4 MB (up to twice that within a run of tool calls), and at each compaction.
- The patcher turns the trimming off and has the button's component load page after page by itself. On 2026-12-22, all 33 compacted sessions on xclank loaded to the end, in at most 5 pages.
- Costs, stock against both patches, for the largest transcript here (rows in `session.messages`: 500 against 2,382): 39 MB against 72 MB of JS heap; 2.7 ms against 4.9 ms of main-thread time per streamed text delta (one per frame, 180 of them). A reviewer's synthetic chats: 13.5 ms per delta at 10,000 rows; 13 s of main-thread time and 607 MB to load 18,600 rows.
- Nothing bounds this, by the user's wish to load as much as possible. If a chat ever gets too slow, have the loader's callback stop at some number of rows (the button then stays for the rest). A limit in `h3e` alone doesn't help: the loader brings dropped replies back (and loaded rows raise the limit), while dropped tool calls stay lost.
- Upstream draws the newest rows first and the rest just after only in Electron, without a screen reader or a waiting permission prompt, and with its experiment gate on; otherwise (as in headless Chrome) it draws all rows at once (0.2 s for 1,956 rows).
- When a chat catches up with work done elsewhere (in a terminal, say), upstream loads the session anew, which drops the pages above the compaction; the loader brings them back, but a reader who was up there loses their place.
- The "Rewind to…" dialog has a "Show older messages" button and a place to load from of its own.
