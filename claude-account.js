// Run the extension under the Claude account that the user chose for the
// window's folder. patch-claude-code puts this function expression at the
// start of extension.js, and calls it with the extension's VS Code API.
//
// Claude Code keeps everything of its user in one directory, which
// CLAUDE_CONFIG_DIR names. An account here is such a directory:
// - "default" is ~/.claude, with whatever login it has. A window without a
//   folder, or whose folder has no choice, uses it.
// - Any other account NAME is ~/.claude-accounts/NAME. It has a login
//   (.credentials.json) and a .claude.json of its own, and links to
//   everything else in ~/.claude, so the accounts share their settings,
//   hooks, skills and sessions. A session can go on under another account.
//
// Sharing .claude.json as well would be simpler, but Claude Code keeps the
// signed-in account's profile there, and the extension restarts a window's
// sessions whenever the profile of another account appears in it.
//
// ~/.claude/accounts.json has the choices, and can be edited by hand:
//
//	{
//		"mythos": ["default"],
//		"projects": {"/home/me/work": "max", "/home/me/work/kernel": "default"}
//	}
//
// "projects" gives a directory and everything in it an account; the
// innermost directory wins. "mythos" lists the accounts that can use Mythos,
// which the windows of the others then don't offer ([] if none can). Without
// it, every window does. The file isn't in the projects, because a
// repository that somebody else wrote must not choose the account.
// oxlint-disable-next-line no-unused-expressions -- patch-claude-code calls it
((vscode) => {
	const fs = require("node:fs");
	const os = require("node:os");
	const path = require("node:path");

	const DEFAULT = "default";
	const DEFAULT_DIR = path.join(os.homedir(), ".claude");
	const OTHERS_DIR = path.join(os.homedir(), ".claude-accounts");
	const CHOICES_FILE = path.join(DEFAULT_DIR, "accounts.json");
	const NAME = /^\w[\w-]*$/;
	const COMMAND = "pcc.chooseAccount";

	// What an account doesn't share, besides the entries that start with a
	// dot: the backups of its .claude.json, and which claude.ai connectors
	// it has yet to sign in to.
	const OWN = new Set(["backups", "mcp-needs-auth-cache.json"]);

	/**
	 * @param {string} name  an account
	 * @returns {string} the path of its .claude.json, which holds its
	 *   profile and what Claude Code knows about each project
	 */
	function stateFile(name) {
		return name === DEFAULT ? path.join(os.homedir(), ".claude.json") : path.join(OTHERS_DIR, name, ".claude.json");
	}

	/**
	 * @returns {{mythos?: string[], projects: Record<string, string>}} what
	 *   CHOICES_FILE says, or no choices if it doesn't exist
	 */
	function readChoices() {
		if (!fs.existsSync(CHOICES_FILE))
			return {projects: {}};
		try {
			const choices = JSON.parse(fs.readFileSync(CHOICES_FILE, "utf8"));
			const projects = choices.projects ?? {};
			for (const name of [...choices.mythos ?? [], ...Object.values(projects)]) {
				if (!NAME.test(name))
					throw new Error(`not a name for an account: ${JSON.stringify(name)}`);
			}
			return {...choices, projects};
		} catch (error) {
			throw new Error(`${CHOICES_FILE}: ${error.message}`, {cause: error});
		}
	}

	/**
	 * @param {string} folder  an absolute path
	 * @param {Record<string, string>} projects  {directory: account}
	 * @returns {string} the account of the innermost of `projects` that is
	 *   or contains `folder`
	 */
	function accountOf(folder, projects) {
		for (let dir = folder; ; dir = path.dirname(dir)) {
			if (Object.hasOwn(projects, dir))
				return projects[dir];
			if (dir === path.dirname(dir))
				return DEFAULT;
		}
	}

	/**
	 * Make the directory of `name`, an account other than DEFAULT, or add
	 * the links that it lacks to what is in DEFAULT_DIR by now. A new
	 * account knows the projects that the default one trusts.
	 *
	 * @param {string} name
	 * @returns {string} the directory
	 */
	function prepareDir(name) {
		const dir = path.join(OTHERS_DIR, name);
		fs.mkdirSync(dir, {recursive: true, mode: 0o700});
		for (const entry of fs.readdirSync(DEFAULT_DIR)) {
			if (entry.startsWith(".") || OWN.has(entry))
				continue;
			const link = path.join(dir, entry);
			const stats = fs.lstatSync(link, {throwIfNoEntry: false});
			if (!stats)
				fs.symlinkSync(path.join(DEFAULT_DIR, entry), link);
			else if (!stats.isSymbolicLink())
				// Such as a settings.json without the user's hooks
				vscode.window.showWarningMessage(`The Claude account "${name}" doesn't share ~/.claude/${entry}, because ${link} isn't a link to it.`);
		}
		if (!fs.existsSync(stateFile(name))) {
			const {hasCompletedOnboarding, mcpServers, projects} = JSON.parse(fs.readFileSync(stateFile(DEFAULT), "utf8"));
			fs.writeFileSync(stateFile(name), JSON.stringify({hasCompletedOnboarding, mcpServers, projects}), {mode: 0o600});
		}
		return dir;
	}

	/**
	 * Let the user choose the account of `folder`, or add one, and offer to
	 * reload the window if that isn't `current`. The sign-in screen of a new
	 * account comes up after the reload.
	 *
	 * @param {string} folder  the window's folder
	 * @param {string} current  the account that the window uses
	 */
	async function choose(folder, current) {
		const {mythos} = readChoices();
		const others = fs.existsSync(OTHERS_DIR) ? fs.readdirSync(OTHERS_DIR).filter((name) => NAME.test(name)) : [];
		const items = [DEFAULT, ...others].map((name) => {
			const email = JSON.parse(fs.readFileSync(stateFile(name), "utf8")).oauthAccount?.emailAddress;
			const facts = [email ?? "not signed in", mythos?.includes(name) && "Mythos", name === current && "this window"];
			return {label: name, name, description: facts.filter(Boolean).join(" · ")};
		});
		const picked = await vscode.window.showQuickPick([...items, {label: "$(add) Add an account…"}], {title: `Claude account for ${folder}`});
		if (!picked)
			return;
		const chosen = picked.name ?? await vscode.window.showInputBox({
			title: "A name for the new Claude account",
			validateInput: (name) => NAME.test(name) ? undefined : "Use only letters, digits, _ and -.",
		});
		if (!chosen)
			return;

		const choices = readChoices();
		choices.projects[folder] = chosen;
		fs.writeFileSync(CHOICES_FILE, JSON.stringify(choices, null, "\t") + "\n");
		if (chosen === current)
			return;
		const reload = "Reload Window";
		const answer = await vscode.window.showInformationMessage(`${folder} uses the Claude account "${chosen}" once the window is reloaded. That stops the background tasks of its chats.`, reload);
		if (answer === reload)
			await vscode.commands.executeCommand("workbench.action.reloadWindow");
	}

	/**
	 * @returns {string | undefined} the model that the settings, which the
	 *   accounts share, have for new chats
	 */
	function savedModel() {
		const file = path.join(DEFAULT_DIR, "settings.json");
		return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).model : undefined;
	}

	try {
		const {mythos, projects} = readChoices();
		const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
		const name = folder ? accountOf(folder, projects) : DEFAULT;
		if (name !== DEFAULT)
			// The extension, and each CLI that it starts, look here
			process.env.CLAUDE_CONFIG_DIR = prepareDir(name);
		if (folder) {
			vscode.commands.registerCommand(COMMAND, () => choose(folder, name));
			const item = vscode.window.createStatusBarItem("pccAccount", vscode.StatusBarAlignment.Right);
			item.name = "Claude account";
			item.text = `$(account) ${name}`;
			item.tooltip = `The Claude account of ${folder}`;
			item.command = COMMAND;
			item.show();
		}
		return {hasMythos: mythos?.includes(name) ?? true, savedModel};
	} catch (error) {
		// VS Code only logs why an extension failed to start. Going on would
		// use an account that the user may not have meant.
		vscode.window.showErrorMessage(`Claude Code didn't start, because its account isn't known. ${error.message}`);
		throw error;
	}
})
