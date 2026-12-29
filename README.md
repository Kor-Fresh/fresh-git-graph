# Fresh Git Graph

English · [한국어](docs/README.ko.md) · [简体中文](docs/README.zh-CN.md)

Open **Git Graph** in Orca to explore the active local repository. Hover a line or dot to follow a branch segment. Select a commit to inspect file diffs, or right-click a commit or branch for actions.

![Git Graph running in Orca with a local demo repository](docs/images/git-graph-en.png)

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
- **storage:own** stores only the language choice.

## Updates and local installation

Run `orca plugin update kor-fresh.fresh-git-graph` to check for updates. GitHub installation prefers the latest `vX.Y.Z` tag and otherwise resolves the default branch to a commit. If the result is `pinned`, repeat `orca plugin install Kor-Fresh/fresh-git-graph` to fetch the latest version. Review any new approval request. Open a local Git workspace to see its graph.

For a local installation, run the following from the plugin root and follow the same approval steps. Updates copy the folder again.

```powershell
orca plugin inspect . --json
orca plugin install . --json
```

## Explore and change history

Combine text or hash, branch, author, inclusive dates and changed file or directory. Git loads up to 400 commits for the branch and path. The remaining filters apply to that set. At narrow widths use the branch selector. Right-click menus open by hover or click. Review the branch, direction and command before confirming checkout, cherry-pick, merge, rebase or other changes. A dirty tree blocks most changes. Staged commits and abort have separate checks.

Settings ⚙ → Language defaults to Auto. Orca’s locale takes priority, followed by the system locale. Unsupported languages fall back to English. Choose English, 한국어, 简体中文 or Auto. Filter reset preserves the choice.

Local workspaces only. Merge diffs use the first parent. Output is limited to 4 MiB per Git command. Commits use the repository’s Git identity. New messages must begin with `feat:: `. Interactive rebase and force push are unavailable. GitHub queries and pushes require authenticated GitHub CLI. Push is restricted to Kor-Fresh and a single HTTPS GitHub origin ending in `.git`. Remote operations require separate confirmation.
