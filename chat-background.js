// Give the chats of each project a tiled background of their own, to tell the
// projects apart by. patch-claude-code puts this function expression at the
// start of extension.js, and calls it with the extension's VS Code API and
// pccDiamondMaker (see diamond-maker.js).
//
// ~/.claude/chat-backgrounds/ has a file for each project. Its name is the path
// of the window's first folder, as encodeURIComponent writes it. Each line is a
// background that the project got, as the query string that diamond-maker's page
// shows in the address bar for the same pattern. The last line counts:
// - To go back to an earlier background, delete the lines below it.
// - To choose one by hand, add its query string at the end.
// Either shows in the chats that are opened after that.
// oxlint-disable-next-line no-unused-expressions -- patch-claude-code calls it
((vscode, {DEFAULT_PATTERN, decode_pattern, encode_pattern, pattern_difference, random_pattern, svg_data_uri, tile_size, tile_svg}) => {
	const fs = require("node:fs");
	const os = require("node:os");
	const path = require("node:path");

	const DIR = path.join(os.homedir(), ".claude", "chat-backgrounds");
	const FILE = path.join(DIR, encodeURIComponent(vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir()));

	// diamond-maker's name for dark patterns that light text is easy to read on
	const MOOD = "slate";

	// How many random patterns to choose a new background from. With 16, the two
	// most similar of 40 projects differ as much as two random patterns do.
	const CANDIDATES = 16;

	// The webviews that are open, each with a chat or a list of sessions
	const webviews = new Set();

	/**
	 * @param {string} file  the path of a file in DIR
	 * @returns {string} its last line, or "" if it is empty or doesn't exist
	 */
	function lastLine(file) {
		return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").at(-1) : "";
	}

	/**
	 * Give the project a new background: of some random patterns, the one that is
	 * the least like any project's current background, including its own.
	 */
	function draw() {
		fs.mkdirSync(DIR, {recursive: true});
		const taken = fs.readdirSync(DIR).map((name) => decode_pattern(lastLine(path.join(DIR, name))));
		let best;
		let pattern = DEFAULT_PATTERN;
		for (let i = 0; i < CANDIDATES; i++) {
			pattern = random_pattern(pattern, {mood: MOOD});
			const distance = Math.min(...taken.map((other) => pattern_difference(pattern, other)));
			if (!best || distance > best.distance)
				best = {pattern, distance};
		}
		fs.appendFileSync(FILE, `${encode_pattern(best.pattern)}\n`);
	}

	/**
	 * @param {boolean} [renew]  whether to replace the background that the
	 *   project has
	 * @returns {string} the project's background, as a value of the CSS property
	 *   `background`. The tiles start at the bottom left. If there is a problem
	 *   with the files, the value is "initial", and var() then uses its fallback.
	 */
	function background(renew = false) {
		try {
			if (renew || !lastLine(FILE))
				draw();
			const pattern = decode_pattern(lastLine(FILE));
			const {width, height} = tile_size(pattern);
			return `url("${svg_data_uri(tile_svg(pattern))}") left bottom / ${width}px ${height}px`;
		} catch (error) {
			vscode.window.showWarningMessage(`The chat doesn't have its own background, because of a problem with ${FILE}: ${error.message}`);
			return "initial";
		}
	}

	/**
	 * Have the pages of some webviews show a background. index.js has the
	 * listener for this message.
	 *
	 * @param {Iterable<object>} receivers  the webviews
	 * @param {string} value  what background() returned
	 */
	function show(receivers, value) {
		for (const webview of receivers)
			webview.postMessage({type: "pcc-background", value});
	}

	return {
		/**
		 * Keep the background of a webview up to date until it is disposed of.
		 *
		 * @param {object} webview
		 * @param {Function} onDidDispose  the event of the webview's panel or view
		 * @returns {string} what background() returns, for the webview's HTML
		 */
		attach(webview, onDidDispose) {
			webviews.add(webview);
			onDidDispose(() => webviews.delete(webview));
			// VS Code can load the same HTML again, such as when a tab moves to
			// another window, and the background in it may be an old one by then.
			webview.onDidReceiveMessage((message) => {
				if (message?.request?.type === "init")
					show([webview], background());
			});
			return background();
		},

		/** Give the project a new background, and show it in all of the window's chats. */
		renew() {
			show(webviews, background(true));
		},
	};
})
