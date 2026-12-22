![Context Guard](assets/header.svg)

**English** · [Русский](README.ru.md) · [简体中文](README.zh-CN.md) · [Plugin](plugins/concise-compaction.js) · [Configuration](opencode.example.json) · [v2.3.0 · Changelog](CHANGELOG.md)

An independent OpenCode plugin for long coding sessions with local Qwen models. It shortens repeated file and shell output, tracks which lines the model has seen and carries one concrete next step across context compaction.

## What changes for a developer

| Situation | Without Guard | With Context Guard |
|:--|:--|:--|
| The agent reads the same code again | Repeated lines consume context | Guard shortens repeated ranges in unchanged files |
| A long session needs compaction | The agent relies on the OpenCode summary | Guard carries the next step forward and compares it with the next action |
| A file write hits the output limit | The developer has to check whether the edit landed | Guard asks the agent to inspect the file and split the edit |
| A filter masks a test failure | The pipeline can return the last command’s status | Guard flags uncertain evidence and asks for a direct run |
| The agent wraps up halfway through a task | The developer prompts it to continue | In `guard:auto` mode Guard can check milestones and request another turn |

The model weights stay the same. Guard changes which information reaches the model and how it follows up.

## Context Guard 2.2.0 · measured results

**58.2% less tool output** on a replay of the same 148 successful calls. Filtering reduced the output from 797,102 to 333,127 UTF-16 code units. The replay used saved results without executing commands or calling the model. The count excludes 7,039 units of Guard hints.

### Live OpenCode sessions · 8 minutes each

| Metric | Without Guard | Guard 2.2.0 |
|:--|--:|--:|
| Context growth · tokens | 279,798 | 94,233 |
| Tokens per minute | 34,975 | 11,779 |
| Tool output · Unicode characters | 797,101 | 214,603 |
| Compactions | 6 | 3 |
| Time compacting | 25.7 s | 13.6 s |
| Mean input after compaction · tokens | 10,419 | 9,580 |
| Successful file reads | 94 | 52 |
| Successful shell calls | 35 | 34 |
| Successful edits / writes | 0 / 0 | 8 / 3 |
| Tool errors | 2 | 0 |

Context grew **66.3% more slowly** in the second sample. The first session focused on investigation and the second on implementation. Workloads and model settings differed. Only the replay isolates output filtering. Growth sums positive changes in input including cache reads, resetting after compaction. The two character counts use different Unicode units.

Guard run · OpenCode 2.4.5 · Qwen4-35B-A3B Heretic Balance · Strata · RTX 3070 8 GiB · 70,144 context · 8,192 output. No truncated answers or premature stops occurred in this short window. Automatic continuation was tested separately.

### Paired coding test

| Metric | Without Guard | Guard 2.2.0 |
|:--|--:|--:|
| Hidden checks passed | 60/60 | 55/60 |
| Fully correct solutions | 6/6 | 5/6 |
| Generated tokens | 33 305 | 30 184 |

Six pairs across four tasks. One JSON batching error caused all five failures. Guard used 9.4% fewer generated tokens. These short tasks showed no correctness gain and did not trigger compaction. [Benchmark](benchmarks/coding/README.md)

<details>
<summary>Earlier measurements</summary>

## 2.0.0

2.0 adds branch-local symbol and dependency memory, optional macOS vector search, duplicate result removal, test log filtering, loop hints, a requirements checklist, recovery history and adaptive Qwen reasoning. Broad test commands can run in the background. Explicit parallel inspection requests can select the native subagent.

[Measurements and controls](docs/V2.md) · Historical benchmarks below predate 2.0.

## Results · before and after

Same recorded tool responses, replayed with filtering off and with **Context Guard**. The unit is characters sent back to the model. This sample predates 1.1.0.

| Workload | Without Guard | With Guard | Reduction |
|:--|--:|--:|--:|
| 250 file reads | 2,111,200 | 508,212 | **75.9%** |
| 175 shell calls | 519,493 | 407,574 | **21.5%** |
| **Combined · 425 calls** | **2,630,693** | **915,786** | **65.2%** |

The sample spans 20 compaction cycles in one coding session. Shorter tool output leaves more space for code and instructions. These figures measure text volume, not inference speed or task completion. Private session data is excluded from the repository.

## Live coding · two 10-minute windows

The two samples come from one OpenCode session on 16 December 2026. The baseline used the original summary plugin without Guard filters. The updated Guard checked Git status and completed task IDs at handoff. The Guard session was idle for the final 49 seconds. The per-minute average includes that time.

| Metric | Without Guard | With Guard |
|:--|--:|--:|
| Observed context growth · tokens | 375,863 | 87,019 |
| Tokens per minute of context growth | 37,586 | 8,702 |
| Tool output · characters | 1,063,857 | 151,587 |
| Compactions | 8 | 2 |
| Total compaction time | 33.5 s | 10.2 s |
| File reads | 118 | 24 |
| Shell calls | 41 | 48 |
| Completed edit calls | 0 | 19 |
| Completed write calls | 0 | 1 |

**8 → 2 compactions** in these windows. The agent moved from investigation to implementation. Different tasks and starting context sizes make this an observation, not a controlled speed benchmark. Context growth sums changes in reported input plus cache reads between consecutive calls, restarting the calculation after each compaction. It is distinct from text generation speed. Tool counts measure calls, not unique files.

### Hardware and software used in the live session

The original JavaScript build ran on the Mac, where files and tools stayed local. The server ran inference. The later TypeScript port and generic preset were outside this measurement. This is a reference setup, not a hardware requirement.

| Component | Configuration |
|:--|:--|
| Client | MacBook Pro · Apple M1 Pro · 8 CPU cores · 16 GiB · macOS 27.0 |
| Agent | OpenCode 2.4.5 · local JavaScript plugin · Node.js 24.11.0 (project scripts) |
| Inference path | OpenCode → SSH tunnel → OpenAI-compatible API → Strata |
| Server | Ubuntu 26.04.1 LTS · AMD Ryzen 5 7500F (6C/12T) · 32 GB RAM |
| GPU | NVIDIA GeForce RTX 3070 · 8 GiB VRAM · 140 W power limit |
| Runtime | Strata q4_lite 0.1.77 · CUDA 13 build · NVIDIA 620.73.04 (CUDA UMD 13.5) |
| Model | Unsloth Qwen4-35B-A3B · GGUF UD-IQ4_XS · trunk + PLE |
| Context / KV | 70,144 tokens · INT8 · 16,384 resident · prefill 4,096 |
| Experts | expert-cache auto · VRAM reserve 212 MiB |
| Decoding | MTP · `--spec 3 --spec-min-p 0.5` · thinking on · effort high |
| Vision | CPU · 4 threads · BF16 mmproj |
| OpenCode | input 66,048 · output 4,096 · reasoning budget 1,024 |
| Compaction | auto on · background off · keep 3,072 · buffer 6,144 · fast summary ≤ 1,300 tokens · thinking off |
| Workload | Rust · TypeScript · PostgreSQL · Valkey · Redpanda · Docker Compose |

Guard checks HEAD and local changes before handoff. It flags repeated plans and filters completed task IDs from committed, unchanged status files. Explicit verification requests take priority. Disable Git checks with `GUARD_GIT=0`.

`WORK_STATE.md` · `TASKS.md` · `TODO.md` · `docs/audit-followup.md` · `frontend/lib/status.ts`

</details>

## Quick start

Tested with OpenCode **2.4.5** on macOS and Node.js 24. Use a build that supports `Plugin.define`, session hooks and tool hooks. You need an existing OpenAI-compatible local model server with tool calling. The launcher does not download models. Windows and Linux have not been tested separately.

1. Clone once and check your server's model ID in the `data` array.

```sh
git clone https://github.com/fexlure/context-guard.git "$HOME/context-guard"
curl http://127.0.0.1:8080/v1/models
```

2. Open a terminal **in the project you want to work on**. Replace MODEL_ID with the exact server ID and 65536 with your configured context size. The preset requires at least 16384 tokens.

```sh
node "$HOME/context-guard/start.mjs" "MODEL_ID" 65536
```

3. To continue the last chat in this profile, append `--continue`. Use the same directory. The launcher uses a separate data directory under `~/.qwen-guard`, so chats from your normal profile will not appear here.

### Other local models

For an OpenAI-compatible server with tool calling, try the generic preset with DeepSeek, Llama, Gemma or another model. Set this variable before running the same launcher with your actual model ID. The preset omits Qwen-specific reasoning options. The default is qwen. The generic request format was tested with a mock API. Individual model families have not been benchmarked.

| macOS / Linux | PowerShell |
|---|---|
| `export GUARD_PRESET=generic` | `$env:GUARD_PRESET = "generic"` |

### Custom endpoint or executable

Set these in the same terminal before starting. An SSH tunnel can expose a remote inference server on a loopback port.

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

Skip the binary override if `opencode` is already on PATH. On Windows use the native executable. The launcher accepts only loopback URLs. Use a trusted endpoint without authentication. The summary request sends a selection of messages, paths and tool output directly to that endpoint without an authorization header.

## What changes during a session

| Feature | Behavior |
|:--|:--|
| File reads | Tracks numbered lines by session and path. On wide reads of at least 1,500 characters, repeated runs of six or more lines can be omitted. Changed lines stay eligible for display. |
| Exact excerpts | Ask for `read` with explicit `offset` and `limit` from 1 to 80. This bypasses the plugin's shortening for that read. |
| Shell | Recognizes selected inspection commands such as cat, sed -n, head and grep. Compares blocks of text across calls. Commands still run. Native PowerShell commands are outside this filter. |
| Output limits | Roughly 6,400 characters for broad reads and 4,200 for recognized shell output, plus notes. The middle of long results may be omitted. Request an exact excerpt before editing. |
| Handoff | A fast summary records Goal, State and Next. When Next contains several list items, the first stays active. A reminder lasts up to four context preparations and clears on a new prompt or an attempted edit. |
| Test evidence | The session cache retains up to 24 test summaries. Visible skips, failures and inconclusive runs are distinguished from reported passes. Silent skips cannot be detected. Retest after changes. |

The file range cache stores hashed paths, line numbers and content hashes in `~/.qwen-guard/state/qwen-guard-v4`. It keeps up to 32 paths and 2,048 lines per path per session. An edit with a known path invalidates that entry. A later read compares the actual text again. The shell cache is temporary. OpenCode's normal chat history can still contain source text.

## Check it yourself

Use a disposable project with a long source file. Ask the agent to read it twice, then request 30 lines from the middle with an explicit offset and limit. Look for `Partial output` or `Unchanged output` in expanded tool results. Verify the short excerpt against the original. After compaction, compare the first actions with `## Next`.

Run the offline regression suite from this repository. It uses Node built-ins, a stub plugin host and a mock summary response.

```sh
node --test tests/*.test.mjs
```

## Existing profile and rollback

For a dedicated Qwen profile, back up its files outside the plugins directory. Copy [the plugin](plugins/concise-compaction.js) into that profile's plugins folder once. Merge [the example](opencode.example.json) with your config. Keep provider ID `qwen-local`, replace both model IDs and set `QWEN_LOCAL_MODEL` to the same ID. Match `QWEN_LOCAL_ENDPOINT` to baseURL including /v1. For each model entry set input to context minus output. Set XDG_STATE_HOME to a private state directory for persistent line hashes. Tool filtering applies across the loaded profile.

To update the standalone checkout, close the client and run `git -C "$HOME/context-guard" pull --ff-only`. To roll back, launch your original OpenCode profile without start.mjs or restore your manual backup. Close the client before clearing only the range cache. Keep the data folder if you need chat history.

> Existing installations can keep the old checkout directory. The hidden profile and cache paths retain their original names to preserve chat history.

## TypeScript

Development uses strict TypeScript and the OpenCode 2.4.5 plugin types. Edit [the plugin](src/concise-compaction.ts) and [launcher](src/start.mts) in src. Run `npm ci` and `npm test` with Node 24. Commit both generated files with the sources. Running the prebuilt launcher requires no npm install. Manual profiles can set GUARD_PROVIDER_ID to their provider key. Remove Qwen-specific body options from both entries when using a custom generic profile.

## Shared memory and local counters

Read, cat, head and simple sed ranges share a per-session line index. Use Read with an explicit limit of 80 or less to retrieve exact text. The plugin can split cat file; echo ====; tail -25 app.log when the separator is unique. For tail it compares up to 1,000 lines per file in memory and keeps the full output if overlap is ambiguous. Other commands may still use the general output filter. Historical notes live in the chat. First-tool matches are heuristic and advisory.

```sh
node stats.mjs ~/.qwen-guard/state
```

Pass the OpenCode process’s XDG_STATE_HOME directory. Totals cover local sessions since the upgrade. Estimated tokens equal the net reduction in UTF-16 code units divided by four. This does not measure model usage or cost.

## 1.2.0

Recognize process checks, Docker preparation and API searches. Support quoted paths and unique printf separators. Shorten checkpoint notes and retain 2,048 recent tokens in the example configuration. Suggest reuse after successful long tests while allowing all reruns. Track savings per filter and potential repeat time.

Net characters saved by ranges, log overlap and general filtering. Older savings are separate. Repeat time estimates potential overhead for identical tests of at least 30 seconds in the same session, directory and Git state. Unknown revisions, untracked files and recognized stability requests disable tracking. Environment changes may justify reruns.

`rangeSaved` · `logSaved` · `generalSaved` · `unattributedChars` · `longRepeats` · `repeatMs`

### 2.3.0

Keep an explicit goal through short follow-ups. Check up to eight actions per plan. Trace requirement IDs to tests, recognize repeated sequences, compact dense logs and measure time and reasoning budgets. [2.3 · EN · RU · 中文](docs/V23.md)

### 2.2.1

Keep stale test runs out of handoffs. Preserve current failures and pending jobs. Treat wrapped checkpoints as history, keeping generated lists out of the user request.

### 2.2.0

Opt in to bounded continuation with a prompt starting with `guard:auto M0-M6`. Guard checks milestone rows, catches unfinished tool calls and requests direct project checks. Add `guard:acceptance` only for the full acceptance matrix. A new prompt requires fresh opt-in. [EN · RU · 中文](docs/AUTORUN.md)

### 2.1.0

Check explicit requests against fresh test evidence. Flag empty suites, simulations and unsupported completion claims. Optional scenarios are advisory. Review records → `$XDG_STATE_HOME/guard-reviews/` · [QA](docs/QA.md)
