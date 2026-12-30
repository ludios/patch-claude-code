// Make diamond-maker.js, which chat-background.js draws the backgrounds of the
// chats with, from the source code of the diamond-maker project. Run this after
// a change there that the chats should get:
//
//	node build-diamond-maker.mjs [DIR]
//
// DIR is that project's directory, with its dependencies installed by pnpm. By
// default, it is ~/code/websites/diamond-maker.

import {writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {homedir} from "node:os";
import path from "node:path";
import {pathToFileURL} from "node:url";

const root = path.resolve(process.argv[2] ?? path.join(homedir(), "code/websites/diamond-maker"));
const ENTRY = "diamond-maker-for-chats";
const EXPORTS = {
	codec: ["decode_pattern", "encode_pattern"],
	pattern: ["DEFAULT_PATTERN", "svg_data_uri", "tile_size", "tile_svg"],
	random: ["pattern_difference", "random_pattern"],
};
const HEADER = `// Generated from the diamond-maker project by build-diamond-maker.mjs. Don't
// edit this file.
//
// It declares pccDiamondMaker, an object with the functions that
// chat-background.js uses.
`;

const {build} = await import(pathToFileURL(createRequire(path.join(root, "package.json")).resolve("vite")));
const {output} = await build({
	configFile: false,
	root,
	logLevel: "warn",
	plugins: [{
		name: ENTRY,
		resolveId: (id) => id === ENTRY ? id : undefined,
		load: (id) => id === ENTRY
			? Object.entries(EXPORTS).map(([name, names]) => `export {${names}} from ${JSON.stringify(path.join(root, "src/lib", name))};`).join("\n")
			: undefined,
	}],
	build: {
		ssr: true,
		write: false,
		minify: false,
		rolldownOptions: {input: ENTRY, output: {format: "cjs"}},
	},
	ssr: {noExternal: true},
});
if (output.length !== 1)
	throw new Error(`${output.length} files instead of 1`);
const code = `${HEADER}const pccDiamondMaker = ((exports) => {\n${output[0].code}return exports;\n})({});\n`;
writeFileSync(path.join(import.meta.dirname, "diamond-maker.js"), code);
