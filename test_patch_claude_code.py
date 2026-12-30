"""Check that patch-claude-code, when interrupted while writing a file,
leaves no half-written file that a later run would trust, that it applies
a group of patterns wholly or not at all, that it applies a pattern only
if its regex matches as many times as expected, that it adds CSS rules
in the right place, that it does not write a JS file with a syntax
error, that it patches the versions in parallel and shows how that goes,
that it updates ~/bin/claude only if that is a symlink to an older
version, and that its JS functions that summarize a tool call, format a
row's time and remember slash commands give the text they should."""

import importlib.machinery
import importlib.util
import io
import json
import multiprocessing
import os
import re
import shutil
import subprocess
import sys
import threading
from collections.abc import Callable
from pathlib import Path

import pytest

PATCHER = Path(__file__).resolve().with_name("patch-claude-code")
ORIGINAL = b"let size=13;\n"
PATCHED  = b"let size=12;\n"


def load_patcher() -> object:
	"""Import the patcher script (which has no .py suffix) as a module."""
	loader = importlib.machinery.SourceFileLoader("patch_claude_code", str(PATCHER))
	module = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
	loader.exec_module(module)
	return module


patcher = load_patcher()

PATTERNS = {"font size": [patcher.Pattern(r"size=13", "size=12")]}


class Interrupted(BaseException):
	"""The simulated interruption. Like KeyboardInterrupt, it is not an
	Exception, but pytest does not take it as the user stopping the tests."""


def interrupt_write(monkeypatch: pytest.MonkeyPatch, path: Path) -> None:
	"""Make the patcher's next write of `path` raise Interrupted once that
	write's data is in the .patching file but before it is renamed over
	`path`, as if the user hit Ctrl-C there."""
	temp = str(path.resolve().with_name(path.name + patcher.TEMP_SUFFIX))
	real_fsync = patcher.os.fsync
	def fsync(fd: int) -> None:
		if os.readlink(f"/proc/self/fd/{fd}") == temp:
			raise Interrupted
		real_fsync(fd)
	monkeypatch.setattr(patcher.os, "fsync", fsync)


@pytest.fixture
def target(tmp_path: Path) -> Path:
	"""Return the path of an unpatched extension file."""
	path = tmp_path / "index.js"
	path.write_bytes(ORIGINAL)
	return path


def backup_of(path: Path) -> Path:
	"""Return the path of the backup that the patcher keeps of `path`."""
	return path.with_name(path.name + patcher.BACKUP_SUFFIX)


def assert_no_temp_files(directory: Path) -> None:
	assert not list(directory.glob(f"*{patcher.TEMP_SUFFIX}"))


needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="no node to check or run JS with")


def test_interrupted_backup_write_leaves_no_backup(target: Path, monkeypatch: pytest.MonkeyPatch) -> None:
	interrupt_write(monkeypatch, backup_of(target))
	with pytest.raises(Interrupted):
		patcher.patch_file(target, PATTERNS, None)
	assert not backup_of(target).exists()
	assert target.read_bytes() == ORIGINAL
	assert_no_temp_files(target.parent)

	monkeypatch.undo()
	assert patcher.patch_file(target, PATTERNS, None) == []
	assert backup_of(target).read_bytes() == ORIGINAL
	assert target.read_bytes() == PATCHED


def test_interrupted_patched_write_leaves_original_whole(target: Path, monkeypatch: pytest.MonkeyPatch) -> None:
	interrupt_write(monkeypatch, target)
	with pytest.raises(Interrupted):
		patcher.patch_file(target, PATTERNS, None)
	assert backup_of(target).read_bytes() == ORIGINAL
	assert target.read_bytes() == ORIGINAL
	assert_no_temp_files(target.parent)

	monkeypatch.undo()
	assert patcher.patch_file(target, PATTERNS, None) == []
	assert target.read_bytes() == PATCHED


def test_interrupted_undo_keeps_backup(target: Path, monkeypatch: pytest.MonkeyPatch) -> None:
	assert patcher.patch_file(target, PATTERNS, None) == []
	interrupt_write(monkeypatch, target)
	with pytest.raises(Interrupted):
		patcher.undo_dir(target.parent)
	assert backup_of(target).read_bytes() == ORIGINAL
	assert target.read_bytes() == PATCHED
	assert_no_temp_files(target.parent)

	monkeypatch.undo()
	patcher.undo_dir(target.parent)
	assert not backup_of(target).exists()
	assert target.read_bytes() == ORIGINAL


def test_failed_interpreter_patch_leaves_no_partial_copy(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
	binary = tmp_path / "claude"
	binary.write_bytes(b"ELF whole")
	def patchelf(*args: str | Path) -> str:
		if args[0] == "--print-interpreter":
			return "/lib64/ld-linux-x86-64.so.2"
		Path(args[args.index("--output") + 1]).write_bytes(b"ELF ha")
		raise subprocess.CalledProcessError(1, "patchelf")
	monkeypatch.setattr(patcher, "patchelf", patchelf)
	with pytest.raises(subprocess.CalledProcessError):
		patcher.patch_interpreter(binary, "/nix/store/loader")
	assert binary.read_bytes() == b"ELF whole"
	assert_no_temp_files(tmp_path)


@pytest.mark.skipif(not Path("/etc/NIXOS").exists(), reason="not on NixOS")
def test_nixos_without_patchelf_exits_with_a_message(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(patcher.shutil, "which", lambda name: None)
	with pytest.raises(SystemExit, match="patchelf is not on the PATH"):
		patcher.nixos_interpreter()


def test_write_atomically_keeps_permission_bits(target: Path) -> None:
	target.chmod(0o600)
	patcher.write_atomically(target, PATCHED)
	assert target.read_bytes() == PATCHED
	assert target.stat().st_mode & 0o777 == 0o600


def test_patching_keeps_line_endings(tmp_path: Path) -> None:
	path = tmp_path / "index.js"
	path.write_bytes(b"let size=13;\r\nlet x;\r")
	assert patcher.patch_file(path, PATTERNS, None) == []
	assert path.read_bytes() == b"let size=12;\r\nlet x;\r"


def test_problem_names_the_file_and_the_feature(target: Path) -> None:
	features = {"colors": [patcher.Pattern(r"color", "colour")], **PATTERNS}
	assert patcher.patch_file(target, features, None) == ["index.js: colors: no match for /color/"]
	assert target.read_bytes() == PATCHED


def test_group_is_applied_all_or_none() -> None:
	declare = patcher.Pattern(r"let x;", "let x,y;")
	use     = patcher.Pattern(r"x\+1", "y+1")
	other   = patcher.Pattern(r"f\(", "g(")
	def apply(text: str) -> tuple[str, bool]:
		"""Return `text` with the patterns applied, and whether all were."""
		result, problems = patcher.apply_patterns("t.js", text, [[declare, use], other])
		return result, not problems
	assert apply("let x;f(x);")       == ("let x;g(x);", False)
	assert apply("let x;f(x+1);")     == ("let x,y;g(y+1);", True)
	assert apply("let x;f(x+1,x+1);") == ("let x;g(x+1,x+1);", False)


def test_pattern_is_applied_only_with_the_expected_number_of_matches() -> None:
	once  = patcher.Pattern(r"a", "b")
	sweep = patcher.Pattern(r"a", "b", sweep=True)
	assert patcher.apply_patterns("t.js", "c;",   [once])  == ("c;", ["t.js: no match for /a/"])
	assert patcher.apply_patterns("t.js", "a;",   [once])  == ("b;", [])
	text, problems = patcher.apply_patterns("t.js", "a;a;", [once])
	assert text == "a;a;" and len(problems) == 1
	assert patcher.apply_patterns("t.js", "c;",   [sweep]) == ("c;", ["t.js: no match for /a/"])
	assert patcher.apply_patterns("t.js", "a;",   [sweep]) == ("b;", [])
	assert patcher.apply_patterns("t.js", "a;a;", [sweep]) == ("b;b;", [])


def test_id_in_a_regex_stands_for_a_minified_name() -> None:
	pattern = patcher.Pattern(r"let (ID)=IDLE", r"\1")
	assert patcher.apply_patterns("t.js", "let a$1=IDLE;", [pattern]) == ("a$1;", [])
	assert patcher.apply_patterns("t.js", "let a.b=IDLE;", [pattern]) == ("let a.b=IDLE;", ["t.js: no match for /let (ID)=IDLE/"])


def test_id_right_after_an_escape_stands_for_a_name_too() -> None:
	pattern = patcher.Pattern(r"\bID=(a)\1ID;", "")
	assert patcher.apply_patterns("t.js", "$=aab;", [pattern])[0] == "$=aab;"
	assert patcher.apply_patterns("t.js", "x=aab;", [pattern])[0] == ""


def test_id_with_brackets_stands_for_itself() -> None:
	pattern = patcher.Pattern(r'"Copy session I[D]"', "")
	assert patcher.apply_patterns("t.js", '"Copy session ID","Copy session url"', [pattern])[0] == ',"Copy session url"'


def test_invalid_regex_is_rejected_before_anything_is_patched() -> None:
	with pytest.raises(re.error):
		patcher.Pattern(r"(a", "b")


def test_pattern_with_too_many_matches_is_shown_and_kept_from_the_rest_of_its_group() -> None:
	twice = patcher.Pattern(r"a", "bb")
	after = patcher.Pattern(r"b", "c")
	text, problems = patcher.apply_patterns("t.js", "a;a;b;", [[twice, after]])
	assert text == "a;a;b;"
	# `after` isn't a problem: it saw the text without `twice`'s replacements,
	# in which its regex matches once.
	assert problems == [
		"t.js: 2 matches where exactly 1 is expected for /a/"
		"\n  at character 0: 'a;a;b;'\n  at character 2: 'a;b;'",
		"t.js: left out all 2 patterns of that pattern's group",
	]


def test_add_rules_after_a_rule_in_place_of_it_or_at_the_end() -> None:
	css = "p{a:1}.x_h-1 .row_h-1{b:2;c:3}.row_h-1{b:2}.row_h-1:before{d:4}"
	def apply(**kwargs: str) -> str:
		"""Return `css` with the pattern add_rules(**kwargs) applied."""
		text, problems = patcher.apply_patterns("t.css", css, [patcher.add_rules(**kwargs)])
		assert problems == []
		return text
	# The first rule for .row_h-1 has a longer selector, so it doesn't count.
	assert apply(after=".row_HASH{...}", css=".row_HASH a { e: 5 }") == css.replace("}.row_h-1:", "}\n.row_h-1 a { e: 5 }.row_h-1:")
	assert apply(instead_of=".row_HASH{b:2}", css="q { e: 5 }")      == css.replace(".row_h-1{b:2}", "\nq { e: 5 }")
	assert apply(after=".x_HASH .row_HASH{...c:3}", css="q { e: 5 }") == css.replace("c:3}", "c:3}\nq { e: 5 }")
	assert apply(after=".row_HASH{...b:2...}", css="q { e: 5 }")     == apply(after=".row_HASH{b:2}", css="q { e: 5 }")
	assert apply(css="q { color: $TABLE_LINE }")                     == css + f"\nq {{ color: {patcher.TABLE_LINE} }}"


def test_dots_in_an_anchor_do_not_end_inside_a_name() -> None:
	pattern = patcher.add_rules(after=".a{...size:1px...}", css="b { c: d }")
	for matches, declarations in [
		(True,  "size:1px"),
		(True,  "x:y;size:1px;z:0"),
		(False, "--my-size:1px"),
		(False, "mysize:1px"),
	]:
		_, problems = patcher.apply_patterns("t.css", f"p{{}}.a{{{declarations}}}", [pattern])
		assert (problems == []) == matches, declarations


def syntax_error_on_line(error: str | None, line: int) -> bool:
	"""Return whether `error`, from js_syntax_error, is a syntax error on
	line `line`, whatever words node's version puts it in."""
	return error is not None and error.startswith("SyntaxError: ") and error.endswith(f" (line {line})")


@needs_node
def test_js_syntax_error_depends_on_how_the_file_is_loaded() -> None:
	assert patcher.js_syntax_error("export let x=1;", "module") is None
	assert syntax_error_on_line(patcher.js_syntax_error("export let x=1;", "commonjs"), 1)
	# Only a module is always in strict mode.
	assert patcher.js_syntax_error("with(Math)x=1;", "commonjs") is None
	assert syntax_error_on_line(patcher.js_syntax_error("with(Math)x=1;", "module"), 1)


@needs_node
def test_js_syntax_error_is_reported_for_a_line_longer_than_a_pipe_holds() -> None:
	text = "a=1;\n" * 3 + "b=2;" * 100_000 + ")"
	assert syntax_error_on_line(patcher.js_syntax_error(text, "module"), 4)


def test_every_patched_js_file_has_an_input_type() -> None:
	assert {rel for rel in patcher.patterns() if rel.endswith("js")} == set(patcher.JS_INPUT_TYPES)


@needs_node
def test_patch_that_breaks_syntax_leaves_file_as_it_was(target: Path) -> None:
	assert patcher.patch_file(target, PATTERNS, "module") == []
	problems = patcher.patch_file(target, {"font size": [patcher.Pattern(r"size=13", "size=)")]}, "module")
	assert target.read_bytes() == PATCHED
	assert backup_of(target).read_bytes() == ORIGINAL
	assert_no_temp_files(target.parent)
	assert len(problems) == 1 and "the patched file would not parse" in problems[0]


@needs_node
def test_original_that_node_does_not_parse_is_not_blamed_on_the_patch(tmp_path: Path) -> None:
	path = tmp_path / "index.js"
	path.write_bytes(b"export let size=13;\n")
	problems = patcher.patch_file(path, PATTERNS, "commonjs")
	assert path.read_bytes() == b"export let size=13;\n"
	assert len(problems) == 1 and "node does not parse even the original as commonjs JS" in problems[0]


def test_versions_are_patched_at_the_same_time(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
	barrier = multiprocessing.get_context("fork").Barrier(2)
	def patch_dir(ext_dir: Path, dir_patterns: dict, interpreter: str | None, report: Callable[[str], None]) -> list[str]:
		# Raises BrokenBarrierError if the other version isn't being patched.
		barrier.wait(timeout=20)
		return []
	monkeypatch.setattr(patcher, "patch_dir", patch_dir)
	dirs = [tmp_path / "1", tmp_path / "2"]
	assert patcher.patch_in_parallel(dirs, {}, None) == {dirs[0]: [], dirs[1]: []}


def test_an_exception_in_one_file_does_not_affect_the_others(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(patcher, "CREATED_FILES", {})
	(tmp_path / "bad.css").write_bytes(b"\xff")
	(tmp_path / "good.css").write_bytes(ORIGINAL)
	progress = []
	dir_patterns = {"gone.css": PATTERNS, "bad.css": PATTERNS, "good.css": PATTERNS}
	missing, exception = patcher.patch_dir(tmp_path, dir_patterns, None, progress.append)
	assert missing == "gone.css: missing"
	assert exception.startswith("bad.css: Traceback ") and "UnicodeDecodeError" in exception
	assert (tmp_path / "good.css").read_bytes() == PATCHED
	assert progress == ["1/3 gone.css", "2/3 bad.css", "3/3 good.css"]


def test_a_version_that_fails_does_not_affect_the_others(
	tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
	def patch_dir(ext_dir: Path, dir_patterns: dict, interpreter: str | None, report: Callable[[str], None]) -> list[str]:
		report("1/1 index.js")
		if ext_dir.name == "dies":
			os._exit(3)
		return ["index.js: no match"] if ext_dir.name == "misses" else []
	monkeypatch.setattr(patcher, "patch_dir", patch_dir)
	names = ["dies", "misses", "works"]
	results = patcher.patch_in_parallel([tmp_path / name for name in names], {}, None)
	problems = {ext_dir.name: found for ext_dir, found in results.items()}
	assert problems["dies"]   == ["the process that patched this version died with exit code 3"]
	assert problems["misses"] == ["index.js: no match"]
	assert problems["works"]  == []
	# Outside a terminal, only the final statuses are printed.
	assert sorted(capsys.readouterr().out.splitlines()) == [
		"dies    NOT fully patched",
		"misses  NOT fully patched",
		"works   patched",
	]


def test_status_board_redraws_its_lines_on_a_terminal(monkeypatch: pytest.MonkeyPatch) -> None:
	class Terminal(io.StringIO):
		def isatty(self) -> bool:
			return True
	terminal = Terminal()
	monkeypatch.setattr(sys, "stdout", terminal)
	monkeypatch.setenv("COLUMNS", "12")
	board = patcher.StatusBoard(["1.9", "1.10"])
	board.update("1.10", "1/6 index.css", final=False)
	assert terminal.getvalue() == (
		"\x1b[K1.9   starti\n\x1b[K1.10  starti\n"
		"\x1b[2A\x1b[K1.9   starti\n\x1b[K1.10  1/6 in\n"
	)


@pytest.mark.parametrize("args", [[], ["--undo"]])
def test_a_run_waits_for_another_one_before_it_lists_the_versions(
	args: list[str], tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
	def add_version(version: str) -> None:
		ext_dir = tmp_path / f"anthropic.claude-code-{version}"
		ext_dir.mkdir()
		(ext_dir / "package.json").touch()
	waits = threading.Event()
	real_flock = patcher.fcntl.flock
	def flock(fd: int, operation: int) -> None:
		if not operation & patcher.fcntl.LOCK_NB:
			waits.set()
		real_flock(fd, operation)
	changed = []
	def patch_in_parallel(ext_dirs: list[Path], *_: object) -> dict[Path, list[str]]:
		changed.extend(ext_dirs)
		return {ext_dir: [] for ext_dir in ext_dirs}
	monkeypatch.setattr(patcher.fcntl, "flock", flock)
	monkeypatch.setattr(patcher, "patch_in_parallel", patch_in_parallel)
	monkeypatch.setattr(patcher, "undo_dir", changed.append)
	monkeypatch.setattr(patcher, "EXTENSIONS_ROOT", tmp_path)
	monkeypatch.setattr(patcher, "CLI_LINK", tmp_path / "claude")
	monkeypatch.setattr(patcher, "nixos_interpreter", lambda: None)
	monkeypatch.setattr(patcher.shutil, "which", lambda name: name)
	monkeypatch.setattr(sys, "argv", ["patch-claude-code", *args])

	add_version("2.1.9")
	run = threading.Thread(target=patcher.main, daemon=True)
	with patcher.only_run(tmp_path):
		run.start()
		assert waits.wait(timeout=10)
		assert changed == []
		add_version("2.1.10")
	run.join(timeout=10)
	assert [ext_dir.name for ext_dir in changed] == ["anthropic.claude-code-2.1.9", "anthropic.claude-code-2.1.10"]


def test_only_the_newest_version_must_patch_fully(
	tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
	for version in ("2.1.9", "2.1.10", "2.1.11"):
		(tmp_path / f"anthropic.claude-code-{version}").mkdir()
	# 2.1.11 stays without a package.json, so 2.1.10 is the newest that VS Code loads.
	for version in ("2.1.9", "2.1.10"):
		(tmp_path / f"anthropic.claude-code-{version}" / "package.json").touch()
	broken = "2.1.9"
	def patch_dir(ext_dir: Path, dir_patterns: dict, interpreter: str | None, report: Callable[[str], None]) -> list[str]:
		return ["index.js: no match"] if ext_dir.name.endswith(broken) else []
	linked = []
	monkeypatch.setattr(patcher, "update_cli_link", linked.append)
	monkeypatch.setattr(patcher, "patch_dir", patch_dir)
	monkeypatch.setattr(patcher, "EXTENSIONS_ROOT", tmp_path)
	monkeypatch.setattr(patcher, "nixos_interpreter", lambda: None)
	monkeypatch.setattr(patcher.shutil, "which", lambda name: name)
	monkeypatch.setattr(sys, "argv", ["patch-claude-code"])

	patcher.main()
	output = capsys.readouterr().out
	assert "without a package.json: 2.1.11\n" in output
	assert "\n2.1.9:\n  index.js: no match\n" in output
	assert output.endswith("done: reload the VS Code window\n")

	broken = "2.1.10"
	with pytest.raises(SystemExit, match=r"FAILED to fully patch the newest version, 2\.1\.10$"):
		patcher.main()
	assert "\n2.1.10:\n  index.js: no match\n" in capsys.readouterr().out
	assert linked == [tmp_path / "anthropic.claude-code-2.1.10"] * 2


def version_dir(version: str) -> Path:
	"""Return the directory of that version of the extension."""
	return patcher.EXTENSIONS_ROOT / f"anthropic.claude-code-{version}-linux-x64"


def native_binary(version: str) -> Path:
	"""Return the path of the native binary of that version of the extension."""
	return version_dir(version) / patcher.NATIVE_BINARY


@pytest.fixture
def cli_link(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
	"""Return the path that the patcher takes for ~/bin/claude, where nothing exists yet. Versions
	2.1.9 and 2.1.10 of the extension each have a native binary that runs if its argument is
	--version."""
	monkeypatch.setattr(patcher, "EXTENSIONS_ROOT", tmp_path / "extensions")
	monkeypatch.setattr(patcher, "CLI_LINK", tmp_path / "bin" / "claude")
	patcher.CLI_LINK.parent.mkdir()
	for version in ("2.1.9", "2.1.10"):
		binary = native_binary(version)
		binary.parent.mkdir(parents=True)
		binary.write_text('#!/bin/sh\n[ "$*" = --version ]\n')
		binary.chmod(0o755)
	return patcher.CLI_LINK


# VS Code has deleted 2.1.8.
@pytest.mark.parametrize("old", ["2.1.9", "2.1.8"])
def test_a_link_to_an_older_version_is_updated(cli_link: Path, old: str) -> None:
	cli_link.symlink_to(native_binary(old))
	# An interrupted run can leave this behind.
	cli_link.with_name("claude" + patcher.TEMP_SUFFIX).symlink_to("anything")
	patcher.update_cli_link(version_dir("2.1.10"))
	assert cli_link.readlink() == native_binary("2.1.10")
	assert list(cli_link.parent.iterdir()) == [cli_link]


def test_a_relative_link_to_an_older_version_is_updated(cli_link: Path) -> None:
	cli_link.symlink_to(os.path.relpath(native_binary("2.1.9"), cli_link.parent))
	patcher.update_cli_link(version_dir("2.1.10"))
	assert cli_link.readlink() == native_binary("2.1.10")


def test_any_other_link_is_left_alone(
	cli_link: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
	other_root = tmp_path / "other" / native_binary("2.1.8").relative_to(tmp_path)
	for target in (native_binary("2.1.10"), native_binary("2.1.9"), other_root, native_binary("2.1.8").parent,
	               Path("claude-2.1.8")):
		cli_link.symlink_to(target)
		patcher.update_cli_link(version_dir("2.1.9"))
		assert cli_link.readlink() == target
		assert capsys.readouterr().out == ""
		cli_link.unlink()


def test_a_file_or_nothing_in_place_of_the_link_is_left_alone(cli_link: Path) -> None:
	patcher.update_cli_link(version_dir("2.1.10"))
	assert not os.path.lexists(cli_link)
	cli_link.write_text("the user's own")
	patcher.update_cli_link(version_dir("2.1.10"))
	assert not cli_link.is_symlink()
	assert cli_link.read_text() == "the user's own"


@pytest.mark.parametrize("script", ["#!/bin/sh\nexit 1\n", "#!/nonexistent/loader\n"])
def test_the_link_is_left_alone_if_the_newer_binary_does_not_run(
	cli_link: Path, capsys: pytest.CaptureFixture[str], script: str
) -> None:
	cli_link.symlink_to(native_binary("2.1.9"))
	native_binary("2.1.10").write_text(script)
	patcher.update_cli_link(version_dir("2.1.10"))
	assert cli_link.readlink() == native_binary("2.1.9")
	assert "still points at 2.1.9-linux-x64, not at 2.1.10-linux-x64: " in capsys.readouterr().out


def test_a_link_that_cannot_be_replaced_does_not_end_the_run(
	cli_link: Path, capsys: pytest.CaptureFixture[str]
) -> None:
	cli_link.symlink_to(native_binary("2.1.9"))
	cli_link.with_name("claude" + patcher.TEMP_SUFFIX).mkdir()
	patcher.update_cli_link(version_dir("2.1.10"))
	assert cli_link.readlink() == native_binary("2.1.9")
	assert "still points at 2.1.9-linux-x64, not at 2.1.10-linux-x64: " in capsys.readouterr().out


def element(children: object = None, **props: object) -> dict[str, object]:
	"""Return a stand-in for a React element with the given children and
	other props."""
	return {"type": "span", "props": {"children": children, **props}}


@needs_node
def test_only_unused_signatures_of_saved_thoughts_are_shortened() -> None:
	"""The function that the extension's answers go through must shorten the signatures of thoughts
	without text, keep everything else, and leave the messages that it was given as they were."""
	upstream = "class Host{stampReplayedFrames(e){return this.stampReplayedNarrationHints?stamp(e):e}}"
	patched, problems = patcher.apply_patterns("test", upstream, patcher.saved_thoughts()["extension.js"])
	assert not problems

	def thought(text: str, **more: str) -> dict[str, str]:
		return {"type": "thinking", "thinking": text, **more}
	def message(*content: object) -> dict[str, object]:
		return {"type": "assistant", "uuid": "u", "message": {"id": "m", "content": list(content)}}
	text = {"type": "text", "text": "Hi", "signature": "kept"}
	malformed = [None, 5, {"type": "thinking", "thinking": 5, "signature": "s4"}, {"type": "thinking", "signature": "s5"}]
	given = [
		message(thought("", signature="s1"), text, *malformed),
		message(thought(" \n", signature="s2")),
		message(thought("Hm", signature="s3")),
		message(thought("")),
		{"type": "user", "message": {"role": "user", "content": "Hello"}},
		{"type": "system"},
	]
	expected = [
		message(thought("", signature="-"), text, *malformed),
		message(thought(" \n", signature="-")),
		*given[2:],
	]
	script = (
		patched + f";let given={json.dumps(given)},host=new Host,results=[!1,!0].map((stamps)=>"
		"{host.stampReplayedNarrationHints=stamps;return host.stampReplayedFrames(given)});"
		"function stamp(messages){return messages.slice()}console.log(JSON.stringify([given,...results]))"
	)
	result = subprocess.run(["node", "-e", script], check=True, stdout=subprocess.PIPE, text=True)
	assert json.loads(result.stdout) == [given, expected, expected]


@needs_node
def test_row_time() -> None:
	"""A row must show the transcript's time of its message, or as long as there is none, when the
	message started to arrive, in local time and on a 24-hour clock."""
	messages = [
		{"createdAt": 1767225903000, "timestamp": 1767232799000},
		{"timestamp": 1767232799000},
		{"createdAt": 1767254400000, "timestamp": 1767232799000},
		None,
	]
	script = patcher.ROW_TIME + f"console.log(JSON.stringify({json.dumps(messages)}.map(pccTime)))"
	result = subprocess.run(["node", "-e", script], check=True, stdout=subprocess.PIPE, text=True,
	                        env={**os.environ, "TZ": "America/Los_Angeles"})
	assert json.loads(result.stdout) == [
		{"data-pcc-time": "16:05:03"}, {"data-pcc-time": "17:59:59"}, {"data-pcc-time": "00:00:00"}, None]


@needs_node
def test_command_history() -> None:
	"""Each command that the webview ran must come right after the last message that isn't newer, and
	only at its latest time. What else is in the tab's state must stay. Each item of `ran` is a time,
	the command that was run then, and whether it became a message."""
	ran = [
		(5, "/first", False), (15, "/bg-new", False), (25, " /btw a  b ", False), (26, "/compact", False),
		(26, "/compact", True), (35, "/bg-new", False), (35, "/status", False),
	]
	# The third message is older than the one before it, as when a prompt is sent during a tool call.
	messages = [{"id": 1, "createdAt": 10, "timestamp": 99}, {"id": 2, "timestamp": 30}, {"id": 3, "createdAt": 20}]
	script = (
		patcher.COMMAND_HISTORY + "let state,log=[];"
		"pccVsCode={getState:()=>state,setState:(value)=>{state=JSON.parse(JSON.stringify(value))}};"
		f"let messages={json.dumps(messages)},"
		"list=()=>log.push(pccWithCommands(messages).map(({id,content})=>id??content[0].content.text));"
		"list();state={draft:'x'};"
		f"for(let [time,text,isMessage] of {json.dumps(ran)}){{Date.now=()=>time;pccNoteCommand(text,isMessage)}}"
		"list();log.push(state.draft,messages.length);console.log(JSON.stringify(log))"
	)
	result = subprocess.run(["node", "-e", script], check=True, stdout=subprocess.PIPE, text=True)
	assert json.loads(result.stdout) == [
		[1, 2, 3], ["/first", 1, 2, 3, "/btw a  b", "/bg-new", "/status"], "x", 3]


@needs_node
def test_picked_menu_entries() -> None:
	"""A menu entry that the user picks after typing "/" must be remembered by the name of its command,
	if it has one. The script stands in for upstream's list of commands and for its menu, which has
	/context with a dialog and /usage without one."""
	labels = ["/bg-new", "Switch model", "View help docs", "Clear session", "MCP servers", "Thinking", "/context", "/usage"]
	script = (
		patcher.COMMAND_HISTORY + "let state,menu={'/clear':{},'/context':{id:'c',opensIdeDialog:true},'/usage':{id:'u'}};"
		"pccVsCode={getState:()=>state,setState:(value)=>{state=value}};"
		"let pccIsCommand=(name)=>['model','help','mcp'].includes(name),registry={findCommandByLabel:(label)=>menu[label]},"
		"texts=()=>pccCommands().map(({text})=>text),before=pccDialog(registry,'/context');"
		f"for(let isTyped of [false,true]){{state=undefined;for(let label of {json.dumps(labels)})pccNoteEntry(registry,{{label}},isTyped);"
		"console.log(JSON.stringify(texts()))}"
		"console.log(JSON.stringify([before,pccDialog(registry,' /context '),pccDialog(registry,'/usage'),pccDialog(registry,'/bg-new')]))"
	)
	result = subprocess.run(["node", "-e", script], check=True, stdout=subprocess.PIPE, text=True)
	assert [json.loads(line) for line in result.stdout.splitlines()] == [
		["/bg-new", "/context", "/usage"],
		["/bg-new", "/model", "/help", "/clear", "/mcp", "/context", "/usage"],
		[None, {"kind": "dialog", "id": "c"}, None, None],
	]


@needs_node
def test_a_call_is_summarized_again_only_if_its_input_or_the_directory_changes() -> None:
	"""The script asks for the summary of the same call twice, then with another directory, with
	another input, and twice with an input that can't be a key of the cache."""
	script = (
		"let made=0;function pccSummary({name},context){made++;return name+context.defaultCwd.value}"
		+ patcher.SUMMARY_CACHE +
		"let a={name:'A',input:{}},log=[],ask=(call,value)=>log.push([pccCachedSummary(call,{defaultCwd:{value}}),made]);"
		"ask(a,'/x');ask(a,'/x');ask(a,'/y');a.input={};ask(a,'/y');ask({name:'B'},'/y');ask({name:'C'},'/y');"
		"console.log(JSON.stringify(log))"
	)
	result = subprocess.run(["node", "-e", script], check=True, stdout=subprocess.PIPE, text=True)
	assert json.loads(result.stdout) == [["A/x", 1], ["A/x", 1], ["A/y", 2], ["A/y", 3], ["B/y", 4], ["C/y", 5]]


@needs_node
def test_call_summary() -> None:
	"""Each case is a tool's name, its input, the header that the webview
	makes for the call (None: making it fails), and the expected summary."""
	def name(text: str) -> dict[str, object]:
		return element(text, className="toolNameText_x1")
	link = {"type": "a", "props": {"children": "[Show Tab]"}}
	cases = [
		("Bash",        {"command": "ls"},                     [name("Bash "), element("List  the\nfiles")],      "List the files"),
		("PowerShell",  {"command": "ls"},                     [name("PowerShell "), element("List files")],      "List files"),
		("Bash",        {"command": "\ncd /x; ls\necho"},      [name("Bash "), None],                             "cd /x; ls"),
		("Bash",        {"command": "ls", "description": " "}, [name("Bash "), None],                             "ls"),
		("Bash",        {"command": 5, "description": {}},     None,                                              "Bash"),
		("Read",        {"file_path": "/a.md"},                [name("Read "), element(element("a.md")), " (x)"], "Read a.md (x)"),
		("Read",        {},                                    None,                                              "Read"),
		("Agent",       {"description": "Review"},             element([name("Agent:"), element("Review")]),      "Agent: Review"),
		("WebFetch",    {},                                    [name("Web Fetch"), element(url="https://x.org")], "Web Fetch https://x.org"),
		("Monitor",     {"command": "x", "description": "CI"}, name("Monitor"),                                   "Monitor: CI"),
		("mcp__bash__", {},                                    [name("Bash [run]"), None],                        "Bash [run]"),
		("mcp__chrome", {},                                    [name("Chrome"), link, False, element(["at ", 1])], "Chrome at 1"),
	]
	script = (
		"let header;function pccHeader(){if(header===null)throw Error();return header}"
		"function pccSummary" + patcher.CALL_SUMMARY.replace("HEADER", "pccHeader")
		+ f";console.log(JSON.stringify({json.dumps(cases)}.map(([name,input,made])=>"
		"{header=made;return pccSummary({name,input},{})})))"
	)
	result = subprocess.run(["node", "-e", script], check=True, stdout=subprocess.PIPE, text=True)
	assert json.loads(result.stdout) == [expected for *_, expected in cases]
