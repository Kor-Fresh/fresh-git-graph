# Fresh Git Graph

[English](../README.md) · [한국어](README.ko.md) · 简体中文

在 Orca 的 **Git Graph** 中查看当前本地仓库的历史。将指针移到连线或节点上可高亮相应的分支区段。选择提交查看文件差异，右键单击提交或分支打开操作菜单。

![在 Orca 中使用临时示例仓库运行的 Git Graph](images/git-graph-zh-CN.png)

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
- **storage:own** 仅保存语言选项。

## 更新与本地安装

运行 `orca plugin update kor-fresh.fresh-git-graph` 检查更新。从 GitHub 安装时优先选择最新的 `vX.Y.Z` 标签，没有标签时会锁定默认分支的提交。如果显示 `pinned`，请重新运行 `orca plugin install Kor-Fresh/fresh-git-graph` 获取最新版本。如需再次批准，请先检查权限。打开本地 Git 工作区即可查看提交图。

也可以在插件根目录运行以下命令并按相同步骤批准本地安装。更新时会再次复制该目录。

```powershell
orca plugin inspect . --json
orca plugin install . --json
```

## 功能与限制

新提交使用仓库配置的 Git 身份。新提交信息必须以 `feat:: ` 开头。

可以组合文本或哈希值、分支、作者、日期范围（包含首尾日期）和变更文件或文件夹。Git 按分支和路径最多读取 400 个提交，其他筛选条件应用于这些结果。窄屏可用顶部分支按钮打开分支树。悬停或单击可展开子菜单。执行检出、拣选、合并、变基等操作之前，请检查目标、方向和命令。有未提交更改时将阻止大多数操作。提交暂存更改和中止操作有独立检查。

在设置 ⚙ → 语言中选择自动、English、한국어 或 简体中文。默认自动模式优先读取 Orca 语言，其次读取系统语言。未支持的语言回退到英语。重置筛选条件不会改变语言。

仅支持本地工作区。合并差异以第一个父提交为准。每条 Git 命令最多输出 4 MiB。不支持交互式变基和强制推送。GitHub 查询和推送需要已登录的 GitHub CLI。仅允许 Kor-Fresh 账户向唯一的 HTTPS GitHub origin（以 .git 结尾）推送。远程操作需要单独确认。
