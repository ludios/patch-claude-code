# Chat backgrounds

The user looks at about 40 projects all day, and found the same dark gray in all of them bleak. On 2026-12-30 they asked for a random tiled background from their diamond-maker project for each project, dark enough for white text, without annoying patterns like stripes, and for a command to get another one. Later that day they asked for a full history and a command to undo. The comment at the top of `chat-background.js` has the format of the files with the history.

## Where things are

- What counts as dark and quiet is in diamond-maker, not here: the mood `slate` in its `src/lib/random.ts`, and "Randomize" in its `ai-notes/Choosing the color model.md`. To change the taste of the backgrounds, change that mood, then run `node build-diamond-maker.mjs` here and commit the new `diamond-maker.js`.
- The bundle is checked in because the repo has to work without a checkout of diamond-maker. It is unminified, so that a diff of it can be read. It is bundled for node, because the browser build also contained ayy's inspector, which is 26 KB.
- A mod (Claude Code's plugin API) can't do this: its themes have a `backdrop`, but editors don't draw it (`look.md` of the plugin-authoring skill, 2.1.358).

## How it reaches the page (2.1.358)

- `getHtmlForWebview` in extension.js writes `--pcc-background` into the page's `:root` rule, so a page never shows the plain color first. `/bg-new` and `/bg-undo` send `open_url` with `pcc:bg-new` and `pcc:bg-undo`, a request that upstream's webview can already make, and extension.js then posts `{type: "pcc-background", value}` to all of the window's webviews. A hidden tab may miss that message, or be loaded again from old HTML, so every page also gets the current background when it sends its `init` request.
- Other windows on the same folder show a new background only in chats that are opened or reloaded after it.
- The chat's elements between the root and the text are transparent, except in the boxes of tool calls, and the root doesn't scroll, so scrolling doesn't move the tiles. The fade at the chat's bottom edge paints the same tiles again with a mask. They line up because both start at the bottom left of boxes with the same bottom and left edges. In a chat that is at most 500px wide, the side panel is below the chat, so the edges differ, and the fade is left out. (`background-attachment: fixed` would line them up too, but the rule that keeps the fade off the scrollbar needs `local`.)
- The sign-in screen (`.container_<hash>` with `--app-primary-background`) still covers the tiles with the plain color.
- Only dark themes show the tiles. The new look isn't covered.

## Subpixel text (ClearType)

The user wants ClearType for the monospace text, as in mintty. Until 2026-12-30, all text in their VS Code was gray, because the client's `argv.json` had `"disable-lcd-text": true`. CSS can't undo that.

With that setting gone, Chrome draws text with colored edges only in a compositor layer whose text is all on a background that it knows to be opaque. This was measured in Chrome 159 on Linux with 2.1.358, and not on the user's Windows client:

- At a display scale of 150% or more, a chat that is long enough to scroll has a layer of its own. The tiles make that layer transparent, so text right in it is gray: prose, and code blocks in replies. The patcher gives each tool call's box an opaque layer inside of it. At 100% and 125%, the chat doesn't get a layer of its own, and all of its text has colored edges.
- These kept a tool call's layer from qualifying: painting its background on the element that also has the border and the rounded corners; a label right on the grid's rounded background; rounded corners on a cell that clips its text. `will-change: transform` on the element or around it also does. `will-change: opacity` and `transform: translateZ(0)` don't, but a transform moves upstream's "Copy Link" menu away from the pointer.
- Text in an element with `opacity` or a mask is gray even if the layer around it qualifies.
- Tiles that scroll with the chat would give all of its text colored edges, without the extra layers. The user tried that on 2026-12-30 (`c506d162b104`, reverted), and finds a background that stays still more beautiful. Don't propose it again.
- If `editor.background` is translucent, the boxes don't qualify.

To check it:

- Put a `google-chrome-stable` first in `PATH` that adds `--enable-lcd-text --force-device-scale-factor=1.75` and sets `FONTCONFIG_FILE` to a config with `rgba` set to `rgb`. `webview.mjs` starts that one. Then send `Emulation.clearDeviceMetricsOverride`, and set `--pcc-background` on `<html>`.
- Look for colored edges in a screenshot. To see why a layer doesn't qualify, record a trace with the categories `cc` and `disabled-by-default-cc.debug` during the screenshot: picture layers have a `lcd_text_disallowed_reason`.
- Check 100%, 125%, 150% and 200% too, because rounding to whole pixels can uncover a line of text at some scales only.

The layers didn't make a chat at the row limit measurably slower on the main thread (`bench.mjs --no-focus`, with the layers on at a scale of 100% too). They do take GPU memory: reviewers measured 10 to 55 MiB more in chats with 650 to 1,100 Bash calls. So the patcher adds them only at 150% or more.

## The commands

- An undo adds the line `undo` to the project's file, because deleting the last line would lose a background from the history, and adding the previous background again would make a second undo go forward to the one just undone.
- They were first called `/newbg` and `/undobg`. The user prefers `/bg-new` and `/bg-undo`, to go with other commands.
- Enter in the "/" menu runs the best match if the typed text is the start of its name, or of the rest of its name from any word on, even if the text is the full name of a command that isn't in the menu. So `/undo`, another name of upstream's `/rewind`, ran the new command. The patcher now gives the menu's Rewind entry the alias `undo`, which ranks first as an exact match; `/un` + Enter also opens Rewind because of that. `/bg` + Enter runs `/bg-new`.
- Check for such clashes whenever a command is added to the menu. Upstream's names are in two forms in index.js: `names:["btw"]`, and calls of a helper such as `_f("rewind",["rewind","checkpoint","undo"])`. Type each name that starts like a word of the new command in a real window, and press Enter.
- `/bg-undo` goes back from the background that the file has, not from the one that the window shows. They differ if another window on the same folder changed it.

## Checking

- With 16 candidates for each new background, the two most similar of 40 projects differ by 0.09 to 0.11 (`pattern_difference`, 8 runs), as opposed to 0.01 to 0.02 with one. A new background takes about 0.1 s.
- Chrome draws a tile that repeats on the screen at a lower resolution if it has more than about 2048 * 2048 screen pixels, so its edges get soft (seen at 175% in headless Chrome 159). Hooks and cells can have 8 times as many, so `draw` passes over tiles that are too large at 175%, the user's scale. To check this, the screenshot has to be larger than the tile in one direction: a tile that doesn't repeat is always sharp.
- Over 3,000 draws, the lowest WCAG contrast of `#bbb` text was 6.9:1, and the median 8.8:1. On the stock `#181818` it is 9.25:1.
- The pages of `webview-harness/` don't come from `getHtmlForWebview`, so set `--pcc-background` on `<html>` there.
- For the commands themselves, use a real window; see "The whole extension in a real window" in `Checking patches without reloading VS Code.md`.
