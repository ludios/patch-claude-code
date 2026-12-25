# Re-anchoring patterns after an extension update

## Recipe

1. Run `./patch-claude-code`. It lists every pattern that it couldn't apply, with its file and feature, under the version's name. Only the newest version must patch fully; VS Code doesn't load the older ones after a reload.
2. For each broken pattern, compare its anchor in the old and the new pristine bundle (`webview/index.js.orig-font`, `extension.js.orig-font`) with `rg -o '.{0,200}ANCHOR.{0,300}'`. In the regexes that the messages show, `ID` stands for `[\w$]+`, so replace it in an anchor that you copy. The deminified history in `~/code/crawling/claude-code-size-analysis/code-history` (git tags = versions) helps with reading, but keep the regexes on the minified files.
3. If a replacement calls a minified identifier captured from elsewhere (such as a callback found by a lookahead), check that the identifier is in scope where the replacement uses it. A script that prints the innermost function around each byte offset (acorn through deno, nothing installed):

   ```js
   import * as acorn from "npm:acorn@8";
   import * as walk from "npm:acorn-walk@8";
   const [file, ...offsets] = Deno.args;
   const text = await Deno.readTextFile(file);
   const ast = acorn.parse(text, {ecmaVersion: "latest", sourceType: "module"});
   for (const offset of offsets.map(Number)) {
   	let best = null;
   	walk.fullAncestor(ast, (node) => {
   		if (/Function/.test(node.type) && node.start <= offset && offset < node.end && (!best || node.start > best.start))
   			best = node;
   	});
   	console.log(offset, "->", best.start, text.slice(best.start, best.start + 60));
   }
   ```

   Run it outside the extension directory: `deno run -A scope.mjs FILE OFFSET...`.
4. Also diff the stock CSS rules of each restyled component between the two versions (normalize the 6-character CSS-module hashes first). In 2.1.331, a table restyle silently defeated a patch while every anchor still matched. For the design goal (see "Working in this repo"), also diff the two versions' (selector, font-size) pairs.
5. After the patcher succeeds, compare how often each pattern matches in the old and the new version; a sweep whose count jumps deserves a look. This Python code, run in the repo, prints the patterns whose counts differ between the two newest versions (both must have been patched once):

   ```python
   import runpy
   patcher = runpy.run_path("patch-claude-code")
   dirs = [d for d in patcher["extension_dirs"]() if (d / "package.json").is_file()][-2:]
   for rel, features in patcher["patterns"](True).items():
       texts = [(d / (rel + ".orig-font")).read_text(encoding="utf-8") for d in dirs]
       for feature, entries in features.items():
           for pattern in (p for entry in entries for p in (entry if isinstance(entry, list) else [entry])):
               texts, counts = zip(*(pattern.compiled().subn(pattern.replacement, text) for text in texts))
               if len(set(counts)) > 1:
                   print(rel, feature, *counts, pattern.regex)
   ```

## Version history of breaks

- 2.1.331: 9 anchors (fixed in ee81160bd11d..a696ba0161f7). Monaco moved to on-demand `webview/monaco.js` + `monaco.css` (so the Monaco font variable is patched in monaco.css); esbuild-style module inits (`A();`) between a CSS-module map and the next function; constant-folded empty `...{}` spreads in props; the spinner row's children became an array. Upstream began skipping updateUsage for `<synthetic>` messages, and the first-week questions card moved into the welcome screen, so those two patches were dropped. Markdown tables became `display:block` with sideways scrolling and lost their border, which silently dropped the table patch's outer lines (reviews caught it; see step 4).
- 2.1.332: 3 anchors (fixed in 42f9851336dc, 504bb8415a39). Switched-off features folded into `X=void 0` declarations (and unused props such as `words:r`); extension.js's openURL starts with `if(this.isConfined()){...}` (confinement happens only on macOS with managed settings); KaTeX moved to on-demand `webview/math.js` (the copy listener stays in index.js). A new chat-font rule with a box-drawing fallback (`…,"Mod cells"`) joined the Inter Display sweep, which keeps the fallback.
- 2.1.333 to 2.1.337: 9 index.js anchors broke by 2.1.337 (fixed in 057a4f31e9a1, then after reviews 3cef0459c467, 4b68bc4aab10, 805505e912e3, cd857acdf378; 057a4f31e9a1's message wrongly dates the second look to 2.1.337). The bundle grew from 1.8 MB (2.1.332) to 3.0 MB because a second look, added in 2.1.333, is not folded away:
  - The `claudeCode.newLook` setting (in 2.1.337 a boolean, default false, user settings only, needs a window reload) puts `data-look="new"` on the webview's body; a minified function (`w()` in 2.1.337) tests it. The `tengu_velvet_chipmunk` gate switches the new look off remotely. The extension also offers the new look to the user.
  - The new look loads `webview/newLook.css` instead of `index.css`, so none of the patcher's changes to `index.css` reach it (a reviewer reports that it does load the patched `monaco.css`), while its JS changes still run. The patcher targets the old look only.
  - New-look code appears as `w()?A:B` branches, `...w()?{…}:void 0` spreads and extra props in statements that patterns anchor on.
  - The new look's Agents pill counts running background tasks itself (`tasksPill`: non-ambient `local_bash`, `monitor_mcp`, `monitor_ws`, `local_workflow`, shown through the pill's `words` prop). With the patcher, the new look's pill can read "1 task · 1 task".
  - `visiblyBusy` is now `rowsBusy` (busy, or drawing a reopened conversation's saved messages before it loads) with the host responding and the session not held elsewhere.
  - Since 2.1.337, the footer gets `onOpenAgentMap` as a `useCallback` of `()=>open("footer_pill")` (in the same component as the spinner row); up to 2.1.336, it was the inline arrow.
  - Lessons from the reviews: a skip like `[^;]*?` can leave the props object it means to stay in and patch a neighbor with no warning; inside props, skip with `(?:[^{}]|\{[^{}]*\})*?`. When a replacement assigns to or declares a captured name, check in the regex that the name is declared there (a `,` before an assignment doesn't prove a declaration).
- 2.1.338 to 2.1.339: 9 anchors broke by 2.1.339 (fixed in 4e6060bc5673), and two patches were defeated without a warning (fixed in 63ab45528fbe and, after reviews, 9d6bd1720583, 37f8414a8805, 5f00ef8422d0). Only 2.1.339 was looked at; 2.1.338 was never installed here.
  - `index.js` now wraps about 600 modules in lazy initializers (`var X=M(()=>{…})`), so a CSS-module map is assigned inside one (`var D1=M(()=>{Os={root:…}});`), not declared with its value. Function declarations stay at the top level, and code that the patcher adds at the top level still runs when the webview starts (checked in headless Chrome: the webview starts without errors, and a copy gives markdown).
  - Small shape changes: an extra prop (`owner`) or parameter after the ones a pattern names; a nested block in a click handler; a second selector on a CSS rule (`.permissionsContainer_X,.bannerOverCard_X{…}`); `openURL(url, options)` in extension.js.
  - The session's reported state moved into a function of (session, busy) that returns `"waiting_input"`, `"running"` or `"idle"`; the new look also calls it for sessions that are not the panel's active one, and marks such a session unread when its state becomes idle. The patcher changes only the function's final `"idle"` (to running while tasks run), so that a held peer message still reports `"waiting_input"`. The footer merges the agents of running workflows into the Agent map's agents before counting them, and in the old look also shows the Agents pill once a workflow has run (`hasRunWorkflow`). With the patcher, a running workflow reads as e.g. "3 agents · 1 task".
  - New "drawings": a code block (or a tool row's cell) whose text has box-drawing characters on two neighboring lines gets `data-drawing`, a monospace size of .9em (.85em in tool cells) and `line-height:normal`, with the lines inside 1px tighter, so that the characters join. The patcher's `pre{line-height:1.5}` for replies beat that rule while every anchor matched (found by step 4), and its 3-line height for clipped tool cells assumed a line height of 1.5 (found by the reviews).
  - `package.json`'s `main` is now `start.js`, which runs `extension.js` from a V8 code cache (`extension.<electron or "none">-<node>-<arch>.compiled`, written 20 seconds after a start without one). The cache file is one SHA-256, computed over the bytes of extension.js followed by the cached code, and then the cached code. start.js uses the cached code only if that sum fits, so a patched (or restored) extension.js is compiled afresh, and the patcher doesn't need to do anything about it.
  - On its first start in a desktop VS Code where `claudeCode.newLook` isn't set and the extension's global storage directory doesn't exist yet, the extension can set `claudeCode.newLook` to true in the user settings (`w5t` in extension.js; it has two more conditions that weren't read). An existing install is not switched.
  - The three patterns for the reported state, the Agents pill's flag and the markdown CSS-module map match only the 2.1.339 shapes, so on 2.1.337 the patcher now leaves out copy-as-markdown and the task indicators.
  - Also new, untouched by the patcher: find-in-chat (`::highlight(found)`), and VS Code context-menu commands for links (`claude-vscode.copyLink` and others) that the new look uses.
- 2.1.340 to 2.1.348: 4 anchors broke by 2.1.348 (the thinking row and the markdown map, fixed in 21ea92f9f384; the Agents pill's flag and its button, dropped with the pill's wrapper pattern, which still matched, in b4b835be713c), and two CSS rules got past the patcher without a warning (fixed in d312e31760a9, 612482ebdc47). Only 2.1.348 was looked at here; the commit messages and comments of that day date some changes to 2.1.348 that came earlier. Reviewers who compared the published bundles date them: the old look's task pill to 2.1.341, the banner's own rule and the thinking row's variable to 2.1.345, the plain markdown map and `--mod-font-family` to 2.1.347.
  - Most of 2.1.339's lazy initializers are gone: the markdown CSS-module map is declared with its value again (`var cs={root:…};`).
  - `index.js` and `extension.js` are pure ASCII now (`\u00b7`, `\u2026`), so a regex must not anchor on a literal non-ASCII character of the bundle. A patched `index.js` still has the patcher's own non-ASCII text; the webview loads it as a module, which is always read as UTF-8.
  - The thinking row computes `hasText=!!block.thinking&&!!block.thinking.trim()` once and tests it. While a closed thought streams, the row also keeps its block in a module-level WeakSet, which the code that processes stream events reads (what for was not looked into).
  - Lesson from the reviews: an optional alternative inside a sweep can't warn when its one rule changes shape, because the sweep's other matches still satisfy it; give such a rule a pattern of its own.
  - The old look's Agents pill counts background tasks itself (see "Background tasks, copying and commit links"), so the patcher's three pill patterns were dropped.
  - Found by step 4: the rule of the element that holds what a mod draws (`gr.root`, around `[data-engine-markdown]` trees) became `font-family:var(--mod-font-family,var(--vscode-chat-font-family)),"Mod cells"` (the body's `--mod-font-family` is the chat font with `"Mod cells"` put before `sans-serif`), which the font sweep passed by; and the voice call banner's `.bannerOverCard` got a rule of its own, apart from `.permissionsContainer`.
  - New and untouched: a `.rating` line under an auto-mode block ("Was this block right?", `font-size:.85em`; shown only when the session's config lists its channel in `blockRatingChannels`, with analytics and product feedback on), a third `.card` at `.95em`, a "Show older messages" button in the chat, inside `.olderMessages` (patched on 2026-12-22, see "Webview and VS Code host facts"), and `dir` attributes with `unicode-bidi:isolate` in markdown.
  - The two re-anchored patterns (the thinking row's and the markdown map's) match only the 2.1.348 shapes, so on 2.1.339 the patcher now leaves out the thinking-token count and copy-as-markdown.
- 2.1.349 to 2.1.354: 1 anchor broke by 2.1.354 (the spinner row, which left out the whole group of background-task indicators; fixed in 2fd67a9a534f, then after reviews 11a602e894cd). Only 2.1.354 was looked at here. Reviewers who compared the published bundles say that upstream's line about background tasks (and `showsWaits`) is in the spinner's element since 2.1.349, that the row's class variable and the old look's retry note came in 2.1.354, and that neither the old nor the new pattern matches 2.1.349 to 2.1.353.
  - The spinner row's class comes from a variable declared between the flag and the row: in the old look, while the flag is set and an API request is being retried, the row also gets `retryRow` and, after the spinner's element, the retry note (`RetryNote`, which the new look already had; `.retryRow>:last-child` is `.9em`). The retry state of a session is cleared by the next stream event or assistant message, not by the turn's end, so it can be stale after a turn that ended in failed retries.
  - The spinner's element has two children: the spinner (under the flag) and upstream's own line about background tasks (see "Background tasks, copying and commit links"). The patcher used to widen the flag; it now leaves the flag alone, gives `pccLabel` the flag's conditions about waiting prompts, shows the spinner for either, and leaves upstream's line out while the label shows. In the new look, the component that keeps the row's height (`showsSpinner`) thus gets false while the label shows; a reviewer reports that it can then skip the snapshot that keeps the last turn's place when the last task ends while the chat is scrolled up (not checked here).
  - Lessons from the reviews: put an added prop after the props that the pattern skips over, so that a later spread or prop of the same name cannot replace it; to capture "the next X", forbid X in the skipped text (`(?:(?!X:).){0,N}X:(…)`), or a value of another shape makes the regex go on to a later X; copy a captured condition in parentheses; a `let` lead-in that must stay at the statement's top level is `(?:[^;{}()]|\{[^{}]*\}|\([^()]*\))*?`.
  - The pattern matches only the 2.1.354 shape, so on 2.1.348 the patcher now leaves out the background-task indicators.
  - Step 5: the Inter Display sweep went from 19 to 23 matches (the texts of a new animated announcement overlay: `.overlay`, `.stage`, `.page`).
  - New and untouched, all smaller than normal: the retry note; a sandbox ask inside a tool call (`.ask`, `.line` and `.docs` at `.9em`, with a monospace `.quote` that has no size of its own; `session.sandboxAsk` also makes the reported state `"waiting_input"`); `.resetTime` (`.92em`); `.retentionNote` (`.9em`, in the Sessions list); the overlay's `.tag`, `.foot`, `.aside` and `.more`.
  - Old and left alone (from the reviews): the spinner draws the label in an `aria-hidden` span, and its text for screen readers stays "Claude is working"; the click target can't be focused; `showPicked` (with `openNewInTab`) opens a picked session in a new tab while the active session reports "running", which the patcher's state makes true while its background tasks run.
  - Also new: `resources/claude-code-voice.vsix`; a `data-typed` attribute on AskUserQuestion options; `.tail>.userMessageContainer:first-child` (spacing of the first held prompt).
