# Re-anchoring patterns after an extension update

## Recipe

1. Run `./patch-claude-code` and keep only the newest version's warnings, e.g. `./patch-claude-code 2>&1 | awk '/^anthropic.claude-code-2.1.NNN/{p=1} p' | grep -v -E '^\s+\S+: [0-9]+x /'`. Only the newest version must patch fully; older directories are leftovers that VS Code no longer loads after a reload.
2. For each broken pattern, compare its anchor in the old and the new pristine bundle (`webview/index.js.orig-font`, `extension.js.orig-font`) with `rg -o '.{0,200}ANCHOR.{0,300}'`. The deminified history in `~/code/crawling/claude-code-size-analysis/code-history` (git tags = versions) helps with reading, but keep the regexes on the minified files.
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
4. Also diff the stock CSS rules of each restyled component between the two versions (normalize the 6-character CSS-module hashes first). In 2.1.331, a table restyle silently defeated a patch while every anchor still matched.
5. After the patcher succeeds, compare the per-pattern match counts (`Nx /regex/` lines) of the old and the new version; a sweep whose count jumps deserves a look.

## Version history of breaks

- 2.1.331: 9 anchors (fixed in ee81160bd11d..a696ba0161f7). Monaco moved to on-demand `webview/monaco.js` + `monaco.css` (so the Monaco font variable is patched in monaco.css); esbuild-style module inits (`A();`) between a CSS-module map and the next function; constant-folded empty `...{}` spreads in props; the spinner row's children became an array. Upstream began skipping updateUsage for `<synthetic>` messages, and the first-week questions card moved into the welcome screen, so those two patches were dropped. Markdown tables became `display:block` with sideways scrolling and lost their border, which silently dropped the table patch's outer lines (reviews caught it; see step 4).
- 2.1.332: 3 anchors (fixed in 42f9851336dc, 504bb8415a39). Switched-off features folded into `X=void 0` declarations (and unused props such as `words:r`); extension.js's openURL starts with `if(this.isConfined()){...}` (confinement happens only on macOS with managed settings); KaTeX moved to on-demand `webview/math.js` (the copy listener stays in index.js). A new chat-font rule with a box-drawing fallback (`…,"Mod cells"`) joined the Inter Display sweep, which keeps the fallback.
- 2.1.333 to 2.1.337: 9 index.js anchors broke by 2.1.337 (fixed in 057a4f31e9a1, then after reviews 3cef0459c467, 4b68bc4aab10, 805505e912e3, cd857acdf378; 057a4f31e9a1's message wrongly dates the second look to 2.1.337). The bundle grew from 1.8 MB (2.1.332) to 3.0 MB because a second look, added in 2.1.333, is not folded away:
  - The `claudeCode.newLook` setting (in 2.1.337 a boolean, default false, user settings only, needs a window reload) puts `data-look="new"` on the webview's body; a minified function (`w()` in 2.1.337) tests it. The `tengu_velvet_chipmunk` gate switches the new look off remotely. The extension also offers the new look to the user.
  - The new look loads `webview/newLook.css` instead of `index.css`, so none of the patcher's CSS reaches it, while its JS changes still run. The patcher targets the old look only.
  - New-look code appears as `w()?A:B` branches, `...w()?{…}:void 0` spreads and extra props in statements that patterns anchor on.
  - The new look's Agents pill counts running background tasks itself (`tasksPill`: non-ambient `local_bash`, `monitor_mcp`, `monitor_ws`, `local_workflow`, shown through the pill's `words` prop). With the patcher, the new look's pill can read "1 task · 1 task".
  - `visiblyBusy` is now `rowsBusy` (busy, or drawing a reopened conversation's saved messages before it loads) with the host responding and the session not held elsewhere.
  - Since 2.1.337, the footer gets `onOpenAgentMap` as a `useCallback` of `()=>open("footer_pill")` (in the same component as the spinner row); up to 2.1.336, it was the inline arrow.
  - Lessons from the reviews: a skip like `[^;]*?` can leave the props object it means to stay in and patch a neighbor with no warning; inside props, skip with `(?:[^{}]|\{[^{}]*\})*?`. When a replacement assigns to or declares a captured name, check in the regex that the name is declared there (a `,` before an assignment doesn't prove a declaration).
