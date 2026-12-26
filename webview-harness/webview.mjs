// Opens a saved session in the real webview: headless Chrome loads a directory made by build.py, and
// this process stands in for the extension, with the extension's own transcript reader.
//
// The page shows private transcripts. So it is served on 127.0.0.1 only, under a path that can't be
// guessed. Chrome is driven through a pipe, as its debugging port would tell that path to any user of
// this machine, and it can't look up any other host. Don't put screenshots or profiles of real
// sessions into this repository, which is public.

import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {closeSync, createReadStream, existsSync, globSync, mkdtempSync, openSync, readSync, realpathSync, rmSync} from "node:fs";
import {createServer} from "node:http";
import Module, {createRequire} from "node:module";
import {homedir, tmpdir} from "node:os";
import path from "node:path";

const CONTENT_TYPES = {".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2"};

/** @param {number} ms  how long to wait, in milliseconds */
export function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {string} wanted  the start of a session's ID, or the path of its transcript
 * @returns {{id: string, cwd: string}} the session's ID and the directory that it ran in
 */
export function findSession(wanted) {
	const projects = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), ".claude"), "projects");
	const files = wanted.endsWith(".jsonl") ? [wanted] : globSync(`${projects}/*/${wanted}*.jsonl`);
	if (files.length !== 1)
		throw new Error(`${files.length} transcripts instead of 1 for ${wanted}: ${files.join(" ")}`);
	// The transcript reader gets only the ID and the directory, so it would open another file.
	if (path.dirname(path.dirname(realpathSync(files[0]))) !== realpathSync(projects))
		throw new Error(`${files[0]} isn't in a directory of ${projects}; CLAUDE_CONFIG_DIR can name another place`);
	// The first lines may not have the directory, but it comes long before this many bytes.
	const start = Buffer.alloc(5_000_000);
	const file = openSync(files[0]);
	const size = readSync(file, start);
	closeSync(file);
	const cwd = /"cwd":("(?:[^"\\]|\\.)*")/.exec(start.toString("utf8", 0, size));
	if (!cwd)
		throw new Error(`no cwd at the start of ${files[0]}`);
	return {id: path.basename(files[0], ".jsonl"), cwd: JSON.parse(cwd[1])};
}

/**
 * @returns {object} a stand-in for the vscode module: every property, call and construction of it gives another one.
 *   But its window has no folder open, because claude-account.js would look for the account of that folder.
 */
function vscodeStub() {
	return new Proxy(function () {}, {
		get(target, name) {
			if (name === Symbol.toPrimitive)
				return () => "";
			// Without this, an await of a stand-in would never end.
			if (name === "then")
				return undefined;
			if (name === "workspaceFolders")
				return undefined;
			return target[name] ?? vscodeStub();
		},
		apply: vscodeStub,
		construct: vscodeStub,
		// The bundle copies a module's properties into an object that inherits from the module's prototype.
		getPrototypeOf: () => new Proxy({}, {get: vscodeStub, has: () => true, getOwnPropertyDescriptor: () => undefined}),
	});
}

/**
 * @param {string} build  a directory made by build.py
 * @param {string} cwd  the directory that the session ran in
 * @returns {object} the extension's object that reads transcripts, with stand-ins for what else it would use
 */
function transcriptReader(build, cwd) {
	const load = Module._load;
	Module._load = (name, ...rest) => name === "vscode" ? vscodeStub() : load(name, ...rest);
	createRequire(import.meta.url)(path.resolve(build, "extension.js"));
	Module._load = load;
	const ignore = () => {};
	return Object.assign(Object.create(globalThis.pccTranscriptReader.prototype), {
		cwd,
		logger: {trace: ignore, debug: ignore, info: ignore, log: ignore, warn: console.warn, error: console.error},
		channels: new Map(),
		experimentGates: {},
		stampReplayedNarrationHints: false,
		isSessionLiveInOtherSurface: ignore,
		telemetryGate: ignore,
		emitDirectEvent: ignore,
		isOnBranch: async () => false,
	});
}

/**
 * Open a tab in Chrome.
 *
 * @param {import("node:child_process").ChildProcess} chrome  a Chrome that was started with
 *   --remote-debugging-pipe, so that it reads commands from its file descriptor 3 and writes to 4
 * @returns {Promise<(method: string, params?: object) => Promise<object>>} a function that sends the
 *   tab a command of the Chrome DevTools Protocol, and returns its result. It throws if Chrome or the
 *   tab is gone.
 */
async function openTab(chrome) {
	const [, , , input, output] = chrome.stdio;
	const waiting = new Map();
	let lastId = 0;
	let failure;
	const fail = (reason) => {
		failure ??= new Error(reason);
		for (const {reject} of waiting.values())
			reject(failure);
		waiting.clear();
	};
	chrome.once("error", (error) => fail(`Chrome can't be started: ${error.message}`));
	chrome.once("exit", () => fail("Chrome has exited"));
	input.on("error", (error) => fail(`Chrome can't be reached: ${error.message}`));

	// Each message ends with a zero byte.
	let received = "";
	output.setEncoding("utf8");
	output.on("data", (chunk) => {
		const messages = (received + chunk).split("\0");
		received = messages.pop();
		for (const {id, method, result, error} of messages.map((message) => JSON.parse(message))) {
			// The page's process has died, so its commands would stay unanswered.
			if (method === "Inspector.targetCrashed" || method === "Inspector.detached")
				fail("the page has crashed");
			const command = waiting.get(id);
			waiting.delete(id);
			if (error)
				command?.reject(new Error(JSON.stringify(error)));
			else
				command?.resolve(result);
		}
	});

	const send = (method, params, sessionId) => new Promise((resolve, reject) => {
		if (failure) {
			reject(failure);
			return;
		}
		lastId += 1;
		waiting.set(lastId, {resolve, reject});
		input.write(`${JSON.stringify({id: lastId, method, params, sessionId})}\0`);
	});
	const {targetId} = await send("Target.createTarget", {url: "about:blank"});
	const {sessionId} = await send("Target.attachToTarget", {targetId, flatten: true});
	return (method, params = {}) => send(method, params, sessionId);
}

/**
 * Prepare a page that opens a saved session.
 *
 * @param {string} build  a directory made by build.py
 * @param {string} wanted  the session, see findSession
 * @param {object} [options]
 * @param {boolean} [options.focus]  whether Focus view is on
 * @param {boolean} [options.newLook]  whether to use the extension's new look
 * @param {object} [options.state]  more fields for the state that the extension sends first
 * @param {number} [options.failOlder]  which request for older messages fails, counted from 1; none by default
 * @returns {Promise<object>} the page, which is blank until its load() is called
 */
export async function openWebview(build, wanted, {focus = true, newLook = false, state = {}, failOlder} = {}) {
	const {id, cwd} = findSession(wanted);
	const reader = transcriptReader(build, cwd);
	const row = {id, summary: "Test", lastModified: Date.now(), isCurrentWorkspace: true, cwd};
	const initialState = {
		defaultCwd: cwd, platform: "linux", openNewInTab: true, isOnboardingEnabled: false, isOnboardingDismissed: true,
		modelSetting: "default", thinkingLevel: "default", initialPermissionMode: "default", allowDangerouslySkipPermissions: true,
		authStatus: {authMethod: "claudeai", email: "", subscriptionType: "max"}, experimentGates: {}, settings: {},
		claudeSettings: {effective: {}, sources: [], errors: []}, focusViewEnabled: focus, showMessageTimestamps: true,
		bookmarksSupported: true, scrollToBottomOnSend: true, pinPrompt: false, contextUsageThreshold: 50, speechToTextEnabled: false,
		chromeMcpState: {status: "disconnected"}, remoteControlState: {status: "disconnected"}, confined: false,
		gatewaySignIns: [], signIns: [], closedLimitWarnings: [], ...state,
	};
	// For each request for older messages, the ID of the message that they precede.
	const olderRequests = [];
	// How many requests of the page are being answered.
	let answering = 0;

	/** @returns {Promise<object>} the extension's response to `request` */
	async function respond(request) {
		switch (request.type) {
			case "init":
				return {type: "init_response", state: initialState};
			case "get_claude_state":
				return {type: "get_claude_state_response", config: {commands: [], models: [], agents: [], account: {}}, cached: false};
			case "list_sessions_request":
				return {type: "list_sessions_response", sessions: [row]};
			case "resolve_session_request":
				return {type: "resolve_session_response", session: row};
			case "get_code_colors":
				return {type: "get_code_colors_response", colors: {}, ownColors: {}};
			case "get_session_request":
				if (!request.before)
					return reader.readSession(request);
				olderRequests.push(request.before);
				if (olderRequests.length === failOlder)
					throw new Error("the harness was asked to let this request fail");
				return reader.getOlderMessages(request, request.before);
			default:
				return {type: `${request.type.replace(/_request$/, "")}_response`};
		}
	}

	const html = `<!DOCTYPE html>
		<html style="--vscode-chat-font-size:15px; --vscode-chat-font-family:sans-serif; --vscode-editor-font-size:14px; --vscode-editor-font-family:monospace; --vscode-foreground:#ccc; --vscode-editor-background:#1f1f1f; --vscode-sideBar-background:#181818; background:#1e1e1e; color:#ccc">
		<head><meta charset="utf-8"><link rel="stylesheet" href="${newLook ? "newLook" : "index"}.css"></head>
		<body class="vscode-dark" ${newLook ? 'data-look="new"' : ""} style="margin:0">
		<div id="root" data-initial-session="${id}"></div>
		<script src="page.js"></script><script type="module" src="index.js"></script>
		</body></html>`;
	const secret = `/${randomUUID()}/`;
	const server = createServer(async (request, response) => {
		// The path after the secret, or undefined for whoever doesn't know it.
		const name = request.url.startsWith(secret) ? request.url.slice(secret.length) : undefined;
		if (name === "request") {
			let body = "";
			for await (const chunk of request)
				body += chunk;
			let answer;
			answering += 1;
			try {
				answer = await respond(JSON.parse(body));
			} catch (error) {
				console.log(`request failed: ${error.message}`);
				answer = {type: "error", error: String(error)};
			} finally {
				answering -= 1;
			}
			response.end(JSON.stringify(answer));
			return;
		}
		if (name === "") {
			response.setHeader("content-type", "text/html");
			response.end(html);
			return;
		}
		const file = name === "page.js" ? path.join(import.meta.dirname, name) : path.join(build, "webview", path.normalize(`/${name}`));
		if (name === undefined || !existsSync(file)) {
			response.statusCode = 404;
			response.end();
			return;
		}
		response.setHeader("content-type", CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream");
		createReadStream(file).pipe(response);
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

	const profile = mkdtempSync(path.join(tmpdir(), "webview-harness-"));
	const chrome = spawn("google-chrome-stable", [
		"--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`,
		"--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--no-proxy-server", "--no-first-run",
		"--disable-background-networking",
	], {stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"]});

	/** Stop Chrome and the server, and delete Chrome's profile. */
	async function close() {
		const exited = new Promise((resolve) => chrome.once("exit", resolve));
		if (chrome.exitCode === null && chrome.kill())
			await exited;
		server.close();
		server.closeAllConnections();
		rmSync(profile, {recursive: true, force: true, maxRetries: 5});
	}
	// Otherwise, Ctrl-C or timeout(1) would leave Chrome running.
	for (const signal of ["SIGINT", "SIGTERM"]) {
		process.once(signal, async () => {
			await close();
			process.exit(1);
		});
	}

	try {
		const cdp = await openTab(chrome);
		await cdp("Inspector.enable");
		await cdp("Performance.enable");
		await cdp("Page.enable");
		const page = {cdp, close, olderRequests};

		/** Make the panel `width` pixels wide. */
		page.resize = (width) => cdp("Emulation.setDeviceMetricsOverride", {width, height: 1000, deviceScaleFactor: 1, mobile: false});
		await page.resize(900);

		/** Call `inPage`, a function that is sent to the page as text, with `args`, and return what it returns. */
		page.run = async (inPage, ...args) => {
			const {result, exceptionDetails} = await cdp("Runtime.evaluate", {
				expression: `(${inPage})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true,
			});
			if (exceptionDetails)
				throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
			return result.value;
		};

		/** @returns {Promise<Record<string, number>>} Chrome's counters; the durations are in seconds since the start */
		page.metrics = async () => {
			const {metrics} = await cdp("Performance.getMetrics");
			return Object.fromEntries(metrics.map(({name, value}) => [name, value]));
		};

		/** Wait until, for `quiet` ms, no request was being answered and the page kept its number of elements. */
		page.settle = async (quiet = 1500) => {
			const deadline = Date.now() + 60_000;
			let elements;
			let since = Date.now();
			while (Date.now() - since < quiet) {
				if (Date.now() > deadline)
					throw new Error(`the page still changes after 60 s, and ${olderRequests.length} requests for older messages`);
				const now = await page.run(() => document.querySelectorAll("*").length);
				if (now !== elements || answering > 0) {
					elements = now;
					since = Date.now();
				}
				await sleep(100);
			}
		};

		/** Load the webview, and wait until it has drawn the session. */
		page.load = async () => {
			await cdp("Page.navigate", {url: `http://127.0.0.1:${server.address().port}${secret}`});
			await page.settle();
			if (!await page.run(() => Boolean(window.harness?.session())))
				throw new Error(`the page doesn't show the session: ${await page.run(() => window.harness?.problems.join("; "))}`);
		};
		return page;
	} catch (error) {
		await close();
		throw error;
	}
}
