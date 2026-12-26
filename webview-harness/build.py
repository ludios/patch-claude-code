"""Build a copy of the newest installed extension that the scripts in this directory can run.

Usage: python3 webview-harness/build.py [--stock] DIR

DIR gets the webview's files in webview/, and extension.js, all with the patches of the
patch-claude-code in this working tree, or with --stock, as Anthropic ships them. On top of that come
the hooks that the harness needs, see HOOKS. The installed extension isn't changed. A DIR from an
earlier run is updated. If a patch can't be applied, the build is made without it, but the exit
status is 1."""

import argparse
import importlib.machinery
import importlib.util
import sys
from pathlib import Path
from types import ModuleType

PATCHER = Path(__file__).resolve().parent.parent / "patch-claude-code"

# {file: [(upstream's code, which must be there exactly once, what replaces it)]}
HOOKS = {
	"webview/index.js": [
		# Put every session object of the page where page.js can reach it.
		("this.assembler=new", "harness.sessions.push(this),this.assembler=new"),

		# Don't let replies wait for a CLI that could redraw them. There isn't one, so they would stay
		# blank.
		('this.engineSurface=this.context.host==="vscode"?', "this.engineSurface=!1?"),
	],
	"extension.js": [
		# Put the class that reads transcripts where webview.mjs can reach it.
		("async getOlderMessages({", "static{globalThis.pccTranscriptReader=this}async getOlderMessages({"),
	],
}


def load_patcher() -> ModuleType:
	"""Return patch-claude-code as a module. It doesn't have the suffix .py, so `import` can't find
	it."""
	sys.dont_write_bytecode = True
	loader = importlib.machinery.SourceFileLoader("patcher", str(PATCHER))
	spec   = importlib.util.spec_from_loader("patcher", loader)
	assert spec is not None
	patcher = importlib.util.module_from_spec(spec)
	# dataclasses looks up the module of a class by its name.
	sys.modules["patcher"] = patcher
	loader.exec_module(patcher)
	return patcher


def pristine(path: Path, backup_suffix: str) -> str:
	"""Return the text of the extension's file `path` as Anthropic ships it: that of the backup, which
	has `backup_suffix`, if the installed file has been patched."""
	backup = path.with_name(path.name + backup_suffix)
	return (backup if backup.exists() else path).read_text(encoding="utf-8")


def with_hooks(rel: str, text: str) -> str:
	"""Return `text`, the contents of the extension's file `rel`, with the HOOKS for that file."""
	for old, new in HOOKS.get(rel, []):
		count = text.count(old)
		if count != 1:
			sys.exit(f"{rel}: {count} places instead of 1 for the harness's hook: {old}")
		text = text.replace(old, new)
	return text


def build(target: Path, stock: bool) -> None:
	"""Fill the directory `target`, as the module docstring says. `stock` leaves out the patches.
	Raises SystemExit if a patch or a hook can't be applied."""
	patcher = load_patcher()
	# A directory without a package.json is a leftover that VS Code doesn't load.
	extension = [path for path in patcher.extension_dirs() if (path / "package.json").is_file()][-1]
	(target / "webview").mkdir(parents=True, exist_ok=True)
	if (target / "webview").resolve().is_relative_to(patcher.EXTENSIONS_ROOT.resolve()):
		sys.exit(f"{target} is among the installed extensions, which must not get the harness's hooks")

	files    = patcher.patterns(True)
	problems = []
	assert HOOKS.keys() <= files.keys(), (HOOKS.keys(), files.keys())
	for rel, features in files.items():
		text = pristine(extension / rel, patcher.BACKUP_SUFFIX)
		if not stock:
			for name, file_patterns in features.items():
				text, new_problems = patcher.apply_patterns(f"{rel}: {name}", text, file_patterns)
				problems += new_problems
		# In an earlier build, this can be a link to the installed file, which must not be written to.
		(target / rel).unlink(missing_ok=True)
		(target / rel).write_text(with_hooks(rel, text), encoding="utf-8")

	for path in (extension / "webview").iterdir():
		if f"webview/{path.name}" in files or path.name.endswith(patcher.BACKUP_SUFFIX):
			continue
		link = target / "webview" / path.name
		link.unlink(missing_ok=True)
		link.symlink_to(path)
	print(f"{target}: {extension.name}, {'stock' if stock else 'patched'}")
	if problems:
		sys.exit("\n".join([*problems, "The build doesn't have these patches."]))


def main() -> None:
	"""Parse the command line, and build."""
	parser = argparse.ArgumentParser(description=(__doc__ or "").partition("\n")[0])
	parser.add_argument("--stock", action="store_true", help="leave out the patches")
	parser.add_argument("dir", type=Path, metavar="DIR", help="the directory to fill")
	args = parser.parse_args()
	build(args.dir, args.stock)


if __name__ == "__main__":
	main()
