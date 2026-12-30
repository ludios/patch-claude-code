# Chat backgrounds

The user looks at about 40 projects all day, and found the same dark gray in all of them bleak. On 2026-12-30 they asked for a random tiled background from their diamond-maker project for each project, dark enough for white text, without annoying patterns like stripes, and for a command to get another one. Later that day they asked for a full history and a command to undo. The comment at the top of `chat-background.js` has the format of the files with the history.

## Where things are

- What counts as dark and quiet is in diamond-maker, not here: the mood `slate` in its `src/lib/random.ts`, and "Randomize" in its `ai-notes/Choosing the color model.md`. To change the taste of the backgrounds, change that mood, then run `node build-diamond-maker.mjs` here and commit the new `diamond-maker.js`.
- The bundle is checked in because the repo has to work without a checkout of diamond-maker. It is unminified, so that a diff of it can be read. It is bundled for node, because the browser build also contained ayy's inspector (65 KB instead of 39).
- A mod (Claude Code's plugin API) can't do this: its themes have a `backdrop`, but editors don't draw it (`look.md` of the plugin-authoring skill, 2.1.358).

## How it reaches the page (2.1.358)

- `getHtmlForWebview` in extension.js writes `--pcc-background` into the page's `:root` rule, so a page never shows the plain color first. `/bg-new` and `/bg-undo` send `open_url` with `pcc:bg-new` and `pcc:bg-undo`, a request that upstream's webview can already make, and extension.js then posts `{type: "pcc-background", value}` to all of the window's webviews. A hidden tab may miss that message, or be loaded again from old HTML, so every page also gets the current background when it sends its `init` request.
- Other windows on the same folder show a new background only in chats that are opened or reloaded after it.
- The chat's elements between the root and the text are transparent, and the root doesn't scroll, so scrolling doesn't move the tiles. The fade at the chat's bottom edge paints the same tiles again with a mask. They line up because both start at the bottom left of boxes with the same bottom and left edges. In a chat that is at most 500px wide, the side panel is below the chat, so the edges differ, and the fade is left out. (`background-attachment: fixed` would line them up too, but the rule that keeps the fade off the scrollbar needs `local`.)
- The sign-in screen (`.container_<hash>` with `--app-primary-background`) still covers the tiles with the plain color.
- Only dark themes show the tiles. The new look isn't covered.

## Subpixel text (ClearType)

The user wants ClearType for the monospace text, as in mintty. Chrome draws text with it only if all of these are true (checked in Chrome on Linux on 2026-12-30, with 2.1.358, and not on the user's Windows client):

- Subpixel text is on in the app. In screenshots of the user's VS Code from December 2026, all text was gray, in the editor and the file tree too, while mintty beside it had colored edges. So something turns it off for the whole app: probably `"disable-lcd-text": true` in the client's `argv.json`, or the flag `--disable-lcd-text`. CSS can't turn it on again.
- All text in the compositor layer is on a background that Chrome knows to be opaque. With the tiles, the layer of the chat is transparent, so all of its text is gray at a scale of 150% or more. That is why each tool call's box gets a layer with a plain background. (At 100% and 125% Chrome doesn't give the chat a layer of its own, and all of its text has colored edges, even right on the tiles.)
- The layer doesn't have `will-change: transform`. `transform: translateZ(0)` and `will-change: opacity` are fine.

Things that keep a layer from qualifying although it looks opaque: a background with both a border and rounded corners; text right on a rounded background; a clip with rounded corners around text that overflows it; a mask.

At 150% or more, the chat font and the code blocks in replies stay gray, because they are right on the tiles or on a translucent background.

To check it, start Chrome with `--enable-lcd-text --force-device-scale-factor=1.75` and with `FONTCONFIG_FILE` naming a config that sets `rgba` to `rgb` and `antialias` to true. Clear the harness's emulated screen with `Emulation.clearDeviceMetricsOverride`. Then record a trace with the categories `cc` and `disabled-by-default-cc.debug` while taking a screenshot: each layer in it has a `lcd_text_disallowed_reason`, which is `none` if the layer qualifies. Check 100%, 125%, 150% and 200% too, because rounding to whole pixels can uncover a line of text at some scales only.

One layer for each box had no measurable cost in `bench.mjs --no-focus` in a chat at the row limit: over four runs each, 2.5 to 2.8 ms per scrolled frame without the layers, and 2.6 to 3.0 ms with them.

## The commands

- An undo adds the line `undo` to the project's file, because deleting the last line would lose a background from the history, and adding the previous background again would make a second undo go forward to the one just undone.
- They were first called `/newbg` and `/undobg`. The user prefers `/bg-new` and `/bg-undo`, to go with other commands.
- Enter in the "/" menu runs the best match if the typed text is the start of its name, or of the rest of its name from any word on, even if the text is the full name of a command that isn't in the menu. So `/undo`, another name of upstream's `/rewind`, ran the new command. The patcher now gives the menu's Rewind entry the alias `undo`, which ranks first as an exact match; `/un` + Enter also opens Rewind because of that. `/bg` + Enter runs `/bg-new`.
- Check for such clashes whenever a command is added to the menu. Upstream's names are in two forms in index.js: `names:["btw"]`, and calls of a helper such as `_f("rewind",["rewind","checkpoint","undo"])`. Type each name that starts like a word of the new command in a real window, and press Enter.
- `/bg-undo` goes back from the background that the file has, not from the one that the window shows. They differ if another window on the same folder changed it.

## Checking

- With 16 candidates for each new background, the two most similar of 40 projects differ by 0.077 (`pattern_difference`), as opposed to 0.008 with one. A new background takes about 75 ms.
- Over 3,000 draws, the lowest WCAG contrast of `#bbb` text was 6.8:1, and the median 8.4:1. On the stock `#181818` it is 9.25:1.
- The pages of `webview-harness/` don't come from `getHtmlForWebview`, so set `--pcc-background` on `<html>` there.
- For the commands themselves, use a real window; see "The whole extension in a real window" in `Checking patches without reloading VS Code.md`.
