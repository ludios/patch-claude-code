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
	// The name of a file can have at most 255 characters on Linux.
	const FILE = path.join(DIR, encodeURIComponent(vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir()).slice(-255));

	// diamond-maker's name for dark patterns that light text is easy to read on
	const MOOD = "slate";

	// How many random patterns to choose a new background from. With only one,
	// some of 40 projects would look almost the same.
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

	/** @param {string} line  what to add at the end of the project's file */
	function append(line) {
		// A line that was added by hand may not end in a newline.
		const start = fs.existsSync(FILE) && /[^\n]$/.test(fs.readFileSync(FILE, "utf8")) ? "\n" : "";
		fs.appendFileSync(FILE, `${start}${line}\n`);
	}

	/**
	 * Give the project a new background: of some random patterns, the one that is
	 * the least like any project's current background, including its own.
	 */
	function draw() {
		fs.mkdirSync(DIR, {recursive: true});
		const files = fs.readdirSync(DIR, {withFileTypes: true}).filter((entry) => entry.isFile());
		const taken = files.map(({name}) => decode_pattern(lastLine(path.join(DIR, name))));
		let best;
		let pattern = DEFAULT_PATTERN;
		for (let i = 0; i < CANDIDATES; i++) {
			pattern = random_pattern(pattern, {mood: MOOD});
			const distance = Math.min(...taken.map((other) => pattern_difference(pattern, other)));
			if (!best || distance > best.distance)
				best = {pattern, distance};
		}
		append(encode_pattern(best.pattern));
	}

	/**
	 * @returns {string} the project's background, as a value of the CSS property
	 *   `background`. A project that doesn't have one gets one.
	 */
	function background() {
		if (!lastLine(FILE))
			draw();
		const pattern = decode_pattern(lastLine(FILE));
		const {width, height} = tile_size(pattern);
		return `url("${svg_data_uri(tile_svg(pattern))}") left bottom / ${width}px ${height}px`;
	}

	/**
	 * Do something that uses the files. If that fails, tell the user why.
	 *
	 * @param {Function} action
	 * @returns {*} what `action` returned, or undefined if it failed
	 */
	function attempt(action) {
		try {
			return action();
		} catch (error) {
			vscode.window.showWarningMessage(`There is a problem with the backgrounds of the chats: ${error.message}`);
			return undefined;
		}
	}

	/**
	 * Have the pages of some webviews show the project's background. index.js has
	 * the listener for this message.
	 *
	 * @param {Iterable<object>} receivers  the webviews
	 */
	function show(receivers) {
		const value = background();
		for (const webview of receivers)
			webview.postMessage({type: "pcc-background", value});
	}

	return {
		/**
		 * Keep the background of a webview up to date until it is disposed of.
		 *
		 * @param {object} webview
		 * @param {Function} onDidDispose  the event of the webview's panel or view
		 * @returns {string} what background() returns, for the webview's HTML. If
		 *   that fails, "initial", with which var() uses its fallback.
		 */
		attach(webview, onDidDispose) {
			webviews.add(webview);
			onDidDispose(() => webviews.delete(webview));
			// VS Code can load the same HTML again, such as when a tab moves to
			// another window, and the background in it may be an old one by then.
			webview.onDidReceiveMessage((message) => {
				if (message?.request?.type === "init")
					attempt(() => show([webview]));
			});
			return attempt(background) ?? "initial";
		},

		/** Give the project a new background, and show it in all of the window's chats. */
		renew() {
			attempt(() => {
				draw();
				show(webviews);
			});
		},
	};
})
