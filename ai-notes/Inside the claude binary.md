# Inside the claude binary

The CLI is `resources/native-binary/claude` in the extension directory (Bun-compiled); the extension host's JS is `extension.js` and the chat UI is `webview/index.js` beside it.

## Finding env vars and gates

- The recipes below that search for JS source (the getter table, the `new Set([...])`, the `x("tengu_…", default)` calls) find nothing in 2.1.339, whose binary doesn't embed the source (see the next section). Names are still there as plain strings: `rg -a -o 'CLAUDE_CODE_[A-Z0-9_]{3,}' <binary> | sort -u` gives 352 names, and `rg -a -o 'tengu_[a-z0-9_]+'` gives 3304.
- Every env var the CLI reads appears in a typed getter table as `NAME:()=>xx`: `strings -n 8 <binary> | grep -oE '\b[A-Z][A-Z0-9_]{3,}:\(\)=>[A-Za-z0-9_$]{1,6}\b'` lists about 1200 names (1-2 minutes).
- Boolean env vars count as set only for `1`, `true`, `yes` or `on`, except a few documented ones that take any non-empty value (DISABLE_TELEMETRY, DISABLE_ERROR_REPORTING, IS_DEMO).
- A categorized `new Set([...])` of user-facing env vars sits near the string `"CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY","CLAUDE_CODE_DISABLE_FILE_CHECKPOINTING"`.
- `grep -a -o -E '.{0,700}pattern'` on the binary hits ugrep's complexity limits; use `grep -a -o -F -b` for a byte offset, then `dd ... | tr -c '[:print:]' '.'` to read around it.
- Feature flags are `x("tengu_<codename>", default)` calls (the VS Code survey: `tengu_vscode_feedback_survey`).
- The documented env vars: https://code.claude.com/docs/en/env-vars.md (raw markdown; `curl` it, as WebFetch truncates it).
- The prompt's `# userEmail` block comes from the OAuth profile's emailAddress, which is re-fetched (editing `~/.claude.json` doesn't stick); no setting disables it.

## Patching its JS (up to 2.1.337; impossible this way in 2.1.339)

- In 2.1.339 (linux-x64: 295 MB, down from 428 MB in 2.1.337), the Bun module table has 155 entries, but its JS entries (`/$bunfs/root/cli` and four small scripts) have empty contents and don't have bytecode; the other entries are assets (most of them zstd-compressed) and two `.node` addons, 3.7 MB in all. The `// @bun @bytecode` marker, which starts each of the 4235 JS modules in 2.1.337, doesn't occur in the `.bun` section (it occurs twice elsewhere in the binary). The first 204 MB of `.bun` hold the program in a compiled form that isn't text. The binary has `.bun_aot` and `.bun_trim` sections, so it was presumably built with the `--aot` and `--trim` of Bun's newer versions (not verified further). Summed over the sections of each name (`readelf -S` lists several `.text` and `.rodata`): `.text` 61 MB (137 MB in 2.1.337), `.rodata` 22 MB (30 MB), `.bun` 208 MB (255 MB). So the source that the two bullets below rely on doesn't exist there.
- Up to 2.1.337, the JS runs from JSC bytecode (main modules start with `// @bun @bytecode`), so editing the embedded source alone does nothing (verified on 2.1.310).
- Bun's module table is 52-byte records (StringPointers for name, contents, sourcemap, bytecode, module_info and origin path, plus 4 bytes) just before the `\n---- Bun! ----\n` trailer, with offsets relative to the `.bun` ELF section + 8. Zeroing a module's bytecode pointer makes Bun compile that module from its (patchable) source, at about 140 ms of extra startup for the 5 MB main chunk.

## Shrinking or tuning it (2026-11-21, 2.1.329): no win

- Layout: `.text` 118 MB, `.rodata` 29 MB, `.bun` module graph 225 MB (bytecode about 145 MB, JS source 64 MB). The runtime is Bun `1.4.4+6634fc3b5`, a commit not on oven-sh/bun, with the features `jsc standalone_executable claude_code`; it includes Bun's AOT compiler and the bun CLI (stock bun 1.4.4 has 82 MB of `.text`). `BUN_OPTIONS` and `BUN_BE_BUN` are ignored.
- RAM: about 170 MB PSS per session, almost all its own JS heap; the binary's pages are shared and clean. `BUN_JSC_numberOfGCMarkers=1` saves about 8 MB PSS per session; `MIMALLOC_SCAVENGER=0`, `MIMALLOC_PURGE_DELAY=1000` and `BUN_GC_TIMER_DISABLE=1` changed nothing measurable.
- CPU: 29 idle sessions used 0.06 cores in total (GC helper threads and mimalloc's scavenger waking on timers). Session startup (the `initialize` reply in stream-json mode) takes 120 ms, 79% of it in native code.
- Binary Ninja (headless, driven through an eval-socket plugin under Xvfb) found 177k functions covering 95% of `.text` in about 46 minutes and 12 GB, over-splitting functions (28% of starts unaligned).
- BOLT 23 in non-relocation mode, fed BN's functions as a `.symtab`: rewriting a function is safe only if no direct branch from outside targets its interior, it has no indirect jmp, and no code address inside it is used as a value (the binary is a non-PIE ET_EXEC without relocations). With those exclusions, the output works, but startup doesn't measurably improve (L1 i-cache misses -9%, wall time -3% to +2%).
- Bun canary 1.4.6 has `--trim` and `--aot`; repacking onto it was judged not worth it (disk only, redone every release, may conflict with the private `claude_code` runtime feature).
- If this comes up again: first ask which cost matters (disk, RAM per session, startup), then re-measure on the current version.
