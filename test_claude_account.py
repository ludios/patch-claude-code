"""Tests for claude-account.js, and for what the model picker does with the
account that it gives. A test starts node with a temporary home directory
and runs the script there with a stand-in for the VS Code API, as a window
does when it opens a folder."""

import importlib.machinery
import importlib.util
import json
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT  = Path(__file__).resolve().with_name("claude-account.js")
PATCHER = SCRIPT.with_name("patch-claude-code")

HARNESS = """
const fs = require("fs");
const [script, specJson] = process.argv.slice(1);
const {folder, answers, expressions} = JSON.parse(specJson);

// What the script did with the VS Code API. `answers` are what the user picks, types and clicks, in
// order: the label of a quick pick's item, the text of an input box, the button of a message.
const result = {errors: [], warnings: [], picks: [], commands: []};
const commands = {};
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
		showInformationMessage: async () => answers.shift(),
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
		if (answers.length > 0)
			await commands[result.item.command]();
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
	(claude / "settings.json").write_text('{"model": "claude-mythos-5-2"}')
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


def open_window(home: Path, folder: str | None, answers: tuple[str, ...] = (),
                expressions: tuple[str, ...] = ()) -> dict[str, object]:
	"""Return the harness's `result` for a window on `folder`. If there are
	`answers`, the user clicks the status bar item and gives them.
	`expressions` are JS, evaluated where pccAccount is defined."""
	node = shutil.which("node")
	if not node:
		pytest.skip("no node to run claude-account.js in")
	spec = {"folder": folder, "answers": answers, "expressions": expressions}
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


def test_warns_about_unshared_settings(home: Path) -> None:
	write_choices(home, {"projects": {"/w": "max"}})
	open_window(home, "/w")
	settings = home / ".claude-accounts" / "max" / "settings.json"
	settings.unlink()
	settings.write_text("{}")
	[warning] = open_window(home, "/w")["warnings"]
	assert str(settings) in warning


@pytest.mark.parametrize("choices", ["{", '{"projects": {"/other": "../x"}}', '{"mythos": [1.5]}'])
def test_bad_choices_stop_the_extension(home: Path, choices: str) -> None:
	(home / ".claude" / "accounts.json").write_text(choices)
	window = open_window(home, "/w")
	assert "accounts.json" in window["thrown"]
	assert window["thrown"] in window["errors"][0]


def test_choosing(home: Path) -> None:
	"""The user adds an account, and then goes back to the default one."""
	write_choices(home, {"mythos": ["default"]})
	added = open_window(home, "/w", ("$(add) Add an account…", "max", "Reload Window"))
	assert added["picks"] == [[["default", "default@example.com · Mythos · this window"], ["$(add) Add an account…", None]]]
	assert added["commands"] == ["workbench.action.reloadWindow"]
	choices = json.loads((home / ".claude" / "accounts.json").read_text())
	assert choices == {"mythos": ["default"], "projects": {"/w": "max"}}

	back = open_window(home, "/w", ("default",))
	assert back["picks"][0][1] == ["max", "not signed in · this window"]
	assert back["commands"] == []
	assert open_window(home, "/w")["configDir"] is None


def test_bad_name_is_refused(home: Path) -> None:
	open_window(home, "/w", ("$(add) Add an account…", "../max"))
	assert not (home / ".claude" / "accounts.json").exists()


@pytest.mark.parametrize("has_mythos", [True, False])
def test_mythos_only_where_the_account_has_it(home: Path, has_mythos: bool) -> None:
	"""An account without Mythos isn't offered it, and doesn't get it from
	the settings that it shares with an account that has it."""
	loader = importlib.machinery.SourceFileLoader("patch_claude_code", str(PATCHER))
	patcher = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
	loader.exec_module(patcher)
	write_choices(home, {"mythos": ["max" if has_mythos else "default"], "projects": {"/w": "max"}})
	rows = [{"value": model, "resolvedModel": model} for model, _ in patcher.MODEL_LINEUP if model != patcher.MYTHOS]
	window = open_window(home, "/w", expressions=(
		patcher.cli_settings(patcher.MODEL_LINEUP),
		f"({patcher.models_fixup(patcher.MODEL_LINEUP)})({json.dumps({'models': rows})})",
	))
	settings, response = window["values"]
	assert window["hasMythos"] is has_mythos
	assert settings.get("model") == (None if has_mythos else patcher.DEFAULT_MODEL)
	lineup = [model for model, _ in patcher.MODEL_LINEUP if has_mythos or model != patcher.MYTHOS]
	assert [option["model"] for option in settings["modelPicker"]["options"]] == lineup
	assert [row["value"] for row in response["models"]] == lineup
