// Shows how a chat loads the messages from before a compaction, and drops rows as it grows.
//
// Usage: node webview-harness/older-messages.mjs BUILD SESSION CASE
//
//   BUILD    a directory made by build.py
//   SESSION  the start of a session's ID, or the path of its transcript
//   CASE     click   click "Show older messages" until there is nothing older
//            fail    let the third request for older messages fail, and then click; this needs a session
//                    that makes three requests by itself
//            reload  load the session anew, as after work done elsewhere, before and after a click
//            grow    go on with the conversation, for 3,000 tool calls
//
// After each step, it prints the number of rows, how far the chat is scrolled up from its end, the
// text in the place of the button (or null), and how many pages of older messages have been requested.
// It fails if a page was requested more often than the case explains, or if there was an uncaught error
// in the page.

import {openWebview} from "./webview.mjs";

// Which request for older messages fails in the case `fail`, counted from 1.
const FAILING_REQUEST = 3;

/** Wait until the chat has settled, and print its state after `step`. Returns the state. */
async function report(page, step) {
	await page.settle();
	const state = await page.run(() => {
		const chat = document.querySelector('[class*="messagesContainer_"]');
		const place = document.querySelector('[class*="olderMessages_"]');
		return {
			rows:      harness.session().messages.peek().length,
			upFromEnd: Math.round(chat.scrollHeight - chat.scrollTop - chat.clientHeight),
			text:      place?.textContent ?? null,
			hasButton: Boolean(place?.querySelector("button")),
		};
	});
	console.log(`${step}: ${state.rows} rows, ${state.upFromEnd}px up, ${JSON.stringify(state.text)}, ${page.olderRequests.length} requests`);
	return state;
}

/** Scroll to the start of the chat, and click "Show older messages". */
function click(page) {
	return page.run(() => {
		document.querySelector('[class*="messagesContainer_"]').scrollTop = 0;
		document.querySelector('[class*="olderMessages_"] button').click();
	});
}

/** Give the session its saved messages again, as the webview does after work done elsewhere. */
function reload(page) {
	return page.run(async () => {
		const session = harness.session();
		const request = {type: "get_session_request", sessionId: session.sessionId.value};
		const saved = await (await fetch("request", {method: "POST", body: JSON.stringify(request)})).json();
		session.loadFromMessages(saved.messages, false);
	});
}

/** Go on with the conversation, for `calls` tool calls with a reply after every fourth. */
function grow(page, calls) {
	return page.run(async (count) => {
		harness.session().busy.value = true;
		for (let i = 1; i <= count; i++) {
			harness.toolResult(harness.callBash(`ls ${i}`), "a");
			if (i % 4 === 0)
				harness.reply(`Reply ${i}`);
			if (i % 50 === 0)
				await harness.nextFrame();
		}
		harness.session().busy.value = false;
	}, calls);
}

// {name: {repeats: how many requests for older messages may repeat an earlier one, run}}. `run` gets
// the page and its state after it was opened.
const CASES = {
	click: {repeats: 0, async run(page, opened) {
		for (let state = opened, clicks = 1; state.hasButton; clicks++) {
			await click(page);
			const next = await report(page, `click ${clicks}`);
			if (next.hasButton && next.rows <= state.rows)
				throw new Error("the click didn't load anything");
			state = next;
		}
	}},
	fail: {repeats: 1, async run(page) {
		if (page.olderRequests.length !== FAILING_REQUEST)
			throw new Error(`the chat stopped after ${page.olderRequests.length} requests instead of at the one that fails, ${FAILING_REQUEST}`);
		await click(page);
		await report(page, "clicked");
	}},
	reload: {repeats: Infinity, async run(page) {
		await reload(page);
		const {hasButton} = await report(page, "reloaded");
		if (!hasButton)
			return;
		await click(page);
		await report(page, "clicked");
		await reload(page);
		await report(page, "reloaded");
	}},
	grow: {repeats: 0, async run(page) {
		for (let calls = 500; calls <= 3000; calls += 500) {
			await grow(page, 500);
			await report(page, `${calls} calls`);
		}
	}},
};

const [build, session, name] = process.argv.slice(2);
if (!Object.hasOwn(CASES, name ?? ""))
	throw new Error(`usage: older-messages.mjs BUILD SESSION ${Object.keys(CASES).join("|")}`);

const page = await openWebview(build, session, {failOlder: name === "fail" ? FAILING_REQUEST : undefined});
try {
	await page.load();
	await CASES[name].run(page, await report(page, "opened"));
	const repeated = page.olderRequests.length - new Set(page.olderRequests).size;
	if (repeated > CASES[name].repeats)
		throw new Error(`${repeated} pages were requested more than once`);
	const problems = await page.run(() => harness.problems);
	if (problems.length > 0)
		throw new Error(`errors in the page: ${problems.join("; ")}`);
} finally {
	await page.close();
}
