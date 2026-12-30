# IRC layout

On 2026-12-30, the user asked for the bullet beside each message to become an HH:MM:SS time in the color of its status, and for the prompt bubble to become "more IRC-style". They showed two IRC clients: time, right-aligned nick, vertical line, text, without backgrounds.

- Of three rendered versions, the user chose a prompt as a flat line across the chat in the blue of the old bubble, without nicks. The others were a nick column without a background (as in the screenshots, but it takes about 60px of width and repeats "Claude" on nearly every row) and neither of the two (prompts are hard to find when scrolling). These reasons are from the question that the user answered, not the user's own.
- Later that day, the user replaced the blue with a translucent white, which brightens the tiles. Of samples with an opacity from 8% to 44%, they chose 18%. White has the relative luminance of the old blue (`#506195`), averaged over a tile, at an opacity of 27% to 36%, depending on the background, with a median of 34% over 300 random ones. At 18%, the prompt's text has a WCAG contrast of 5.6:1 to 8.7:1 on the tiles of 300 random backgrounds; on the blue it had 4.5:1.
- `/btw` questions follow the prompts, as the user had asked for earlier.
- There was a vertical line between the times and the text, as in the user's screenshots. The same day, the user first asked for a fainter one, and then for its removal. The gap of 20px is what was left of the space around it.
- With the removal of that line, the user asked for the wavy date lines to span the whole width. They go from edge to edge, like the prompts. The wavy "Switched to MODEL" lines are the same component without the class `dayLine_`. They stay in the text's column, because there is a time beside them.

## Facts (2.1.358, old look)

- The times are in the left padding of `.messagesContainer_`, so what isn't a row (notices, the spinner) is to the right of the times too. Date lines undo that padding with negative margins. The times are at a negative `left`.
- Rows with a time: replies, thoughts, tool calls, everything drawn by the prompt component (also interruptions, messages from other agents and finished background tasks), fold rows, "Collapse" and running subagents. Rows that keep a bullet: the to-do list in Focus view, "+N more agents" and rows that failed to draw. "Collapse" has the time of the last message of its steps, which can be the result of the last tool call. "Idle…" and "Compacted" have neither, as upstream.
- The time of a message is that of the transcript, which is when the CLI had all of it: for a tool call, about when it started to run. A message that is still being written shows when it started, so its time changes once. Upstream merges Read calls in succession into one message (`ReadCoalesced`) without a time, so the patcher gives that message the time of the first call. Look for other messages without a `createdAt` if a row in a reopened chat shows the time of opening.
- The next row can have an earlier time than the one above it, for example a prompt that was sent while a tool call was being written.
- Upstream's `<time>` is hidden, and with it the popup with the full date on hover. The date lines in the chat still say the day, unless `claudeCode.showMessageTimestamps` is off. They follow the CLI's `timeZone` setting, which the times ignore, as they ignore `showMessageTimestamps`. The user had not set `timeZone` (2026-12-30).
- Date lines are only between turns, because upstream takes the date of a turn from its start. So in a turn that goes past midnight, the replies after midnight are under the date of the day before.
- Beside a reply that starts with a `##` heading, the time is about 6px too high, as the bullet was.
- "Explored" rows, which folded tool calls outside Focus view, can't appear anymore: the functions that group the messages return groups of one. So their patches were dropped.

## Checking

`webview-harness/` shows all of this. Compare the top of each `[data-pcc-time]` row's `::before` with the row's first text in several saved sessions, with and without Focus view. In a prompt that starts with attachments, compare the centers of the time and of an attachment instead. The time's margin there assumes the height that upstream's `.pill_` rule gives the attachments (font size + 11px), and the patcher doesn't notice if that changes. Its page doesn't set `--vscode-descriptionForeground`, without which rows without a status have a time in the text's color.

For the wavy lines, use a doctored transcript with prompts on two days and a user message `<local-command-stdout>Set model to Opus 5.6</local-command-stdout>`. The date lines should have the left and right edges of the prompts, and the "Switched to" line should start where the text does.
