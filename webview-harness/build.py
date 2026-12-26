"""Build a copy of the newest installed extension that the scripts in this directory can run.

Usage: python3 webview-harness/build.py [--stock] DIR

DIR gets the webview's files in webview/, and extension.js, all with the patches of the
patch-claude-code in this working tree, or with --stock, as Anthropic ships them. On top of that come
the hooks that the harness needs, see HOOKS. The installed extension isn't changed. A DIR from an
earlier run is updated."""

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
	"""Fill the directory `target`, as the module docstring says. `stock` leaves out the patches."""
	patcher   = load_patcher()
	extension = patcher.extension_dirs()[-1]
	(target / "webview").mkdir(parents=True, exist_ok=True)

	files = patcher.patterns(True)
	assert HOOKS.keys() <= files.keys(), (HOOKS.keys(), files.keys())
	for rel, features in files.items():
		text = pristine(extension / rel, patcher.BACKUP_SUFFIX)
		if not stock:
			for name, file_patterns in features.items():
				text, problems = patcher.apply_patterns(f"{rel}: {name}", text, file_patterns)
				for problem in problems:
					print(problem, file=sys.stderr)
		# Never write through a link into the installed extension.
		assert not (target / rel).is_symlink(), target / rel
		(target / rel).write_text(with_hooks(rel, text), encoding="utf-8")

	for path in (extension / "webview").iterdir():
		link = target / "webview" / path.name
		if f"webview/{path.name}" in files or path.name.endswith(patcher.BACKUP_SUFFIX):
			continue
		if link.is_symlink():
			link.unlink()
		link.symlink_to(path)
	print(f"{target}: {extension.name}, {'stock' if stock else 'patched'}")


def main() -> None:
	"""Parse the command line, and build."""
	parser = argparse.ArgumentParser(description=(__doc__ or "").partition("\n")[0])
	parser.add_argument("--stock", action="store_true", help="leave out the patches")
	parser.add_argument("dir", type=Path, metavar="DIR", help="the directory to fill")
	args = parser.parse_args()
	build(args.dir, args.stock)


if __name__ == "__main__":
	main()
