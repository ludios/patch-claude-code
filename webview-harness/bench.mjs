// Measures what the webview costs with a saved session, as main-thread time in headless Chrome.
//
// Usage: node webview-harness/bench.mjs [OPTION]... BUILD SESSION [SCENARIO]...
//
//   BUILD       a directory made by build.py
//   SESSION     the start of a session's ID, or the path of its transcript
//   SCENARIO    any of the SCENARIOS below, which run one after another in the same chat; opening the
//               session is always measured
//   --no-focus  turn Focus view off
//   --new-look  use the extension's new look
//   --profile DIR      also run each scenario under the profiler: print the functions that take the most
//                      time, and write a .cpuprofile file to DIR for Chrome's DevTools. The profiler
//                      makes the time to open the session longer.
//   --screenshot FILE  write a PNG image of the page at the end
//
// Compare builds one after another, on an idle machine: with four at once, some results were three
// times too high.

import {mkdirSync, writeFileSync} from "node:fs";
import path from "node:path";
import {parseArgs} from "node:util";
import {openWebview, sleep} from "./webview.mjs";

// The number of functions that a profile lists.
const TOP = 25;

// A reply that is as long, and has the same kinds of markdown, as a long one in a real session.
const REPLY = Array.from({length: 12}, (_, index) => `## Section ${index + 1}: what the profile shows

The \`render\` function in [index.js:${index + 1}](src/index.js#L${index + 1}) is called for **every** delta, which means the whole list is walked again. That is commit abc1234def${index + 1}, and most of its time goes to \`flatMap\`.

1. First, the list is copied, and then each entry is compared with the one before it.
2. Then, the *selectors* are run again:
   - \`useStore(state => state.rows)\` returns a new array.
   - \`useMemo\` therefore never hits.

\`\`\`js
function render(rows) {
	const seen = new Map();
	for (const row of rows) {
		if (!seen.has(row.id)) seen.set(row.id, row); // section ${index + 1}
	}
	return [...seen.values()].map((row) => \`\${row.id}: \${row.text}\`);
}
\`\`\`

| Case | Before | After |
|---|---:|---:|
| ${index + 1} rows | 12.4 ms | 0.8 ms |
| ${index + 1}00 rows | 98.1 ms | 1.9 ms |

`).join("");

/** Stream one content block in 400 deltas. The arguments are those of `stream` in page.js. */
function stream(page, block, deltaType, key, text) {
	return page.run((...args) => harness.stream(...args), block, deltaType, key, text, 400);
}

// {name: {unit: what the time is given per, count: how many of them `run` makes, run}}
const SCENARIOS = {
	// A long reply.
	text: {unit: "delta", count: 400, run: (page) => stream(page, {type: "text", text: ""}, "text_delta", "text", REPLY)},

	// A long thought.
	think: {unit: "delta", count: 400, run: (page) => stream(page, {type: "thinking", thinking: "", signature: ""}, "thinking_delta", "thinking", REPLY)},

	// The input of a call that writes a file of 40 kB.
	write: {unit: "delta", count: 400, run: (page) => stream(page, {type: "tool_use", id: `write-${Math.random()}`, name: "Write", input: {}}, "input_json_delta", "partial_json", JSON.stringify({file_path: "/tmp/example.md", content: REPLY.repeat(5).slice(0, 40_000)}))},

	// Whole tool calls, each followed by its result.
	tools: {unit: "call", count: 50, run: (page) => page.run(async (count) => {
		for (let i = 0; i < count; i++) {
			const id = harness.callBash(`ls ${i}`);
			await harness.nextFrame();
			harness.toolResult(id, "a\nb\nc");
			await harness.nextFrame();
		}
	}, 50)},

	// Typing in the input box.
	type: {unit: "character", count: 60, run: async (page) => {
		await page.run(() => document.querySelector("[contenteditable]").focus());
		for (let i = 0; i < 60; i++) {
			await page.cdp("Input.insertText", {text: "a"});
			await page.run(() => harness.nextFrame());
		}
	}},

	// Scrolling up, and in a short chat, down again and so on.
	scroll: {unit: "frame", count: 100, run: (page) => page.run(async (count) => {
		const chat = document.querySelector('[class*="messagesContainer_"]');
		let step = -150;
		for (let i = 0; i < count; i++) {
			const before = chat.scrollTop;
			chat.scrollTop += step;
			if (chat.scrollTop === before)
				step = -step;
			await harness.nextFrame();
		}
	}, 100)},

	// Changes of the panel's width.
	resize: {unit: "change", count: 4, run: async (page) => {
		for (const width of [700, 900, 700, 900]) {
			await page.resize(width);
			await sleep(600);
		}
	}},

	// A session that is busy, while nothing arrives.
	busy: {unit: "second", count: 5, run: () => sleep(5000)},
};

/**
 * @param {object} before  what page.metrics() returned before the work, or {} to count from the start of the page
 * @param {object} after  what it returned after the work
 * @param {number} count  how many times the work was done
 * @returns {string} the main-thread time that each time took, in total and by kind
 */
function times(before, after, count) {
	const kinds = {total: "TaskDuration", script: "ScriptDuration", layout: "LayoutDuration", style: "RecalcStyleDuration"};
	return Object.entries(kinds).map(([kind, name]) => `${kind} ${((after[name] - (before[name] ?? 0)) * 1000 / count).toFixed(2)}`).join(", ") + " ms";
}

/**
 * @param {object} profile  a profile from Chrome's profiler
 * @param {number} count  how many times the profiled work was done
 * @returns {string} the functions with the most time of their own, in ms per time that the work was done
 */
function busiest(profile, count) {
	const nodes = new Map(profile.nodes.map((node) => [node.id, node.callFrame]));
	const totals = new Map();
	for (const [index, id] of profile.samples.entries()) {
		const {functionName, url, lineNumber, columnNumber} = nodes.get(id);
		const place = `${functionName || "(anonymous)"} ${path.basename(url)}:${lineNumber + 1}:${columnNumber + 1}`;
		totals.set(place, (totals.get(place) ?? 0) + profile.timeDeltas[index] / 1000);
	}
	return [...totals]
		.filter(([place]) => !place.startsWith("(idle)"))
		.toSorted(([, a], [, b]) => b - a)
		.slice(0, TOP)
		.map(([place, ms]) => `${(ms / count).toFixed(3).padStart(10)}  ${place}`)
		.join("\n");
}

/** Run `work` under the profiler, print the busiest functions, and write the profile to `file`. */
async function profiled(page, work, count, file) {
	await page.cdp("Profiler.enable");
	await page.cdp("Profiler.setSamplingInterval", {interval: 200});
	await page.cdp("Profiler.start");
	await work();
	const {profile} = await page.cdp("Profiler.stop");
	mkdirSync(path.dirname(file), {recursive: true});
	writeFileSync(file, JSON.stringify(profile));
	console.log(busiest(profile, count));
}

const {values: options, positionals: [build, session, ...names]} = parseArgs({
	allowPositionals: true,
	allowNegative: true,
	options: {focus: {type: "boolean", default: true}, "new-look": {type: "boolean"}, profile: {type: "string"}, screenshot: {type: "string"}},
});
const unknown = names.filter((name) => !Object.hasOwn(SCENARIOS, name));
if (!session || unknown.length > 0)
	throw new Error(`usage: bench.mjs [--no-focus] [--new-look] [--profile DIR] [--screenshot FILE] BUILD SESSION [${Object.keys(SCENARIOS).join("|")}]...`);

const page = await openWebview(build, session, {focus: options.focus, newLook: options["new-look"]});
try {
	if (options.profile)
		await profiled(page, page.load, 1, path.join(options.profile, "open.cpuprofile"));
	else
		await page.load();
	const loaded = await page.metrics();
	const {rows, elements} = await page.run(() => ({rows: harness.session().messages.peek().length, elements: document.querySelectorAll("*").length}));
	console.log(`${rows} rows, ${elements} elements, ${(loaded.JSHeapUsedSize / 1e6).toFixed(0)} MB of JS heap, ${page.olderRequests.length} requests for older messages`);
	console.log(`open: ${times({}, loaded, 1)}`);

	if (names.length > 0) {
		await page.run(() => {
			harness.session().busy.value = true;
			harness.feed({type: "user", message: {role: "user", content: "And now?"}});
		});
	}
	for (const name of names) {
		const {unit, count, run} = SCENARIOS[name];
		await sleep(500);
		const before = await page.metrics();
		await run(page);
		console.log(`${name}, per ${unit}: ${times(before, await page.metrics(), count)}`);
		if (options.profile)
			await profiled(page, () => run(page), count, path.join(options.profile, `${name}.cpuprofile`));
	}

	if (options.screenshot) {
		const {data} = await page.cdp("Page.captureScreenshot", {format: "png"});
		writeFileSync(options.screenshot, Buffer.from(data, "base64"));
	}
	const problems = await page.run(() => harness.problems);
	if (problems.length > 0)
		console.log(`errors in the page: ${problems.join("; ")}`);
} finally {
	await page.close();
}
