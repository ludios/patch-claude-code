# Thinking token counts

Verified on 2.1.339 (2026-12-08).

- The CLI's stream-json output has `{"type":"system","subtype":"thinking_tokens","estimated_tokens":N,"estimated_tokens_delta":D}` frames. N is the running total for the thinking block that streams, in steps of 50, derived from the API's `thinking_delta.estimated_tokens` during redacted thinking. The CLI's own SDK docs call it "approximate progress for spinners/pills, not the authoritative billed output_tokens".
- The webview's session keeps it in the `thinkingTokenEstimate` signal, which is cleared at each content_block_start, at message start and stop, and when the session isn't busy. The old look's thinking row (`thinkingTokenCount_` span) and the new look's ThinkingWord show it, animated between the steps of 50.
- Probes (`claude -p --output-format stream-json --verbose --include-partial-messages`): last estimate 3,950 vs. 4,071 billed, 4,250 vs. 4,348, and 180 vs. 56 for a short thought.
- The billed count is `usage.output_tokens_details.thinking_tokens`, for a whole API message. In a live stream, it arrives only in `message_delta`; the CLI's per-block `assistant` messages carry message_start's usage (e.g. `output_tokens: 7`, without details). Transcripts store the final usage on every line of the message, along with `thinkingDurationMs`, `thinkingDisplay` and `apiBlockIndex`.
- About 20% of messages with thinking (409 of 1,995 in recent transcripts) have two or more thinking blocks, e.g. a hidden 35 s block followed by a 1 ms block with text.
- The webview makes one row per content block. `session.streamedAttempt.rows` holds the main thread's streamed rows of the current message. The CLI's finished block replaces the streamed row, and `adoptTimingFrom` carries the timing over (and, with the patcher, `pccThinkingTokens`).
- The user chose to keep the last estimate on the row, not the billed count (which would need per-message bookkeeping and a rule for which thinking row shows it).
