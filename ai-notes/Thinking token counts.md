# Thinking token counts

Verified on 2.1.339 (2026-12-08), whose minified names appear below. On 2.1.348 (2026-12-16), only the patcher's count was checked again, after its row pattern was re-anchored: a captured stream put the API's count (276) on the thinking block's signal. Since 21ea92f9f384, that pattern doesn't match 2.1.339.

## The CLI's live estimate

- The CLI's stream-json output has `{"type":"system","subtype":"thinking_tokens","estimated_tokens":N,"estimated_tokens_delta":D}` frames: N is the running total for the thinking block that streams, and D is the increment that the frame carries. The CLI's own SDK docs call it "approximate progress for spinners/pills, not the authoritative billed output_tokens".
- N has three sources (the last two reported by reviewers from mock-API runs, and matching the captures): the API's `thinking_delta.estimated_tokens` while the thinking is hidden (observed in increments of 50); ceil(length / 4) per delta of visible thinking text; and, when the block's `signature_delta` arrives, ceil(round(0.75 × signature length) / 4) if that exceeds the running total. The signature has a fixed overhead of about 170+ tokens, so that last frame dominates short thoughts.
- Probes (`claude -p 'PROMPT' --output-format stream-json --verbose --include-partial-messages`, Opus 5.5; each probe message had one thinking block, then a text block): last estimate 3,950 vs. 4,071 for the API's count; 4,250 vs. 4,348; and 180 (the signature-derived value) vs. 56.
- In the 40 newest transcripts on this machine (2026-12-08), among 1,634 messages with one thinking block, the signature-derived value exceeded the API's count by more than 25% in 69% of them, and by more than 2x in 44% (e.g. 220 for a median of 34 among thoughts under 50 tokens).

## The API's count

- `usage.output_tokens_details.thinking_tokens` counts the thinking tokens of a whole API message (a part of `output_tokens`). In a live stream, it arrives only in the stream's `message_delta` event; the CLI's per-block `assistant` frames carry message_start's usage (e.g. `output_tokens: 7`, without details). The CLI's `result` frame has the turn's total.
- Transcripts store the message's final usage and `apiBlockIndex` on every line of the message (one line per block); thinking lines also have `thinkingDurationMs` and `thinkingDisplay`. A stream that ended before `message_delta` leaves message_start's usage there (reported by a reviewer).
- In the same 40 transcripts, 409 of 1,995 messages with thinking (lines grouped by `message.id` within each file) had two or more thinking blocks, e.g. a hidden 35 s thinking block followed by a 1 ms thinking block whose `thinking` text isn't empty.

## In the webview

- The session keeps the estimate in the `thinkingTokenEstimate` signal. The typed frames set it in `processMessage`; the stream assembler also sums numeric `thinking_delta.estimated_tokens`, but only until the session has seen a typed frame. The assembler clears the signal at content_block_start, message_start and message_stop only when its own sum is defined, so an estimate from typed frames alone can stay until the session stops being busy.
- The old look's thinking row (`thinkingTokenCount_` span) shows the estimate while its block is partial, animated toward each new value; the new look's spinner word (the `ThinkingWord` export) shows it too.
- The assembler makes one streamed row per content block (`fallback` blocks get none). `session.streamedAttempt.rows` holds the main thread's streamed rows of the current message. The CLI's finished frame for a block replaces the streamed row, and `adoptTimingFrom` carries the timing over.
- A finished message row is drawn again only when one of the props in `tun` changes (its memo, `Gpe`, always redraws rows with a partial block). Late data reaches a finished row through signals on its blocks (like `toolResultSignal`), which a component must subscribe to: `Ee()` (preact's `useSignals`) or `signal.subscribe`.
- The extension builds a reopened conversation's frames from saved messages that keep the API `message` object (and adds `thinking_duration_ms` from the transcript, in `withFileChanges`).

- A thinking block whose `thinking` text isn't empty and whose signature decodes to "narration" (`bp`) is drawn by another component (`iHe`), without a count. In the 40 transcripts, all 444 messages with several thinking blocks were a hidden thought followed by a block with text, and only 3 of 1,694 single thinking blocks had text (none with a count), so the first thinking block of a message is the one that shows a count.

## The patcher's choice

The user first chose to keep the last estimate on a finished row (commit e82edb6896e0); after the signature-derived overshoot came out, they chose the API's count, shown on the first thinking row of each message (2af3e3e1cd9d, 735843ed82e2, 61fc4051ad9c). How it works: each thinking block gets a count signal in its constructor; `adoptTimingFrom` makes the finished block share the streamed block's signal; the assembler's `message_delta` case sets the signal of the message's first streamed thinking block; the row builder `cR` sets it for reopened frames; and the thinking row component subscribes to it. Not covered: interrupted thoughts and usage without `output_tokens_details` (no count), a non-streaming retry after stream errors (live frames take cR's streamed-row branch, so the count shows only after a reopen), and the Agent map's merge of saved and live rows.
