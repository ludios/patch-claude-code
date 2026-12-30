# Chat backgrounds

The user looks at about 40 projects all day, and found the same dark gray in all of them bleak. On 2026-12-30 they asked for a random tiled background from their diamond-maker project for each project, dark enough for white text, without annoying patterns like stripes, and for a command to get another one. Later that day they asked for a full history and a command to undo. The comment at the top of `chat-background.js` has the format of the files with the history.

## Where things are

- What counts as dark and quiet is in diamond-maker, not here: the mood `slate` in its `src/lib/random.ts`, and "Randomize" in its `ai-notes/Choosing the color model.md`. To change the taste of the backgrounds, change that mood, then run `node build-diamond-maker.mjs` here and commit the new `diamond-maker.js`.
- The bundle is checked in because the repo has to work without a checkout of diamond-maker. It is unminified, so that a diff of it can be read. It is bundled for node, because the browser build also contained ayy's inspector (65 KB instead of 39).
- A mod (Claude Code's plugin API) can't do this: its themes have a `backdrop`, but editors don't draw it (`look.md` of the plugin-authoring skill, 2.1.358).

## How it reaches the page (2.1.358)

- `getHtmlForWebview` in extension.js writes `--pcc-background` into the page's `:root` rule, so a page never shows the plain color first. `/bg-new` and `/bg-undo` send `open_url` with `pcc:bg-new` and `pcc:bg-undo`, a request that upstream's webview can already make, and extension.js then posts `{type: "pcc-background", value}` to all of the window's webviews. A hidden tab may miss that message, or be loaded again from old HTML, so every page also gets the current background when it sends its `init` request.
- Other windows on the same folder show a new background only in chats that are opened or reloaded after it.
- The tiles are on the chat's own scroller, so they scroll with the text. At first they were on the root and stayed still. The user agreed on 2026-12-30 to try the scrolling ones, because they let all of the chat's text have ClearType (see below).
- Around the scroller, the root shows the average color of the tiles: in the header, and under the scrollbar, where Chrome doesn't paint a background with `background-attachment: local`. The fade at the chat's bottom edge has that color too. Tiles in these places would stay still next to the moving ones.
- `background-size: 1px 1px` gives that average color, so extension.js doesn't have to send a second value. At 100% to 200%, it was even, and within 10 of 255 of the real mean in each channel.
- When messages are added at the top of the chat, the tiles jump, because they start there. Starting at the bottom would be worse: they would shift under the text with every new line.
- The side panels have tiles that stay still.
- The sign-in screen (`.container_<hash>` with `--app-primary-background`) still covers the tiles with the plain color.
- Only dark themes show the tiles. The new look isn't covered.

## Subpixel text (ClearType)

The user wants ClearType, as in mintty. Until 2026-12-30, all text in their VS Code was gray, because the client's `argv.json` had `"disable-lcd-text": true`. CSS can't undo that.

With that setting gone, Chrome draws text with colored edges only in a compositor layer whose text is all on a background that it knows to be opaque. This was measured in Chrome 159 on Linux with 2.1.358, and not on the user's Windows client:

- At a display scale of 150% or more, a chat that is long enough to scroll has a layer of its own. That layer is opaque only if the scroller itself has a `background-color`. Chrome doesn't recognize the tiles as opaque.
- Text in an element with `opacity` or a mask is gray even if the layer around it qualifies.
- `will-change: transform` on an element or around it also makes its text gray.

While the tiles were on the root, each tool call's box had an opaque layer of its own instead (`f671046cc210`). If the tiles ever have to stay still again, start from that commit. It used `will-change: opacity`, because a transform moves upstream's "Copy Link" menu away from the pointer.

To check it:

- Put a `google-chrome-stable` first in `PATH` that adds `--enable-lcd-text --force-device-scale-factor=1.75` and sets `FONTCONFIG_FILE` to a config with `rgba` set to `rgb`. `webview.mjs` starts that one. Then send `Emulation.clearDeviceMetricsOverride`, and set `--pcc-background` on `<html>`.
- Look for colored edges in a screenshot. To see why a layer doesn't qualify, record a trace with the categories `cc` and `disabled-by-default-cc.debug` during the screenshot: picture layers have a `lcd_text_disallowed_reason`.
- Check 100%, 125%, 150% and 200% too.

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
