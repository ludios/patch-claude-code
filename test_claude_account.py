"""Tests for claude-account.js, and for what the model picker does with the
account that it gives. A test starts node with a temporary home directory
and runs the script there with a stand-in for the VS Code API, as a window
does when it opens a folder."""

import importlib.machinery
import importlib.util
import json
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

SCRIPT  = Path(__file__).resolve().with_name("claude-account.js")
PATCHER = SCRIPT.with_name("patch-claude-code")

ADD    = "$(add) Add an account…"
SWITCH = "$(arrow-swap) Set all folders using an account to use another…"

HARNESS = """
const fs = require("fs");
const [script, specJson] = process.argv.slice(1);
const {folder, answers, expressions, edits} = JSON.parse(specJson);

// What the script did with the VS Code API. `answers` are what the user picks, types and clicks, in
// order: the label of a quick pick's item, the text of an input box, the button of a message, or
// null if the user closes one of these.
const result = {errors: [], warnings: [], messages: [], picks: [], commands: []};
const commands = {};

// Once the answers are used up, the user leaves each message open, and clicks on "Reload Window" in
// all of them at the end.
const lateClicks = [];

// Let the script hear of each change to accounts.json at once, instead of when node polls the file.
let fileChanged;
fs.watchFile = (file, options, listener) => fileChanged = listener;
console.error = () => {};
const vscode = {
	StatusBarAlignment: {Right: 2},
	workspace: {workspaceFolders: folder ? [{uri: {fsPath: folder}}] : undefined},
	commands: {
		registerCommand: (name, run) => commands[name] = run,
		executeCommand: async (name) => result.commands.push(name),
	},
	window: {
		createStatusBarItem: () => result.item = {show() {}},
		showErrorMessage: (message) => result.errors.push(message),
		showWarningMessage: (message) => result.warnings.push(message),
		showInformationMessage: async (message) => {
			result.messages.push(message);
			return answers.length > 0 ? answers.shift() : new Promise((click) => lateClicks.push(click));
		},
		showInputBox: async ({validateInput}) => {
			const text = answers.shift();
			return validateInput(text) ? undefined : text;
		},
		showQuickPick: async (items) => {
			result.picks.push(items.map((item) => [item.label, item.description]));
			const label = answers.shift();
			return items.find((item) => item.label === label);
		},
	},
};

(async () => {
	try {
		const pccAccount = eval(fs.readFileSync(script, "utf8"))(vscode);
		result.hasMythos = pccAccount.hasMythos;
		result.values = expressions.map((expression) => eval(expression));
		while (answers.length > 0)
			await commands[result.item.command]();
		for (const text of edits) {
			fs.writeFileSync(`${process.env.HOME}/.claude/accounts.json`, text);
			fileChanged();
		}
		await new Promise(setImmediate);
		for (const click of lateClicks)
			click("Reload Window");
		await new Promise(setImmediate);
	} catch (error) {
		result.thrown = error.message;
	}
	result.configDir = process.env.CLAUDE_CONFIG_DIR ?? null;
	process.stdout.write(JSON.stringify(result));
})();
"""


@pytest.fixture
def home(tmp_path: Path) -> Path:
	"""Return a home directory in which Claude Code has been used with one account."""
	claude = tmp_path / ".claude"
	(claude / "projects").mkdir(parents=True)
	(claude / "backups").mkdir()
	(claude / "settings.json").write_text("{}")
	(claude / ".credentials.json").write_text("the default account's login")
	(tmp_path / ".claude.json").write_text(json.dumps({
		"hasCompletedOnboarding": True,
		"projects":               {"/w": {"hasTrustDialogAccepted": True}},
		"oauthAccount":           {"emailAddress": "default@example.com"},
	}))
	return tmp_path


def write_choices(home: Path, choices: object) -> None:
	"""Make `choices` the content of the accounts.json of `home`."""
	(home / ".claude" / "accounts.json").write_text(json.dumps(choices))


def open_window(home: Path, folder: str | None, answers: tuple[str | None, ...] = (),
                expressions: tuple[str, ...] = (), edits: tuple[str, ...] = ()) -> dict[str, object]:
	"""Return the harness's `result` for a window on `folder`. The user clicks
	the status bar item, as often as it takes to give all `answers`.
	`expressions` are JS, evaluated where pccAccount is defined. `edits` are
	what another program then writes to accounts.json, one after the other."""
	node = shutil.which("node")
	if not node:
		pytest.skip("no node to run claude-account.js in")
	spec = {"folder": folder, "answers": answers, "expressions": expressions, "edits": edits}
	run = subprocess.run([node, "-e", HARNESS, "--", str(SCRIPT), json.dumps(spec)],
	                     env={"HOME": str(home)}, check=True, capture_output=True, text=True, timeout=30)
	return json.loads(run.stdout)


def test_no_choices(home: Path) -> None:
	"""Without an accounts.json, a window uses ~/.claude and nothing is made."""
	window = open_window(home, "/w")
	assert window["configDir"] is None
	assert window["item"]["text"] == "$(account) default"
	assert window["hasMythos"] is True
	assert not (home / ".claude-accounts").exists()


@pytest.mark.parametrize(("folder", "account"), [
	("/w",          "max"),
	("/w/a",        "max"),
	("/w/kernel",   "default"),
	("/w/kernel/x", "default"),
	("/work",       "default"),
	("/",           "default"),
	(None,          "default"),
])
def test_innermost_directory_wins(home: Path, folder: str | None, account: str) -> None:
	write_choices(home, {"projects": {"/w": "max", "/w/kernel": "default"}})
	expected = None if account == "default" else str(home / ".claude-accounts" / account)
	assert open_window(home, folder)["configDir"] == expected


def test_account_directory(home: Path) -> None:
	"""An account shares what is in ~/.claude, now and later, but not the login, the profile or
	the backups of the profile."""
	write_choices(home, {"projects": {"/w": "max"}})
	open_window(home, "/w")
	directory = home / ".claude-accounts" / "max"
	assert {path.name for path in directory.iterdir()} == {".claude.json", "accounts.json", "projects", "settings.json"}
	assert (directory / "settings.json").resolve() == home / ".claude" / "settings.json"
	assert directory.stat().st_mode & 0o777 == 0o700
	state = json.loads((directory / ".claude.json").read_text())
	assert state == {"hasCompletedOnboarding": True, "projects": {"/w": {"hasTrustDialogAccepted": True}}}

	(directory / ".claude.json").write_text('{"signed": "in"}')
	(home / ".claude" / "agents").mkdir()
	assert open_window(home, "/w")["warnings"] == []
	assert (directory / "agents").resolve() == home / ".claude" / "agents"
	assert (directory / ".claude.json").read_text() == '{"signed": "in"}'


def test_shares_what_another_account_made_first(home: Path) -> None:
	"""Only the dot entries and the organization's policies stay with the account."""
	write_choices(home, {"projects": {"/w": "max"}})
	open_window(home, "/w")
	directory = home / ".claude-accounts" / "max"
	(directory / "plans").mkdir()
	(directory / "plans" / "a.md").write_text("a plan")
	(directory / "remote-settings.json").write_text("{}")
	assert open_window(home, "/w")["warnings"] == []
	assert (home / ".claude" / "plans" / "a.md").read_text() == "a plan"
	assert (directory / "plans").readlink() == home / ".claude" / "plans"
	assert not (home / ".claude" / "remote-settings.json").exists()


def test_windows_that_start_together(home: Path) -> None:
	"""Several windows can set up the same account at the same time."""
	for number in range(200):
		(home / ".claude" / f"entry{number}").mkdir()
	write_choices(home, {"projects": {"/w": "max"}})
	with ThreadPoolExecutor(8) as pool:
		windows = list(pool.map(lambda _: open_window(home, "/w"), range(8)))
	assert [window["errors"] for window in windows] == [[]] * 8


def test_machine_without_the_default_account(home: Path) -> None:
	"""A synced ~/.claude doesn't bring ~/.claude.json along."""
	(home / ".claude.json").unlink()
	write_choices(home, {"projects": {"/w": "max"}})
	window = open_window(home, "/w", ("default",))
	assert window["picks"][0][:2] == [
		["default", "not signed in · folders without a choice"],
		["max",     "not signed in · 1 folder · this window"],
	]


def test_warns_about_unshared_settings(home: Path) -> None:
	write_choices(home, {"projects": {"/w": "max"}})
	open_window(home, "/w")
	settings = home / ".claude-accounts" / "max" / "settings.json"
	settings.unlink()
	settings.write_text("{}")
	[warning] = open_window(home, "/w")["warnings"]
	assert str(settings) in warning


@pytest.mark.parametrize("choices", [
	"{",
	'{"projects": {"/other": "../x"}}',
	'{"projects": {"/other": 1}}',
	'{"projects": {"/w/": "max"}}',
	'{"projects": {"~/w": "max"}}',
	'{"mythos": "default"}',
])
def test_bad_choices_stop_the_extension(home: Path, choices: str) -> None:
	(home / ".claude" / "accounts.json").write_text(choices)
	window = open_window(home, "/w")
	assert "accounts.json" in window["thrown"]
	assert window["thrown"] in window["errors"][0]


def test_choosing(home: Path) -> None:
	"""The user adds an account, and then goes back to the default one."""
	write_choices(home, {"mythos": ["default"]})
	added = open_window(home, "/w", (ADD, "max", "Reload Window"))
	assert added["picks"] == [[
		["default", "default@example.com · Mythos · folders without a choice · this window"],
		[ADD,       None],
		[SWITCH,    None],
	]]
	assert added["commands"] == ["workbench.action.reloadWindow"]
	choices = json.loads((home / ".claude" / "accounts.json").read_text())
	assert choices == {"mythos": ["default"], "projects": {"/w": "max"}}

	back = open_window(home, "/w", ("default", None))
	assert back["picks"][0][1] == ["max", "not signed in · 1 folder · this window"]
	assert back["commands"] == []
	assert open_window(home, "/w")["configDir"] is None


def test_account_changes_while_the_window_is_open(home: Path) -> None:
	"""The window says so once, and not at all about other folders or while the file is broken."""
	write_choices(home, {"projects": {"/w": "max"}})
	to_other = json.dumps({"projects": {"/w": "other"}})
	window = open_window(home, "/w/a", edits=("{", json.dumps({"projects": {"/w": "max", "/x": "other"}}), to_other, to_other))
	[message] = window["messages"]
	assert '"other"' in message
	assert window["item"]["text"] == "$(account) max → other"
	assert window["item"]["tooltip"] in message
	assert window["errors"] == []


def test_outdated_offer_to_reload(home: Path) -> None:
	"""The button of a message does nothing once the folder has yet another account, or its old one."""
	to = {account: json.dumps({"projects": {"/w": account}}) for account in ("max", "other", "third")}
	write_choices(home, {"projects": {"/w": "max"}})
	back = open_window(home, "/w", edits=(to["other"], to["max"]))
	assert (len(back["messages"]), back["commands"]) == (1, [])
	assert back["item"]["text"] == "$(account) max"

	twice = open_window(home, "/w", edits=(to["other"], to["third"]))
	assert (len(twice["messages"]), twice["commands"]) == (2, ["workbench.action.reloadWindow"])


def test_offers_the_reload_again(home: Path) -> None:
	"""The user closes the message, and later picks the same account again."""
	write_choices(home, {"projects": {"/other": "max"}})
	window = open_window(home, "/w", ("max", None, "max", "Reload Window"))
	assert len(window["messages"]) == 2
	assert window["commands"] == ["workbench.action.reloadWindow"]


def test_lists_accounts_that_are_only_in_the_choices(home: Path) -> None:
	write_choices(home, {"mythos": ["cvp"], "projects": {"/other": "max"}})
	[pick] = open_window(home, "/w", ("default",))["picks"]
	assert [label for label, _ in pick] == ["default", "cvp", "max", ADD, SWITCH]


def read_projects(home: Path) -> dict[str, str]:
	"""Return which directory has which account in the accounts.json of `home`."""
	return json.loads((home / ".claude" / "accounts.json").read_text())["projects"]


def test_switching_all_folders(home: Path) -> None:
	write_choices(home, {"mythos": ["cvp"], "projects": {"/w": "max", "/w/a": "other", "/x": "max", "/y": "default"}})
	window = open_window(home, "/w", (SWITCH, "max", "other"))
	_, which, instead = window["picks"]
	assert which == [
		["default", "default@example.com · 1 folder · folders without a choice"],
		["max",     "not signed in · 2 folders · this window"],
		["other",   "not signed in · 1 folder"],
	]
	assert [label for label, _ in instead] == ["default", "cvp", "other", ADD]
	assert read_projects(home) == {"/w": "other", "/w/a": "other", "/x": "other", "/y": "default"}
	assert window["item"]["text"] == "$(account) max → other"


def test_switching_from_the_default_account(home: Path) -> None:
	"""The folders without a choice, and windows without a folder, use the new account too. All can
	be switched back."""
	write_choices(home, {"projects": {"/w": "max", "/y": "default"}})
	open_window(home, "/w", (SWITCH, "default", ADD, "new"))
	assert read_projects(home) == {"/w": "max", "/y": "new", "/": "new"}
	assert open_window(home, "/elsewhere")["item"]["text"] == "$(account) new"
	assert open_window(home, None)["configDir"] == str(home / ".claude-accounts" / "new")

	back = open_window(home, "/elsewhere", (SWITCH, "new", "default"))
	assert back["picks"][1] == [
		["max", "not signed in · 1 folder"],
		["new", "not signed in · 1 folder · folders without a choice · this window"],
	]
	assert read_projects(home) == {"/w": "max", "/y": "default", "/": "default"}


@pytest.mark.parametrize("answers", [(SWITCH, None), (SWITCH, "max", None), (SWITCH, "max", ADD, "../x"), (SWITCH, "max", ADD, "max")])
def test_giving_up_on_switching(home: Path, answers: tuple[str | None, ...]) -> None:
	write_choices(home, {"projects": {"/w": "max"}})
	window = open_window(home, "/w", answers)
	assert read_projects(home) == {"/w": "max"}
	assert window["messages"] == []


def test_bad_name_is_refused(home: Path) -> None:
	open_window(home, "/w", (ADD, "../max"))
	assert not (home / ".claude" / "accounts.json").exists()


@pytest.mark.parametrize(("mythos", "has_mythos"), [(["max"], True), (["default"], False), ([], False)])
def test_mythos_only_where_the_account_has_it(home: Path, mythos: list[str], has_mythos: bool) -> None:
	"""An account without Mythos doesn't get a row for it in the model picker,
	and its CLI may use only the other models."""
	loader = importlib.machinery.SourceFileLoader("patch_claude_code", str(PATCHER))
	patcher = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
	loader.exec_module(patcher)
	write_choices(home, {"mythos": mythos, "projects": {"/w": "max"}})
	rows = [{"value": model, "resolvedModel": model} for model, _ in patcher.MODEL_LINEUP if model != patcher.MYTHOS]
	window = open_window(home, "/w", expressions=(
		f"({patcher.cli_settings()})",
		f"({patcher.models_fixup()})({json.dumps({'models': rows})})",
	))
	settings, response = window["values"]
	assert window["hasMythos"] is has_mythos
	assert settings.get("availableModels") == (None if has_mythos else patcher.FAMILIES_BESIDES_MYTHOS)
	lineup = [model for model, _ in patcher.MODEL_LINEUP if has_mythos or model != patcher.MYTHOS]
	assert [row["value"] for row in response["models"]] == lineup
