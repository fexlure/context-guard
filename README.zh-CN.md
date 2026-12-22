![Context Guard](assets/header.svg)

[English](README.md) · [Русский](README.ru.md) · **简体中文** · [插件源码](plugins/concise-compaction.js) · [配置示例](opencode.example.json) · [v2.3.0 · 更新日志](CHANGELOG.md)

Context Guard 是一款独立开发的 OpenCode 插件，适合使用本地部署的通义千问（Qwen）模型进行长时间编程。它会精简重复的文件内容和终端输出，记录模型已经看过的代码行，并在压缩上下文后提醒模型继续执行下一步。

## 开发流程有什么变化

| 场景 | 未使用 Guard | 使用 Context Guard |
|:--|:--|:--|
| 重复读取同一段代码 | 相同的内容再次占用上下文 | Guard 缩短未修改文件中的重复片段 |
| 长会话需要压缩 | 后续工作依赖 OpenCode 摘要 | Guard 保留下一步计划并对照实际操作 |
| 写入文件时达到输出上限 | 开发者需要检查修改是否生效 | Guard 提醒模型先核实文件，再拆分修改 |
| 过滤命令掩盖测试失败 | 退出码可能仅来自最后一条命令 | Guard 标记证据不足，并要求单独运行测试 |
| 任务中途结束 | 开发者需要再次提示继续 | 在 `guard:auto` 模式下，Guard 可核对阶段并请求继续 |

模型权重保持不变。Guard 调整传递给模型的信息以及后续工作流程。

## Context Guard 2.2.0 · 实测结果

对同一批 148 次成功调用的结果进行回放，**工具输出减少了 58.2%**，从 797,102 降至 333,127 个 UTF-16 代码单元。回放使用已保存的结果，不执行命令，也不调用模型。另有 7,039 个代码单元的 Guard 提示未计入工具输出。

### OpenCode 实际开发 · 每组 8 分钟

| 指标 | 未使用 Guard | Guard 2.2.0 |
|:--|--:|--:|
| 上下文增长量 · 词元 | 279,798 | 94,233 |
| 每分钟增长词元数 | 34,975 | 11,779 |
| 工具输出 · Unicode 字符 | 797,101 | 214,603 |
| 压缩次数 | 6 | 3 |
| 压缩耗时 | 25.7 秒 | 13.6 秒 |
| 压缩后平均输入词元数 | 10,419 | 9,580 |
| 成功读取文件次数 | 94 | 52 |
| 成功执行终端命令次数 | 35 | 34 |
| 成功编辑 / 写入次数 | 0 / 0 | 8 / 3 |
| 工具错误次数 | 2 | 0 |

第二组的上下文增长速度**降低了 66.3%**。第一组侧重项目调研，第二组侧重编码。任务和模型设置不同，只有同一批数据的回放能单独衡量过滤效果。增长量为输入词元数（含缓存读取）的正增量之和，每次压缩后重新计数。两种 Unicode 计数方式导致一个字符的差异。

使用 Guard 的配置 · OpenCode 2.4.5 · Qwen4-35B-A3B Heretic Balance · Strata · RTX 3070 8 GiB · 上下文 70,144 · 输出上限 8,192。观察期间没有输出截断或提前停止。自动续跑已单独测试。

### 配对编程测试

| 指标 | 未使用 Guard | Guard 2.2.0 |
|:--|--:|--:|
| 通过的隐藏测试 | 60/60 | 55/60 |
| 完全正确的解答 | 6/6 | 5/6 |
| 生成词元数 | 33 305 | 30 184 |

四项任务共六组配对。五项失败均来自同一处 JSON 大小计算错误。使用 Guard 时生成的词元减少了 9.4%。短任务未显示正确率提升，也未触发上下文压缩。 [Benchmark](benchmarks/coding/README.md)

<details>
<summary>历史数据</summary>

## 2.0.0

2.0 增加分支级符号和依赖记忆、可选的 macOS 语义检索、重复内容和测试日志压缩、循环提示、需求核对、修复历史以及动态推理预算。常见测试可在后台运行。明确要求并行检查时可选用原生子代理。

[测量和配置](docs/V2.md) · 下方历史数据来自旧版本。

## 效果对比

我们用同一批已记录的工具返回结果进行回放，比较未启用过滤和启用 **Context Guard** 时发送给模型的字符数。 该测量早于 1.1.0 版本。

| 工作负载 | 未启用 Guard | 启用 Guard | 减少比例 |
|:--|--:|--:|--:|
| 读取文件 250 次 | 2,111,200 | 508,212 | **75.9%** |
| 执行终端命令 175 次 | 519,493 | 407,574 | **21.5%** |
| **合计 425 次调用** | **2,630,693** | **915,786** | **65.2%** |

样本来自同一次编程会话，涵盖 20 个上下文压缩周期。精简工具输出可以为代码和指令留出更多上下文空间。上述数据只反映文本量的变化，无法据此推断模型推理速度或任务完成时间。仓库中未包含私人会话记录。

## 实际开发 · 两个 10 分钟时段

两个样本来自 2026 年 12 月 16 日的同一次 OpenCode 会话。第一阶段使用原有摘要插件，未启用 Guard 过滤。第二阶段启用了更新后的 Guard，在交接时核对 Git 状态和已完成任务的 ID。启用 Guard 的会话在最后 49 秒处于空闲状态。每分钟平均增量包含这段时间。

| 指标 | 未启用 Guard | 启用 Guard |
|:--|--:|--:|
| 观测到的上下文增量 · token | 375,863 | 87,019 |
| 每分钟上下文增量 · token | 37,586 | 8,702 |
| 工具输出 · 字符 | 1,063,857 | 151,587 |
| 压缩次数 | 8 | 2 |
| 压缩总耗时 | 33.5 秒 | 10.2 秒 |
| 文件读取次数 | 118 | 24 |
| 终端命令次数 | 41 | 48 |
| 已完成的 edit 调用 | 0 | 19 |
| 已完成的 write 调用 | 0 | 1 |

所选时段内，**压缩次数从 8 次降至 2 次**。代理从分析阶段进入了实现阶段。任务和初始上下文占用不同，因此不能将全部变化归因于插件。上下文增量按相邻请求的输入 token 与缓存读取 token 之和的变化累计，每次压缩后重新计数。该指标不代表生成速度。工具调用次数与不同文件的数量也不等同。

### 实测硬件和软件环境

Mac 运行原始 JavaScript 插件并负责项目文件和工具操作，服务器负责模型推理。测量时尚未迁移至 TypeScript 或引入 generic 模式。此配置仅供参考，并非最低硬件要求。

| 组件 | 配置 |
|:--|:--|
| 客户端 | MacBook Pro · Apple M1 Pro · 8 CPU cores · 16 GiB · macOS 27.0 |
| 编程代理 | OpenCode 2.4.5 · local JavaScript plugin · Node.js 24.11.0 (project scripts) |
| 请求路径 | OpenCode → SSH tunnel → OpenAI-compatible API → Strata |
| 推理服务器 | Ubuntu 26.04.1 LTS · AMD Ryzen 5 7500F (6C/12T) · 32 GB RAM |
| 显卡 | NVIDIA GeForce RTX 3070 · 8 GiB VRAM · 140 W power limit |
| 推理引擎与驱动 | Strata q4_lite 0.1.77 · CUDA 13 build · NVIDIA 620.73.04 (CUDA UMD 13.5) |
| 模型 | Unsloth Qwen4-35B-A3B · GGUF UD-IQ4_XS · trunk + PLE |
| 上下文与 KV 缓存 | 70,144 tokens · INT8 · 16,384 resident · prefill 4,096 |
| 专家缓存 | expert-cache auto · VRAM reserve 212 MiB |
| 解码 | MTP · `--spec 3 --spec-min-p 0.5` · thinking on · effort high |
| 视觉编码 | CPU · 4 threads · BF16 mmproj |
| OpenCode | input 66,048 · output 4,096 · reasoning budget 1,024 |
| 自动压缩 | auto on · background off · keep 3,072 · buffer 6,144 · fast summary ≤ 1,300 tokens · thinking off |
| 开发任务 | Rust · TypeScript · PostgreSQL · Valkey · Redpanda · Docker Compose |

交接前，Guard 会核对 HEAD 和本地变更，标记重复计划，并按任务 ID 过滤已在提交后未改动的文件中标为完成的任务。用户明确要求复查时优先复查。设置 `GUARD_GIT=0` 可关闭 Git 核对。

`WORK_STATE.md` · `TASKS.md` · `TODO.md` · `docs/audit-followup.md` · `frontend/lib/status.ts`

</details>

## 快速开始

已在 macOS、OpenCode **2.4.5** 和 Node.js 24 环境中测试。OpenCode 需要支持 `Plugin.define`、会话钩子和工具钩子。请先启动支持工具调用且兼容 OpenAI API 的本地模型服务。启动脚本不会下载模型。Windows 和 Linux 尚未单独测试。

1. 克隆仓库，然后在接口返回的 `data` 数组中找到模型的准确 `id`。

```sh
git clone https://github.com/fexlure/context-guard.git "$HOME/context-guard"
curl http://127.0.0.1:8080/v1/models
```

2. **在要开发的项目目录中**打开终端。将 MODEL_ID 替换为上一步获取的模型 ID，将 65536 替换为推理引擎实际配置的上下文窗口大小。此预设要求窗口至少为 16,384 个 token。

```sh
node "$HOME/context-guard/start.mjs" "MODEL_ID" 65536
```

3. 要继续使用此配置下的上一次会话，请在同一项目目录中运行上述命令，并在末尾加上 `--continue`。启动脚本将数据单独保存在 `~/.qwen-guard` 中，因此这里不会显示原有 OpenCode 配置下的会话。

### 其他本地模型

如果服务兼容 OpenAI API 且支持工具调用，可为 DeepSeek、Llama、Gemma 等模型尝试 generic 模式。先设置以下变量，再使用实际模型 ID 运行相同的启动命令。此模式会省略 Qwen 专用推理参数，默认模式为 qwen。请求格式已通过模拟 API 验证，尚未逐一测试这些模型系列。

| macOS / Linux | PowerShell |
|---|---|
| `export GUARD_PRESET=generic` | `$env:GUARD_PRESET = "generic"` |

### 自定义服务地址或可执行文件路径

启动前，在同一个终端中设置以下环境变量。如果推理服务运行在另一台计算机上，可以通过 SSH 隧道将它映射到本机端口。

**macOS / Linux**

```bash
export QWEN_LOCAL_ENDPOINT="http://127.0.0.1:18080/v1"
export OPENCODE_BIN="$HOME/.local/bin/opencode"
```

**Windows PowerShell**

```powershell
$env:QWEN_LOCAL_ENDPOINT = "http://127.0.0.1:18080/v1"
$env:OPENCODE_BIN = "C:\Tools\opencode.exe"
```

如果已能通过 PATH 找到 `opencode`，可以跳过 OPENCODE_BIN 设置。Windows 用户请使用原生 .exe 文件。启动脚本只接受本机回环地址。请使用可信且无需身份验证的服务。快速压缩会将选定的消息、文件路径和工具输出片段直接发送到该地址，请求中不包含授权标头。

## 插件如何工作

| 功能 | 行为 |
|:--|:--|
| 文件读取 | 按会话和文件路径记录带行号的内容。大段读取结果达到 1,500 个字符时，插件可能省略连续 6 行及以上的重复内容。再次读取时会重新比较有改动的行。 |
| 精确读取 | 如需完整查看某段代码，请让模型调用 `read`，明确指定 `offset` 并将 `limit` 设为 1 至 80 行。插件会保留此次读取的完整结果。 |
| 终端命令 | 识别 cat、sed -n、head、grep 等部分查看命令，比较多次调用返回的文本块。命令仍会执行。此过滤器不处理 PowerShell 原生命令。 |
| 输出长度 | 大段文件读取约保留 6,400 个字符，已识别的终端输出约保留 4,200 个字符，另加提示信息。较长结果的中间部分可能会被省略。编辑前请精确读取目标片段。 |
| 压缩后继续任务 | 快速摘要记录目标（Goal）、状态（State）和下一步（Next）。如果 Next 下列出多个条目，只保留第一项作为当前步骤。插件最多在接下来的四次上下文准备过程中提醒模型。收到新提示或尝试编辑时会清除提醒。 |
| 测试记录 | 会话缓存最多保留 24 条测试摘要，区分明确跳过、失败、结果不明和报告通过。无法识别没有任何提示的跳过。修改代码后仍需重新测试。 |

文件缓存位于 `~/.qwen-guard/state/qwen-guard-v4`，保存路径哈希、行号和内容哈希。每个会话最多记录 32 个路径，每个路径最多记录 2,048 行。编辑时如果已知文件路径，插件会清除该文件的缓存条目。下次读取时会再次核对实际文本。终端输出缓存只保存在内存中。OpenCode 的常规聊天记录仍可能包含源代码。

## 如何验证

在临时测试项目中，选择一个较长的源文件。让模型连续读取两次，再明确指定偏移量和行数，读取中间的 30 行。展开工具结果，查看是否出现 `Partial output` 或 `Unchanged output`。将精确读取的内容与原文件对照。压缩完成后，检查模型的前几个操作是否符合摘要中的 `## Next`。

在仓库根目录运行以下离线回归测试。测试使用 Node.js 内置模块、模拟插件宿主和模拟摘要响应，无需加载模型。

```sh
node --test tests/*.test.mjs
```

## 使用现有配置与回退

建议为 Qwen 使用独立配置。先将原文件备份到 plugins 目录之外，再将[插件](plugins/concise-compaction.js)复制到该配置的 plugins 目录，确保只加载一份。参照[配置示例](opencode.example.json)合并设置。保留提供商 ID `qwen-local`，替换两处 modelID，并将 `QWEN_LOCAL_MODEL` 设为相同的模型 ID。`QWEN_LOCAL_ENDPOINT` 应与 baseURL 一致，包含末尾的 /v1。每个模型条目的 input 值应等于 context 减去 output。若要持久保存行哈希，请将 XDG_STATE_HOME 指向个人专用状态目录。工具过滤对加载该插件的整个配置生效。

如果使用独立启动脚本，更新前请关闭客户端，再运行 `git -C "$HOME/context-guard" pull --ff-only`。如需回退，请跳过 start.mjs，直接使用原来的 OpenCode 配置启动，或恢复手动安装前的备份。如需重置读取记录，请先关闭客户端，仅清理文件行缓存目录。请保留 data 目录中的会话历史。

> 已有安装可继续使用原来的项目目录。隐藏的配置和缓存目录保留原名，以便继续访问聊天记录。

## TypeScript

[插件](src/concise-compaction.ts)和[启动脚本](src/start.mts)使用严格模式的 TypeScript 和 OpenCode 2.4.5 类型。开发时请在 Node 24 下执行 `npm ci` 和 `npm test`，提交源码及两个生成文件。直接运行预构建脚本无需安装 npm 依赖。手动配置时可以用 GUARD_PROVIDER_ID 指定提供商键名。使用 generic 时，还需从两个模型条目的 body 中移除 Qwen 专用参数。

## 共享记忆与本地统计

Read、cat、head 和简单 sed 范围共享会话行索引。需要原文时将 Read 的 limit 显式设为 80 或更小。若分隔符唯一，可分段处理 cat file; echo ====; tail -25 app.log。tail 在内存中按文件比较最多 1,000 行，重叠不明确时保留完整输出。其他命令仍可能使用通用过滤器。历史结论保存在聊天中。首个工具与计划的匹配为启发式提示。

```sh
node stats.mjs ~/.qwen-guard/state
```

传入 OpenCode 的 XDG_STATE_HOME 路径。统计汇总更新后的本地会话。节省的 token 按过滤前后 UTF-16 长度差除以四估算，不代表实际用量或费用。

## 1.2.0

识别进程检查、Docker 准备和 API 查找步骤。支持带引号的路径和唯一的 printf 分隔符。缩短摘要，示例配置保留最近 2,048 个令牌。长测试通过后提示复用结果，始终允许重跑。按过滤器统计节省量并记录可能的重复耗时。

按行范围、日志重叠和通用过滤统计节省的字符，历史数据单列。相同会话、目录和 Git 状态下至少 30 秒的相同测试计入可能的重复耗时。版本未知、有未跟踪文件或识别到稳定性要求时不计。环境变化可能需要重跑。

`rangeSaved` · `logSaved` · `generalSaved` · `unattributedChars` · `longRepeats` · `repeatMs`

### 2.3.0

简短的「继续」保留当前目标。最多核对八步操作，关联需求与测试，识别循环，压缩日志并统计耗时及推理预算。 [2.3 · EN · RU · 中文](docs/V23.md)

### 2.2.1

过期测试记录合并为一行，保留当前失败和后台任务。历史摘要不再被当作用户请求。

### 2.2.0

以 `guard:auto M0-M6` 开始请求可启用有限自动续跑。Guard 核对阶段、识别中断的工具调用并要求单独执行项目检查。仅在需要完整验收矩阵时添加 `guard:acceptance`。新请求需重新启用。 [EN · RU · 中文](docs/AUTORUN.md)

### 2.1.0

将明确需求与最新测试结果对照，标记空测试集、模拟客户端及缺乏依据的完成声明。 额外场景仅供参考。本地报告 → `$XDG_STATE_HOME/guard-reviews/` · [QA](docs/QA.md)
