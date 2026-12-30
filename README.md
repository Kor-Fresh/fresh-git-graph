# Fresh Git Graph

English · [한국어](docs/README.ko.md) · [简体中文](docs/README.zh-CN.md)

Open **Git Graph** in Orca to explore the active local repository. Hover a line or dot to follow a branch segment. Select a commit to inspect file diffs, or right-click a commit or branch for actions.

![Git Graph running in Orca with a local demo repository](docs/images/git-graph-en.png)

## Resume your view in 0.5.0

Return to Git Graph in the same workspace and repository after switching tabs or restarting Orca. The panel remembers your branch and search filters, selected commit, file, diff layout and scroll positions. It reads the diff from Git again. It never checks out a branch or repeats a Git action during restoration.

Unsubmitted Git input stays in worker memory only. It can return while the worker is running and the repository state is unchanged. Restarting Orca discards it.

## Live changes

Select **Changes** above the graph to see unstaged, staged and untracked files. Select a file to see its diff. A partially staged file appears in both groups and counts once. While visible, the panel checks local Git state every three seconds and on focus. It follows external checkouts, commits and local pushes. To see other people's pushes, run a fetch in your Git client.

In 0.4.0, hover or focus a stack of branch and tag icons to see every name. Long branch names are shortened in menus. Choose a light, dark or system theme in Settings.

## Compare changes

Select a commit, then a file. **Unified view** shows the old and new line numbers together. **Side by side** puts the old file on the left and the new file on the right. Both panes scroll vertically together. Blue marks paired changes, red marks deletions and green marks additions.

Drag the upper divider to resize the panel. **Collapse file list** gives the diff more space. **Expand** fills the panel and **Restore** returns to the previous view. **Auto** uses side by side only when expanded with at least 620 px available for code. Diffs over 12,000 lines (including headers) appear as plain text without line numbers. Each Git command has a 4 MiB output limit.

![Expanded side-by-side diff in a sample repository (Korean UI)](docs/images/diff.png)

## Install and open

Use Orca Desktop 1.4.247 or later with Git on your PATH. Install directly from [GitHub](https://github.com/Kor-Fresh/fresh-git-graph).

```powershell
orca plugin install Kor-Fresh/fresh-git-graph
```

If Orca reports `approval_required`, verify the repository, publisher, version and permissions below. If you trust them, rerun the exact install command Orca prints with `--approve` and its fingerprint. The fingerprint is tied to the files and access being approved. Enable plugins in Settings → Plugins and turn on **Git Graph** if disabled. Select the sidebar icon or run

```powershell
orca plugin open kor-fresh.fresh-git-graph --panel fresh-git-graph --json
```

- **trusted-worker** runs Node and Git with your account’s access. Only open trusted repositories. Git hooks and filters may run.
- **workspace:read** identifies the active workspace and its local path.
- **storage:own** stores the language, automatic update choice and last attempted update SHA.

## Updates and local installation

On the official GitHub install, turning on automatic updates also checks immediately. The plugin attempts each eligible commit automatically once. If an attempt fails, use **Update now** to retry. For a folder install, refresh the source folder first, then run `orca plugin update kor-fresh.fresh-git-graph`.

**Upgrading from 0.1.0 on GitHub?** Run `orca plugin install Kor-Fresh/fresh-git-graph` once to get the updater. From 0.2.0 onward, the plugin compares commit IDs as well as versions. A later commit can be installed even if the version number is unchanged. Leave automatic updates off if you need to keep a specific commit.

Settings → Updates shows the installed and latest versions. Update now checks the official GitHub repository and installs only a verified descendant commit, even for a pinned install. Automatic updates are off by default. When enabled, checks run when the panel opens and every six hours while open. Stable vX.Y.Z tags take priority, otherwise main is used. Local and development installs only check. To refresh a local copy, review your source and run the CLI update below. New permissions require manual approval.

Run `orca plugin update kor-fresh.fresh-git-graph` to check for updates. GitHub installation prefers the latest `vX.Y.Z` tag and otherwise resolves the default branch to a commit. If the result is `pinned`, repeat `orca plugin install Kor-Fresh/fresh-git-graph` to fetch the latest version. Review any new approval request. Open a local Git workspace to see its graph.

For a local installation, run the following from the plugin root and follow the same approval steps. Updates copy the folder again.

```powershell
orca plugin inspect . --json
orca plugin install . --json
```

## Explore and change history

The check badge marks the checked-out local branch. ↑ local only, ↓ upstream only and = shared compare the selected or current branch with its last fetched upstream. Refresh after fetching externally. Missing or inconclusive tracking data is left unmarked.

Combine text or hash, branch, author, inclusive dates and changed file or directory. Git loads up to 400 commits for the branch and path. The remaining filters apply to that set. At narrow widths use the branch selector. Right-click menus open by hover or click. Review the branch, direction and command before confirming checkout, cherry-pick, merge, rebase or other changes. A dirty tree blocks most changes. Staged commits and abort have separate checks.

Settings ⚙ → Language defaults to Auto. Orca’s locale takes priority, followed by the system locale. Unsupported languages fall back to English. Choose English, 한국어, 简体中文 or Auto. Filter reset preserves the choice.

Local workspaces only. Merge diffs use the first parent. Output is limited to 4 MiB per Git command. Commits use the repository’s Git identity. New messages must begin with `feat:: `. Interactive rebase and force push are unavailable. GitHub queries and pushes require authenticated GitHub CLI. Push is restricted to Kor-Fresh and a single HTTPS GitHub origin ending in `.git`. Remote operations require separate confirmation.
