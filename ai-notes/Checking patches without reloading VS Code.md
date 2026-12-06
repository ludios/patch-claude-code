# Checking patches without reloading VS Code

## Dry runs

- Load the patcher with `importlib.machinery.SourceFileLoader` and call `apply_patterns` on each `*.orig-font` file, without writing anything.

## CSS, in headless Chrome

- Find a component's CSS-module map in `index.js` (`var x={foo:"foo_HASH",...}`). Check the font-size of every ancestor container (one rule can be fine in one container and tiny in another, e.g. the 1.1em permission prompt vs. the 1em tool body), and scope a fix to its container. Hashes change per version, so capture them in the regex.
- Build a mock DOM with the real CSS and print `getComputedStyle` values with `google-chrome-stable --headless=new --dump-dom`. Copy `index.css(.orig-font)` to a `.css` name first: Chrome won't apply a stylesheet with the `.orig-font` extension.
- Mock-DOM pitfalls: wrap chat mocks in `.chatContainer_<hash>`, which sets the chat's line-height of 1.5 (without it, line-height effects are invisible), and replies in `[data-testid=assistant-message]`. The webview CSS makes body `display:flex`, so give the mock body `display:block`, or a long sibling squeezes the mock to nothing.
- `--force-device-scale-factor=N --screenshot`, with N the client's display scale (measure it from a screenshot) and the real patched CSS, reproduced a client screenshot exactly; good for checking spacing before the user reloads. Headless Chrome draws 15px classic scrollbars unless `--hide-scrollbars` is passed.
- Pillow from uv fails on NixOS (missing libz), so read PNG pixels with a stdlib zlib decoder.
- A `display:inline-block;height:1ex` span reports its font's x-height in px.

## JS

- Whole webview: load the patched `index.js` as a module plus the real `index.css` in headless Chrome with `--allow-file-access-from-files --virtual-time-budget=5000`, stub `window.acquireVsCodeApi`, and run tests after `load` plus a setTimeout.
- Drags and clicks: drive Chrome over CDP with node's built-in WebSocket (`PUT /json/new`, `Input.dispatchMouseEvent`). A mock DOM without upstream's JS misses upstream's focus handling (which once hid a drag bug).
- One React component: extract the minified function from `index.js`, stub its hook aliases (useState, useMemo, ...) and jsx helpers, call it, and walk the returned element tree. Check first that the harness reproduces the unpatched behavior.
- Markdown pipeline (for commit-links.js): pnpm-install `react@18.3.1 react-dom react-markdown@10 remark-gfm@4` in a scratch directory and `renderToStaticMarkup` with the plugin and `urlTransform: (url) => url`.
