// Run the extension under the Claude account that the user chose for the
// window's folder. patch-claude-code puts this function expression at the
// start of extension.js, and calls it with the extension's VS Code API.
//
// Claude Code keeps everything of its user in one directory, which
// CLAUDE_CONFIG_DIR names. An account here is such a directory:
// - "default" is ~/.claude, with whatever login it has. A window uses it if
//   accounts.json doesn't give its folder an account. If a window has
//   several folders, the first one counts.
// - Any other account NAME is ~/.claude-accounts/NAME. It has a login
//   (.credentials.json) and a .claude.json of its own. Nearly everything
//   else is a link into ~/.claude (see OWN), so the accounts share their
//   settings, hooks, skills and sessions. A session can go on under another
//   account.
//
// Sharing .claude.json as well would be simpler, but Claude Code keeps the
// signed-in account's profile there. When another account's appears in it,
// the extension restarts the window's sessions as soon as they are idle.
//
// ~/.claude/accounts.json has the choices, and can be edited by hand:
//
//	{
//		"mythos": ["default"],
//		"projects": {"/home/me/work": "max", "/home/me/work/kernel": "default"}
//	}
//
// "projects" gives a directory and everything in it an account; the
// innermost directory wins. So "/" is for every folder that isn't in any
// other entry, and also for windows without a folder. "mythos" lists the
// accounts that can use Mythos, and the windows of the others don't offer
// it. If the list is empty, no window offers it; if the key is missing,
// every window does. The file isn't in the projects, because a repository
// that somebody else wrote must not choose the account.
// oxlint-disable-next-line no-unused-expressions -- patch-claude-code calls it
((vscode) => {
	const fs = require("node:fs");
	const os = require("node:os");
	const path = require("node:path");

	const DEFAULT = "default";
	const DEFAULT_DIR = path.join(os.homedir(), ".claude");
	const OTHERS_DIR = path.join(os.homedir(), ".claude-accounts");
	const CHOICES_FILE = path.join(DEFAULT_DIR, "accounts.json");
	const NAME = /^[\w-]+$/;
	const COMMAND = "pcc.chooseAccount";

	// The directory whose entry in "projects" is for every folder that isn't
	// in any other entry
	const ROOT = "/";

	// Labels in the list of accounts. A name can't look like them.
	const ADD = "$(add) Add an account…";
	const SWITCH = "$(arrow-swap) Set all folders using an account to use another…";

	// What an account doesn't share, besides the entries that start with a
	// dot: the backups of its .claude.json, which claude.ai connectors it
	// has yet to sign in to, and the policies of its organization.
	const OWN = new Set(["backups", "mcp-needs-auth-cache.json", "policy-limits.json", "remote-settings.json", "remote-settings-consent.json"]);

	/**
	 * @param {string} name  an account
	 * @returns {string} the path of its .claude.json, which holds its
	 *   profile and what Claude Code knows about each project
	 */
	function stateFile(name) {
		return name === DEFAULT ? path.join(os.homedir(), ".claude.json") : path.join(OTHERS_DIR, name, ".claude.json");
	}

	/**
	 * @param {string} name  an account
	 * @returns {object} the content of its stateFile, or {} if Claude Code
	 *   hasn't run under the account on this machine
	 */
	function readState(name) {
		const file = stateFile(name);
		return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
	}

	/**
	 * Make a change that another window, which starts at the same time, may
	 * have made already.
	 *
	 * @param {string} done  the code of the error that `change` then throws
	 * @param {() => void} change
	 */
	function unlessDone(done, change) {
		try {
			change();
		} catch (error) {
			if (error.code !== done)
				throw error;
		}
	}

	/**
	 * @returns {{mythos?: string[], projects: Record<string, string>}} what
	 *   CHOICES_FILE says, or empty `projects` if it doesn't exist
	 */
	function readChoices() {
		if (!fs.existsSync(CHOICES_FILE))
			return {projects: {}};
		try {
			const {mythos, projects = {}} = JSON.parse(fs.readFileSync(CHOICES_FILE, "utf8"));
			if (mythos !== undefined && !Array.isArray(mythos))
				throw new Error('"mythos" isn\'t a list');
			for (const name of [...mythos ?? [], ...Object.values(projects)]) {
				if (typeof name !== "string" || !NAME.test(name))
					throw new Error(`not a name for an account: ${JSON.stringify(name)}`);
			}
			for (const dir of Object.keys(projects)) {
				// accountOf would never find it
				if (path.resolve(dir) !== dir)
					throw new Error(`not an absolute path, or it ends with a slash: ${JSON.stringify(dir)}`);
			}
			return {mythos, projects};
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
	 * Make the directory of `name`, an account other than DEFAULT, or bring
	 * its links up to date: add those that it lacks, and move what was first
	 * made under this account to DEFAULT_DIR. A new account knows the projects
	 * that the default one trusts.
	 *
	 * @param {string} name
	 * @returns {string} the directory
	 */
	function prepareDir(name) {
		const dir = path.join(OTHERS_DIR, name);
		fs.mkdirSync(dir, {recursive: true, mode: 0o700});
		const stats = (file) => fs.lstatSync(file, {throwIfNoEntry: false});
		for (const entry of new Set([...fs.readdirSync(DEFAULT_DIR), ...fs.readdirSync(dir)])) {
			if (entry.startsWith(".") || OWN.has(entry))
				continue;
			const shared = path.join(DEFAULT_DIR, entry);
			const link = path.join(dir, entry);
			if (!stats(shared) && !stats(link)?.isSymbolicLink())
				unlessDone("ENOENT", () => fs.renameSync(link, shared));
			unlessDone("EEXIST", () => fs.symlinkSync(shared, link));
			if (!stats(link).isSymbolicLink())
				// Such as a settings.json without the user's hooks
				vscode.window.showWarningMessage(`The Claude account "${name}" doesn't share ~/.claude/${entry}, because ${link} isn't a link to it.`);
		}
		const {hasCompletedOnboarding, mcpServers, projects} = readState(DEFAULT);
		const state = JSON.stringify({hasCompletedOnboarding, mcpServers, projects});
		unlessDone("EEXIST", () => fs.writeFileSync(stateFile(name), state, {mode: 0o600, flag: "wx"}));
		return dir;
	}

	/** @param {object} choices  what CHOICES_FILE shall say, as readChoices returns it */
	function writeChoices(choices) {
		fs.writeFileSync(CHOICES_FILE, JSON.stringify(choices, null, "\t") + "\n");
	}

	/**
	 * Let the user pick an account, or add one.
	 *
	 * @param {string} title  says what the account is for
	 * @param {string[]} names  the accounts to offer
	 * @param {string} current  the account that the window uses
	 * @param {string[]} others  labels of what else to offer
	 * @returns {Promise<string | undefined>} the name of the account, or the
	 *   one of `others` that the user picked; undefined if the user gave up
	 */
	async function pick(title, names, current, others) {
		const {mythos = [], projects} = readChoices();
		const items = names.map((name) => {
			const email = readState(name).oauthAccount?.emailAddress;
			const folders = Object.keys(projects).filter((dir) => dir !== ROOT && projects[dir] === name).length;
			const facts = [
				email ?? "not signed in",
				mythos.includes(name) && "Mythos",
				folders > 0 && (folders === 1 ? "1 folder" : `${folders} folders`),
				name === accountOf(ROOT, projects) && "folders without a choice",
				name === current && "this window",
			];
			return {label: name, description: facts.filter(Boolean).join(" · ")};
		});
		const picked = await vscode.window.showQuickPick([...items, ...others.map((label) => ({label}))], {title});
		if (picked?.label !== ADD)
			return picked?.label;
		return vscode.window.showInputBox({
			title: "A name for the new Claude account",
			validateInput: (name) => NAME.test(name) ? undefined : "Use only letters, digits, _ and -.",
		});
	}

	/**
	 * Let the user pick two accounts, and give the second one to every folder
	 * that has the first one.
	 *
	 * @param {string[]} names  all accounts
	 * @param {string} current  the account that the window uses
	 */
	async function switchFolders(names, current) {
		const {projects} = readChoices();
		const used = new Set([accountOf(ROOT, projects), ...Object.values(projects)]);
		const from = await pick("Set all folders using which Claude account?", names.filter((name) => used.has(name)), current, []);
		if (!from)
			return;
		const to = await pick(`Set all folders using "${from}" to use which Claude account?`, names.filter((name) => name !== from), current, [ADD]);
		// The user can type the name of `from` as that of a new account
		if (!to || to === from)
			return;
		const choices = readChoices();
		for (const dir of [...Object.keys(choices.projects), ROOT]) {
			if (accountOf(dir, choices.projects) === from)
				choices.projects[dir] = to;
		}
		writeChoices(choices);
		vscode.window.showInformationMessage(`All folders using the Claude account "${from}" are now set to use "${to}". Each open window that needs a reload for this offers one.`);
	}

	/**
	 * Let the user choose the account of `folder`, or switch all folders of
	 * one account to another. The sign-in screen of a new account comes up
	 * after a window that uses it is reloaded.
	 *
	 * @param {string} folder  the window's folder
	 * @param {string} current  the account that the window uses
	 */
	async function choose(folder, current) {
		const {mythos = [], projects} = readChoices();
		const dirs = fs.existsSync(OTHERS_DIR) ? fs.readdirSync(OTHERS_DIR).filter((name) => NAME.test(name)).toSorted() : [];
		// An account doesn't have a directory yet if no window on this machine
		// has used it.
		const names = [...new Set([DEFAULT, ...dirs, ...mythos, ...Object.values(projects)])];
		const chosen = await pick(`Claude account for ${folder}`, names, current, [ADD, SWITCH]);
		if (chosen === SWITCH) {
			await switchFolders(names, current);
			return;
		}
		if (!chosen)
			return;
		const choices = readChoices();
		choices.projects[folder] = chosen;
		writeChoices(choices);
	}

	/**
	 * The status bar item with the window's account. A click on it lets the
	 * user choose another one. When CHOICES_FILE gives the folder another
	 * account, no matter which window or program wrote that, the item shows
	 * this too, and a message offers to reload the window.
	 */
	class AccountItem {
		/**
		 * @param {string} folder  the window's folder
		 * @param {string} current  the account that the window uses
		 */
		constructor(folder, current) {
			this.folder = folder;
			this.current = current;
			// The account that the folder has in CHOICES_FILE
			this.chosen = current;
			this.item = vscode.window.createStatusBarItem("pccAccount", vscode.StatusBarAlignment.Right);
			this.item.name = "Claude account";
			this.item.command = COMMAND;
			this.render();
			this.item.show();
			vscode.commands.registerCommand(COMMAND, () => this.click());
			fs.watchFile(CHOICES_FILE, {interval: 1000, persistent: false}, () => this.refresh());
			// The file may have changed since the window read it
			this.refresh();
		}

		render() {
			const pending = this.chosen !== this.current;
			this.item.text = `$(account) ${this.current}${pending ? ` → ${this.chosen}` : ""}`;
			this.item.tooltip = pending ? this.pendingMessage() : `The Claude account of ${this.folder}`;
		}

		/** @returns {string} when the window will use the chosen account */
		pendingMessage() {
			return `${this.folder} uses the Claude account "${this.chosen}" once the window is reloaded.`;
		}

		/** Read CHOICES_FILE, and if the folder's account has changed, say so. */
		refresh() {
			let projects;
			try {
				({projects} = readChoices());
			} catch (error) {
				// The user may still be editing the file. If the mistake stays,
				// the next window that starts shows it.
				console.error(error);
				return;
			}
			const account = accountOf(this.folder, projects);
			if (account === this.chosen)
				return;
			this.chosen = account;
			this.render();
			this.offerReload();
		}

		/** Offer to reload the window, if that changes its account. */
		async offerReload() {
			const offered = this.chosen;
			if (offered === this.current)
				return;
			const reload = "Reload Window";
			const answer = await vscode.window.showInformationMessage(`${this.pendingMessage()} That stops the background tasks of its chats.`, reload);
			// VS Code can't take back a message that is out of date
			if (answer === reload && offered === this.chosen)
				await vscode.commands.executeCommand("workbench.action.reloadWindow");
		}

		/** Let the user choose an account. If a reload is pending already, offer it again. */
		async click() {
			const before = this.chosen;
			await choose(this.folder, this.current);
			this.refresh();
			if (this.chosen === before)
				this.offerReload();
		}
	}

	try {
		const {mythos, projects} = readChoices();
		const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
		const name = accountOf(folder ?? ROOT, projects);
		if (name !== DEFAULT)
			// The extension, and each CLI that it starts, look here
			process.env.CLAUDE_CONFIG_DIR = prepareDir(name);
		if (folder)
			new AccountItem(folder, name);
		return {hasMythos: mythos?.includes(name) ?? true};
	} catch (error) {
		// VS Code only logs why an extension failed to start. Going on would
		// use an account that the user may not have meant.
		vscode.window.showErrorMessage(`Claude Code didn't start, because its account couldn't be set up. ${error.message}`);
		throw error;
	}
})
