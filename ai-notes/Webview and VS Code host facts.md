# Webview and VS Code host facts

Verified on the extension versions named; re-check after big updates.

## Rendering

- The webview runs React 18.3.1 (ref callbacks can't return cleanups).
- Select assistant replies by `[data-testid=assistant-message]`; `data-assistant-message` exists only from about 2.1.329.
- The markdown component (`.root_<hash>`) also renders thinking (`.thinkingContent_`), compaction summaries, option previews, slash-command results and banners, which are not under an assistant message. Markdown inside `.slashCommandResultMessage_` and `.previewBody_` is all monospace, so its inline code keeps the stock style.
- The tool-header classes also render in the Agent map's rows (`li.toolCall_`, flex, last child `overflow:hidden`), where `line-height:1` clips descenders; the patch scopes it to `.toolSummary_`.
- The extension feeds VS Code's `chat.fontSize` (default 13) into `--vscode-chat-font-size`, live; the body, the prompt input and about 40 rules size from it. The theme and the chat font size are client settings that this server can't read; theme-dependent CSS keys on the body's `.vscode-dark` / `.vscode-light` / `.vscode-high-contrast` classes.
- Text at its parent's x-height, whatever the two fonts: `font-size:2ex;font-size-adjust:.5`, plus `line-height:1` where a taller line would show. (`font-size-adjust:from-font` uses the element's own font, so it doesn't work.)
- An inline element's 2px vertical padding made Chrome draw its text 1 device px below the baseline at 125% and 175%; `padding:0` fixed it.
- On Linux, Chrome matches the font only as "Inter Display" (fontconfig's name), not as `InterDisplay`.
- Stock `.root_HASH code{word-break:break-word}` makes inline code's min-content about one character, so tables squeeze columns of it. `overflow-wrap:break-word` doesn't lower min-content, and `word-break:normal` is needed to beat an inherited `break-word`.
- An animated (SMIL) SVG works as a webview panel's tab icon.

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
- Message timestamps follow the CLI's `timeFormat` setting (in `~/.claude/settings.json`), so 24-hour stamps needed no patch. Check for a built-in setting before writing a patch.
- The Sessions list opens tabs through `open_in_editor` → `claude-vscode.editor.open` with fullEditor=true, which sets `window.IS_FULL_EDITOR`: editor background instead of the sidebar's, hidden header title and buttons, and no automatic diff for Edit/Write prompts; saved per tab. The patcher makes those ordinary tabs (the user may want more session information in the header later). Reopen Closed Session, "Open in Primary Editor" and vscode:// links still open full-editor tabs.

## Older messages (2.1.354)

- Two separate things leave messages out of a chat. In the webview, a chat with more than 600 rows drops older ones, on reopening and live (`h3e`; its limits are `r9=600,JMt=300,n9=100,e4t=10`); the "Show older messages" button then shows only if a prompt or a notice was among the dropped rows, so a chat can lose most of its tool rows without a sign (a real one kept 500 of 1,956). And the extension's transcript reader returns only what follows the last compaction; the button then loads what precedes it, page by page (`getOlderMessages` in extension.js: a page ends at a prompt after about 200 messages or 4 MB, and at each compaction).
- The patcher makes the 600 infinite and has the button's component load page after page by itself. The first draw stays fast, as upstream draws the newest rows first and the rest just after.
- Measured on xclank with the largest transcript here (2,382 rows against stock's 500): everything loaded within about a second of opening; 72 MB of JS heap against 39 MB; 4.9 ms of main-thread time per streamed text update against 2.7 ms. If a much longer chat ever gets slow, a large finite limit in place of `1/0` is the knob.
- The "Rewind to…" dialog has a "Show older messages" button of its own, which shows only while the chat itself has older messages left to load.
