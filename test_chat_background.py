"""Tests for chat-background.js, with the real diamond-maker.js. A test starts
node with a temporary home directory and runs the script there with a stand-in
for the VS Code API, as a window does when it opens a folder."""

import json
import re
import shutil
import subprocess
from pathlib import Path
from urllib.parse import quote

import pytest

SCRIPT        = Path(__file__).resolve().with_name("chat-background.js")
DIAMOND_MAKER = SCRIPT.with_name("diamond-maker.js")

HARNESS = """
const fs = require("fs");
const [script, maker, specJson] = process.argv.slice(1);
const {folder, steps} = JSON.parse(specJson);

const warnings = [];
const messages = [];
const vscode = {
	workspace: {workspaceFolders: folder ? [{uri: {fsPath: folder}}] : undefined},
	window: {
		showWarningMessage: (message) => warnings.push(message),
		showInformationMessage: (message) => messages.push(message),
	},
};
const pccDiamondMaker = new Function(`${fs.readFileSync(maker, "utf8")}; return pccDiamondMaker;`)();
const pccBackground = eval(fs.readFileSync(script, "utf8"))(vscode, pccDiamondMaker);

// Each chat has the values of --pcc-background that its page got, in order. The first is in the HTML.
const chats = [];
const actions = {
	open() {
		const chat = {values: []};
		chats.push(chat);
		const webview = {
			postMessage: ({type, value}) => chat.values.push(type === "pcc-background" ? value : type),
			onDidReceiveMessage: (listener) => chat.receive = listener,
		};
		chat.values.push(pccBackground.attach(webview, (listener) => chat.dispose = listener));
	},
	renew: () => pccBackground.renew(),
	undo: () => pccBackground.undo(),
	close: (index) => chats[index].dispose(),
	init: (index) => chats[index].receive({type: "request", request: {type: "init"}}),
	other: (index) => chats[index].receive({type: "io_message"}),
	write: (file, content) => fs.writeFileSync(file, content),
};
for (const [action, ...args] of steps)
	actions[action](...args);
process.stdout.write(JSON.stringify({chats: chats.map(({values}) => values), warnings, messages}));
"""


def file_of(home: Path, folder: str) -> Path:
	"""Return the path of the file with the backgrounds of `folder`."""
	return home / ".claude" / "chat-backgrounds" / quote(folder, safe="!~*'()")


def run_window(home: Path, folder: str | None, *steps: tuple[object, ...]) -> tuple[list[list[str]], list[str]]:
	"""Do `steps` in a window on `folder`. Each has the name of one of the
	harness's `actions` and the arguments. Return the values that each chat's
	page got, and the warnings and other messages that the user saw."""
	node = shutil.which("node")
	if not node:
		pytest.skip("no node to run chat-background.js in")
	spec = {"folder": folder, "steps": steps}
	run = subprocess.run([node, "-e", HARNESS, "--", str(SCRIPT), str(DIAMOND_MAKER), json.dumps(spec)],
	                     env={"HOME": str(home)}, check=True, capture_output=True, text=True, timeout=30)
	result = json.loads(run.stdout)
	return result["chats"], result["warnings"] + result["messages"]


def test_a_project_keeps_its_background(tmp_path: Path) -> None:
	"""All chats of a folder have the same one, also in a window that is opened later."""
	[[first], [second]], warnings = run_window(tmp_path, "/w/a b", ("open",), ("open",))
	assert re.fullmatch(r'url\("data:image/svg\+xml,[^"]+"\) left bottom / [\d.]+px [\d.]+px', first)
	assert second == first
	assert warnings == []
	assert len(file_of(tmp_path, "/w/a b").read_text().splitlines()) == 1
	assert run_window(tmp_path, "/w/a b", ("open",)) == ([[first]], [])


def test_projects_have_different_backgrounds(tmp_path: Path) -> None:
	values = {run_window(tmp_path, folder, ("open",))[0][0][0] for folder in ("/w", "/w/a", "/w/b", None)}
	assert len(values) == 4
	assert {path.name for path in file_of(tmp_path, "/w").parent.iterdir()} == {
		"%2Fw", "%2Fw%2Fa", "%2Fw%2Fb", file_of(tmp_path, str(tmp_path)).name,
	}


def test_a_new_background_shows_in_all_open_chats(tmp_path: Path) -> None:
	"""The earlier backgrounds stay in the file."""
	chats, _ = run_window(tmp_path, "/w", ("open",), ("open",), ("open",), ("close", 2), ("renew",), ("renew",))
	[one, two, closed] = chats
	assert len(set(one)) == 3
	assert two == one
	assert closed == one[:1]
	assert len(file_of(tmp_path, "/w").read_text().splitlines()) == 3


def test_new_backgrounds_have_tiles_that_chrome_draws_sharply(tmp_path: Path) -> None:
	"""At 175%, Chrome blurs repeated tiles of more than 2048 * 2048 screen pixels.
	Without the limit, about one background in six would have such a tile."""
	[values], _ = run_window(tmp_path, "/w", ("open",), *[("renew",)] * 30)
	sizes = [re.search(r" / ([\d.]+)px ([\d.]+)px$", value) for value in values]
	assert len(sizes) == 31
	assert all(float(size[1]) * 1.75 * float(size[2]) * 1.75 <= 2048 * 2048 for size in sizes)


def test_undo_goes_back_one_background_at_a_time(tmp_path: Path) -> None:
	"""It also works in a window that is opened later, and nothing is lost from the file."""
	[one, two], _ = run_window(tmp_path, "/w", ("open",), ("open",), ("renew",), ("renew",), ("undo",))
	[first, second, third, after_undo] = one
	assert len({first, second, third}) == 3
	assert after_undo == second
	assert two == one

	[again], [message] = run_window(tmp_path, "/w", ("open",), ("undo",), ("undo",))
	assert again == [second, first]
	assert "earlier background" in message
	lines = file_of(tmp_path, "/w").read_text().splitlines()
	assert len(set(lines[:3])) == 3
	assert lines[3:] == ["undo", "undo"]


def test_a_new_background_after_an_undo(tmp_path: Path) -> None:
	"""Undoing it goes back to where the user was, not to the background that they had undone."""
	[[first, second, back, third, back_again]], _ = run_window(
		tmp_path, "/w", ("open",), ("renew",), ("undo",), ("renew",), ("undo",))
	assert back == back_again == first
	assert len({first, second, third}) == 3


def test_a_page_that_loads_again_gets_the_current_background(tmp_path: Path) -> None:
	[one, two], _ = run_window(tmp_path, "/w", ("open",), ("renew",), ("open",), ("init", 0), ("other", 0))
	assert one == [one[0], *two, *two]


def test_the_user_can_edit_the_file(tmp_path: Path) -> None:
	"""The user can delete or add lines. An empty file is as good as none."""
	file = file_of(tmp_path, "/w")
	[[first]], _ = run_window(tmp_path, "/w", ("open",))
	line = file.read_text()
	[[_, second]], _ = run_window(tmp_path, "/w", ("open",), ("renew",))
	assert second != first
	chats, warnings = run_window(
		tmp_path, "/w",
		("write", str(file), line), ("open",),
		("write", str(file), "s=50\n\n" + line.strip()), ("open",),
		("write", str(file), ""), ("open",),
	)
	assert chats[:2] == [[first], [first]]
	assert chats[2] != [first]
	assert file.read_text().count("\n") == 1
	assert warnings == []


def test_a_line_without_a_newline_stays_a_line(tmp_path: Path) -> None:
	"""Editors may leave out the newline at the end of the file."""
	file = file_of(tmp_path, "/w")
	run_window(tmp_path, "/w", ("open",))
	file.write_text("s=50")
	run_window(tmp_path, "/w", ("renew",))
	[by_hand, drawn] = file.read_text().splitlines()
	assert by_hand == "s=50"
	assert drawn.startswith("s=")


def test_a_folder_with_a_long_path_has_a_background(tmp_path: Path) -> None:
	"""The names of files in ~/.claude/chat-backgrounds/ can't be longer than 255 characters."""
	folders = ["/w" * 150 + end for end in ("/a", "/b")]
	[[one]], _ = run_window(tmp_path, folders[0], ("open",))
	[[two]], _ = run_window(tmp_path, folders[1], ("open",))
	assert one != two
	assert run_window(tmp_path, folders[0], ("open",)) == ([[one]], [])


def test_a_directory_among_the_files_is_ignored(tmp_path: Path) -> None:
	(file_of(tmp_path, "/w").parent / "old").mkdir(parents=True)
	[[value]], warnings = run_window(tmp_path, "/w", ("open",))
	assert value.startswith("url(")
	assert warnings == []


def test_a_problem_with_the_files_is_shown(tmp_path: Path) -> None:
	"""The chat still opens, with upstream's plain background."""
	(tmp_path / ".claude").mkdir()
	(tmp_path / ".claude" / "chat-backgrounds").write_text("not a directory")
	chats, [warning] = run_window(tmp_path, "/w", ("open",))
	assert chats == [["initial"]]
	assert str(tmp_path / ".claude" / "chat-backgrounds") in warning


def test_a_failure_to_renew_leaves_the_chats_as_they_are(tmp_path: Path) -> None:
	run_window(tmp_path, "/w", ("open",))
	file_of(tmp_path, "/w").chmod(0o400)
	[[value]], [warning] = run_window(tmp_path, "/w", ("open",), ("renew",))
	assert value.startswith("url(")
	assert str(file_of(tmp_path, "/w")) in warning
