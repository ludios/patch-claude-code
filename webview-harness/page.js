// Runs in the harness's page, before the webview's index.js. It stands in for VS Code, and gives the
// scripts of the harness `window.harness`, with which they feed a session what a CLI would send.
window.harness = (() => {
	// The messages of uncaught errors and unhandled rejections.
	const problems = [];
	window.addEventListener("error", (event) => problems.push(`error: ${event.message}`));
	window.addEventListener("unhandledrejection", (event) => problems.push(`rejection: ${event.reason}`));

	// The webview's session objects, which a hook of build.py adds.
	const sessions = [];

	// How many message IDs newId has given out.
	let ids = 0;

	/** Pass the webview's requests to webview.mjs, and the answers back. Ignore its other messages. */
	async function postMessage(message) {
		if (message.type !== "request")
			return;
		const answer = await fetch("request", {method: "POST", body: JSON.stringify(message.request)});
		const response = await answer.json();
		window.postMessage({type: "from-extension", message: {type: "response", requestId: message.requestId, response}}, "*");
	}

	// What the webview has saved for its tab. Unlike in VS Code, a reload of the page loses it.
	let state;
	const setState = (value) => {
		state = value;
	};
	window.acquireVsCodeApi = () => ({getState: () => state, setState, postMessage});

	/** @returns {object | undefined} the session whose messages the page shows */
	function session() {
		return sessions.find((candidate) => candidate.messages.peek().length > 0);
	}

	/** @returns {string} an ID that no other message or tool call has */
	function newId() {
		ids += 1;
		return `harness-${ids}`;
	}

	/** @returns {Promise<number>} a promise that resolves when the next frame is about to be drawn */
	function nextFrame() {
		return new Promise(requestAnimationFrame);
	}

	/** @param {object} frame  a message from the CLI, without the fields that all of them have */
	function feed(frame) {
		const shown = session();
		shown.processIncomingMessage({session_id: shown.sessionId.value, uuid: crypto.randomUUID(), parent_tool_use_id: null, ...frame});
	}

	/** @returns {object} the API's message `id` with `content`, an array of content blocks */
	function apiMessage(id, content) {
		return {id, type: "message", role: "assistant", model: "claude-opus-5-6", content, usage: {input_tokens: 1, output_tokens: 1}};
	}

	/**
	 * Stream one content block, one delta per drawn frame. The message isn't finished as a CLI would
	 * finish it.
	 *
	 * @param {object} block  the block as it starts, such as {type: "text", text: ""}
	 * @param {string} deltaType  the type of its deltas, such as "text_delta"
	 * @param {string} key  the field of a delta that has the text
	 * @param {string} text  all of the block's text
	 * @param {number} count  how many deltas to cut the text into
	 */
	async function stream(block, deltaType, key, text, count) {
		const send = (event) => feed({type: "stream_event", event});
		send({type: "message_start", message: apiMessage(newId(), [])});
		send({type: "content_block_start", index: 0, content_block: block});
		const cut = (index) => Math.round(index * text.length / count);
		for (let i = 0; i < count; i++) {
			send({type: "content_block_delta", index: 0, delta: {type: deltaType, [key]: text.slice(cut(i), cut(i + 1))}});
			await nextFrame();
		}
		send({type: "content_block_stop", index: 0});
	}

	/** Feed a whole reply with the text `text`. */
	function reply(text) {
		feed({type: "assistant", message: apiMessage(newId(), [{type: "text", text}])});
	}

	/** Feed a whole Bash call that runs `command`, and return its ID. */
	function callBash(command) {
		const id = newId();
		feed({type: "assistant", message: apiMessage(newId(), [{type: "tool_use", id, name: "Bash", input: {command, description: "Run a command"}}])});
		return id;
	}

	/** Feed the result `content` of the tool call `id`. */
	function toolResult(id, content) {
		feed({type: "user", message: {role: "user", content: [{type: "tool_result", tool_use_id: id, content}]}});
	}

	return {problems, sessions, session, nextFrame, feed, stream, reply, callBash, toolResult};
})();
