// Checks the "(N more lines)" beside the cells of tool calls that hide a part of their text.
//
// Usage: node webview-harness/line-counts.mjs BUILD SESSION
//
//   BUILD    a directory made by build.py, with the patches
//   SESSION  the start of a session's ID, or the path of its transcript; take a chat with a hundred
//            tool calls or more, as the number of layouts says nothing in a short one
//
// After each step, it prints how many cells are counted, how many rows show a count, and how many
// layouts Chrome has made for the step. It fails if a row shows another count than one measured
// afresh, or if a change of the panel's width makes more than MAX_LAYOUTS layouts. Unlike times, the
// number of layouts hardly depends on how busy the machine is.

import {openWebview} from "./webview.mjs";

// How many layouts a change of the panel's width may make. It makes 2 if all cells are measured before
// any count is written. When each cell was measured and written by itself, it made 61 in a chat with
// 153 cells, and 436 in one with 1,111, which took about a second.
const MAX_LAYOUTS = 10;

/**
 * Runs in the page.
 *
 * @returns {{cells: number, rows: {shown: string, expected: string}[]}} the number of counted cells, and
 *   for each row that has such a cell or shows a count, what it shows and what it should show
 */
function measure() {
	const cells = [...document.querySelectorAll(".pccCounted")];
	const rows = new Set([...cells.map((cell) => cell.parentElement), ...document.querySelectorAll("[data-pcc-more]")]);
	return {cells: cells.length, rows: [...rows].map((row) => {
		const cell = row.querySelector(":scope>.pccCounted");
		// Only text in a single <pre> is counted.
		const pre = cell?.querySelector(":scope>pre:only-child,:scope>:only-child>pre:only-child");
		// The browser rounds both heights, so one pixel isn't a line.
		const lines = pre ? Math.ceil((cell.scrollHeight - cell.clientHeight - 1) / parseFloat(getComputedStyle(pre).lineHeight)) : 0;
		return {shown: row.dataset.pccMore ?? "", expected: lines > 0 ? `(${lines} more line${lines === 1 ? "" : "s"})` : ""};
	})};
}

/** Runs in the page: go on with the conversation, with calls whose cells hide lines and one whose cells don't. */
async function callTools() {
	const lines = (count) => Array.from({length: count}, (_, index) => `line ${index}`).join("\n");
	for (const [command, output] of [[lines(9), lines(40)], ["true", "ok"], ["seq 25", lines(25)]]) {
		const id = harness.callBash(command);
		await harness.nextFrame();
		harness.toolResult(id, output);
		await harness.nextFrame();
	}
}

/** Runs in the page: put a shorter text into the last cell that hides lines, without React. */
function replaceText() {
	const text = [...document.querySelectorAll("[data-pcc-more]>.pccCounted")].at(-1).firstElementChild;
	const shorter = text.cloneNode(true);
	(shorter.matches("pre") ? shorter : shorter.querySelector("pre")).textContent = "1\n2\n3\n4\n5\n6\n7";
	text.replaceWith(shorter);
}

/** Runs in the page: put something else in the place of the last cell that hides lines, and wait for one paint. */
async function replaceCell() {
	[...document.querySelectorAll("[data-pcc-more]>.pccCounted")].at(-1).replaceWith(document.createElement("div"));
	await harness.nextFrame();
	await harness.nextFrame();
}

const [build, session] = process.argv.slice(2);
if (!session)
	throw new Error("usage: line-counts.mjs BUILD SESSION");

// In Focus view, the rows of tool calls aren't drawn.
const page = await openWebview(build, session, {focus: false});
try {
	/**
	 * Do `step`, which the output calls `name`, and check the counts after it.
	 *
	 * @param {number} [quiet]  for how many ms the page must have stayed the same before the check; 0 to check at once
	 * @returns {Promise<{cells: number, layouts: number}>} how many cells are counted, and how many layouts the step made
	 */
	const check = async (name, step, quiet = 500) => {
		const before = (await page.metrics()).LayoutCount;
		await step();
		if (quiet > 0)
			await page.settle(quiet);
		const layouts = (await page.metrics()).LayoutCount - before;
		const {cells, rows} = await page.run(measure);
		console.log(`${name}: ${cells} cells, ${rows.filter(({shown}) => shown).length} rows with a count, ${layouts} layouts`);
		const wrong = rows.filter(({shown, expected}) => shown !== expected);
		if (wrong.length > 0)
			throw new Error(`${wrong.length} rows show a wrong count, such as ${JSON.stringify(wrong[0])}`);
		return {cells, layouts};
	};

	const {cells} = await check("opened", page.load);
	if (cells === 0)
		throw new Error("no cell is counted: the build doesn't have the patch, or the chat has no tool calls");
	for (const width of [480, 1300]) {
		const {layouts} = await check(`${width}px wide`, () => page.resize(width));
		if (layouts > MAX_LAYOUTS)
			throw new Error(`${layouts} layouts for one change of the width, instead of at most ${MAX_LAYOUTS}`);
	}
	await check("tools called", () => page.run(callTools));
	await check("text replaced", () => page.run(replaceText));
	// Settling would hide a count that goes away late.
	await check("cell replaced", () => page.run(replaceCell), 0);

	const problems = await page.run(() => harness.problems);
	if (problems.length > 0)
		throw new Error(`errors in the page: ${problems.join("; ")}`);
} finally {
	await page.close();
}
