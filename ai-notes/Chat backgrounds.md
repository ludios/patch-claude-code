# Chat backgrounds

The user looks at about 40 projects all day, and found the same dark gray in all of them bleak. On 2026-12-30 they asked for a random tiled background from their diamond-maker project for each project, dark enough for white text, without annoying patterns like stripes, and for a command to get another one. The comment at the top of `chat-background.js` has the format of the files with the choices.

## Where things are

- What counts as dark and quiet is in diamond-maker, not here: the mood `slate` in its `src/lib/random.ts`, and "Randomize" in its `ai-notes/Choosing the color model.md`. To change the taste of the backgrounds, change that mood, then run `node build-diamond-maker.mjs` here and commit the new `diamond-maker.js`.
- The bundle is checked in because the repo has to work without a checkout of diamond-maker. It is unminified, so that a diff of it can be read. It is bundled for node, because the browser build also contained ayy's inspector (65 KB instead of 39).
- A mod (Claude Code's plugin API) can't do this: its themes have a `backdrop`, but editors don't draw it (`look.md` of the plugin-authoring skill, 2.1.358).

## How it reaches the page (2.1.358)

- `getHtmlForWebview` in extension.js writes `--pcc-background` into the page's `:root` rule, so a page never shows the plain color first. `/newbg` sends `open_url` with `pcc:new-background`, a request that upstream's webview can already make, and extension.js then posts `{type: "pcc-background", value}` to all of the window's webviews. A hidden tab may miss that message, or be loaded again from old HTML, so every page also gets the current background when it sends its `init` request.
- Other windows on the same folder show a new background only in chats that are opened or reloaded after it.
- The chat's elements between the root and the text are transparent, and the root doesn't scroll, so scrolling doesn't move the tiles. The fade at the chat's bottom edge paints the same tiles again with a mask. They line up because both start at the bottom left of boxes with the same bottom and left edges.
- The sign-in screen (`.container_<hash>` with `--app-primary-background`) still covers the tiles with the plain color.
- Only dark themes show the tiles. The new look isn't covered.

## Checking

- With 16 candidates for each new background, the two most similar of 40 projects differ by 0.077 (`pattern_difference`), as opposed to 0.008 with one. A new background takes about 75 ms.
- Over 3,000 draws, the lowest WCAG contrast of `#bbb` text was 6.8:1, and the median 8.4:1. On the stock `#181818` it is 9.25:1.
- The pages of `webview-harness/` don't come from `getHtmlForWebview`, so set `--pcc-background` on `<html>` there.
- For `/newbg` itself, use a real window; see "The whole extension in a real window" in `Checking patches without reloading VS Code.md`.
