# Fresh Git Graph

[English](../README.md) · [한국어](README.ko.md) · 简体中文

在 Orca 的 **Git Graph** 中查看当前本地仓库的历史。将指针移到连线或节点上可高亮相应的分支区段。选择提交查看文件差异，右键单击提交或分支打开操作菜单。

![在 Orca 中使用临时示例仓库运行的 Git Graph](images/git-graph-zh-CN.png)

## 在 0.3.0 中比较更改

选择提交后再选择文件。**统一视图**同时显示更改前后的行号。**并排比较**在左侧显示旧代码，右侧显示新代码，两侧同步垂直滚动。蓝色表示配对的修改，红色表示删除，绿色表示新增。

拖动上边框可调整面板高度。**折叠文件列表**可为代码腾出空间，点击**放大**可占满整个面板，点击**还原**可返回之前的视图。**自动**模式仅在放大且代码区域宽度至少为 620 像素时并排显示。超过 12,000 行（含文件头和区块头）的差异以纯文本显示，无行号。每条 Git 命令的输出上限为 4 MiB。

![示例仓库中放大的并排比较（韩语界面）](images/diff.png)

## 安装与打开

需要 Orca 桌面版 1.4.247 或更高版本，并确保 Git 位于 PATH 中。可以直接从 [GitHub 仓库](https://github.com/Kor-Fresh/fresh-git-graph)安装。

```powershell
orca plugin install Kor-Fresh/fresh-git-graph
```

若返回 `approval_required`，请核对仓库、发布者、版本及下列权限。确认可信后，重新运行 Orca 输出的包含 `--approve` 和指纹的完整安装命令。指纹与所批准的文件和权限绑定。在设置 → 插件中启用插件功能和 **Git Graph**。单击侧边栏图标，或运行以下命令。

```powershell
orca plugin open kor-fresh.fresh-git-graph --panel fresh-git-graph --json
```

- **trusted-worker** 以当前用户权限运行 Node 和 Git。Git 钩子和过滤器可能运行，请仅打开可信仓库。
- **workspace:read** 用于识别当前工作区及其本地路径。
- **storage:own** 保存语言、自动更新选项及上次尝试安装的 SHA。

## 更新与本地安装

从官方 GitHub 仓库安装后，开启自动更新时也会立即检查。每个符合条件的提交仅自动尝试安装一次。失败后可点击**立即更新**重试。若从本地文件夹安装，请先更新源文件夹，再运行 `orca plugin update kor-fresh.fresh-git-graph`。

**从 GitHub 安装了 0.1.0？** 请再次运行 `orca plugin install Kor-Fresh/fresh-git-graph` 获取更新功能。从 0.2.0 起，插件会同时比较版本和提交 ID，即使版本号相同也能安装后续提交。如需固定某个提交，请保持自动更新关闭。

在设置 → 更新中查看当前版本和最新版本。立即更新仅从官方 GitHub 安装当前提交的后继版本，包括已锁定的安装。自动更新默认关闭。开启后，打开面板时及面板打开期间每六小时检查一次。优先使用稳定版 vX.Y.Z 标签，否则使用 main。本地及开发安装仅检查。确认本地源目录后可用下方 CLI 更新。新增权限需手动批准。

运行 `orca plugin update kor-fresh.fresh-git-graph` 检查更新。从 GitHub 安装时优先选择最新的 `vX.Y.Z` 标签，没有标签时会锁定默认分支的提交。如果显示 `pinned`，请重新运行 `orca plugin install Kor-Fresh/fresh-git-graph` 获取最新版本。如需再次批准，请先检查权限。打开本地 Git 工作区即可查看提交图。

也可以在插件根目录运行以下命令并按相同步骤批准本地安装。更新时会再次复制该目录。

```powershell
orca plugin inspect . --json
orca plugin install . --json
```

## 功能与限制

勾选徽章表示当前检出的本地分支。↑ 仅本地、↓ 仅远程、= 双方共有，依据所选或当前分支与上次获取的上游跟踪分支比较。在外部执行 fetch 后刷新。没有跟踪或无法确定时不显示标记。

新提交使用仓库配置的 Git 身份。新提交信息必须以 `feat:: ` 开头。

可以组合文本或哈希值、分支、作者、日期范围（包含首尾日期）和变更文件或文件夹。Git 按分支和路径最多读取 400 个提交，其他筛选条件应用于这些结果。窄屏可用顶部分支按钮打开分支树。悬停或单击可展开子菜单。执行检出、拣选、合并、变基等操作之前，请检查目标、方向和命令。有未提交更改时将阻止大多数操作。提交暂存更改和中止操作有独立检查。

在设置 ⚙ → 语言中选择自动、English、한국어 或 简体中文。默认自动模式优先读取 Orca 语言，其次读取系统语言。未支持的语言回退到英语。重置筛选条件不会改变语言。

仅支持本地工作区。合并差异以第一个父提交为准。每条 Git 命令最多输出 4 MiB。不支持交互式变基和强制推送。GitHub 查询和推送需要已登录的 GitHub CLI。仅允许 Kor-Fresh 账户向唯一的 HTTPS GitHub origin（以 .git 结尾）推送。远程操作需要单独确认。
