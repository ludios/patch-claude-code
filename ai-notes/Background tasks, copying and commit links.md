# Background tasks, copying and commit links

## Background tasks (pccTasks)

- `session.backgroundTaskIds` holds only `local_agent` / `local_workflow` tasks (upstream's tab "running" state uses only these, so Bash `run_in_background` tasks didn't count); `session.backgroundTasks` holds all but `local_agent`, for the Agent map (`/tasks` opens it).
- The CLI's `system/background_tasks_changed` sends the whole live set each time, each task with an `ambient` flag ("not activity; hosts should exclude them from activity indicators"). extension.js counts non-ambient tasks only for idle detection and telemetry. Since 2.1.337, the new look keeps `isAmbient` and counts tasks in its own Agents pill; since 2.1.348, the old look does too (`session.backgroundTasks` entries have `isAmbient`).
- The design the user chose: a spinner row after the turn, "N background tasks: desc · desc", whose click opens the Agent map; a pulsing running dot in the footer's Agents pill; the tab's running icon also counting pccTasks. The done/unread mark stays stock, so a never-ending task (a dev server) can't suppress it.
- The Agents pill's task count is upstream's since 2.1.348 (the patcher's own was dropped in b4b835be713c, by the user's choice on 2026-12-16). Upstream counts non-ambient `local_bash`, `monitor_mcp`, `monitor_ws` and `local_workflow` tasks, and shows the pill while any runs. While no agent works, waits for permission or has failed: "2 tasks" with the running dot. While an agent works or waits: just "1 agent" (the patcher's pill read "1 agent · 2 tasks"). After an agent failed: "0 agents · 2 tasks" with the failed dot.
- `pccTasks` (every non-ambient task, agents too, as `[{description}]`) stays, because the spinner row's label counts agents and `backgroundTasks` leaves them out.

## Copy as markdown

- `copy-as-markdown.js` goes right after the top-level statement that defines the markdown component's CSS-module map (in 2.1.339, the map's lazy initializer; in 2.1.348, the map's own declaration again) and is called with `".root_HASH"`. It converts the selected live DOM to markdown, replacing only the text/plain of copies made by the webview's own copy listener (`handleCopy` in the deminified history).
- Upstream adds that listener only once KaTeX loads, and its range helper returns null when the selection holds no `.katex`; the patcher drops that early return and adds the listener at startup (a hoisted top-level function). The listener makes text/html with the selection's list, table and pre ancestors, without hidden or `user-select:none` text and buttons.
- Fixture facts: `.root_HASH p{white-space:pre-wrap}`; each formula sits in an inline `span[data-redrawn]`; KaTeX output is htmlAndMathml, with the TeX in `annotation[encoding="application/x-tex"]`.
- The "Copy response" hover button and `/copy [N]` already copy a whole reply's raw markdown.

## Commit links

- `commit-links.js`'s remark plugin turns a commit ID in a text node into an mdast inlineCode node whose `data.hChildren` is the hast link, so it renders as `<code><a href="git-commit:ID">`, the same DOM as a backticked ID. The webview's InlineCode renders any children; `String(children)` is "[object Object]", so its Insight/rule checks skip it.
- Inline code holding just one commit link copies as the bare ID: copying it in backticks broke round trips (fused with adjacent inline code; intraword emphasis turned literal), and GitHub auto-links only bare SHAs.
- Live markdown links are bare `<a>` elements. The patch inserts `.root_HASH a{text-decoration:var(--text-link-decoration,none)}.root_HASH a code{text-decoration:none}` after the stock `.root_HASH a code{...}` rule (not `:is(a,a code)`, which also matches code under an `a` outside the root).
- Commit IDs never wrap: `.root_HASH code>a[href^="git-commit:"]{word-break:normal;overflow-wrap:break-word}` keeps table columns from breaking IDs, yet an ID wider than its line still breaks instead of being clipped (`nowrap` clipped it).
