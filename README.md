![Context Guard](assets/header.svg)

**English** · [Русский](README.ru.md) · [简体中文](README.zh-CN.md) · [Plugin](plugins/concise-compaction.js) · [Configuration](opencode.example.json)

An independent OpenCode plugin for long coding sessions with local Qwen models. It shortens repeated file and shell output, tracks which lines the model has seen and carries one concrete next step across context compaction.

## Results · before and after

Same recorded tool responses, replayed with filtering off and with **Guard v4**. The unit is characters sent back to the model.

| Workload | Before | After | Reduction |
|:--|--:|--:|--:|
| 250 file reads | 2,111,200 | 508,212 | **75.9%** |
| 175 shell calls | 519,493 | 407,574 | **21.5%** |
| **Combined · 425 calls** | **2,630,693** | **915,786** | **65.2%** |

The sample spans 20 compaction cycles in one coding session. Shorter tool output leaves more space for code and instructions. These figures measure text volume, not inference speed or task completion. Private session data is excluded from the repository.

## Live coding · three 10-minute windows

One OpenCode conversation on 16 December 2026. **Before** used the original summary plugin. **V1** added output filtering and loop reminders. **V2** included per-file line hashes, recent test results and a guided next step after compaction. These are comparison labels, not release numbers.

| Metric | Before | V1 | V2 |
|:--|--:|--:|--:|
| Time window · UTC+3 | 20:09–20:19 | 20:35:30–20:45:30 | 20:57–21:07 |
| Observed context growth · tokens | 375,863 | 150,877 | 89,759 |
| Tokens per minute of context growth | 37,586 | 15,088 | 8,976 |
| Tool output · characters | 1,063,857 | 397,502 | 147,326 |
| Compactions | 8 | 3 | 2 |
| Total compaction time | 33.5 s | 15.0 s | 9.8 s |
| File reads | 118 | 22 | 17 |
| Shell calls | 41 | 74 | 60 |
| Completed edit calls | 0 | 5 | 28 |
| Completed write calls | 0 | 1 | 2 |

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

<details>
<summary>Live session observations · earlier v1 and v2 builds</summary>

| Two five-minute windows in the same chat | Before (v1) | After (v2) |
|:--|--:|--:|
| Observed context growth between resets, tokens | 124,560 | 67,387 |
| Tool output, characters | 344,262 | 213,138 |
| Completed tool calls | 73 | 46 |
| Compactions | 2 | 2 |
| Total time spent compacting | 9.94 s | 9.76 s |

The tasks and tool counts differed. These observations cannot establish a speedup or fewer compactions. The current plugin has also been tested with synthetic inputs and a local mock API.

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
| Test evidence | Keeps up to four recognized Cargo package test reports in memory for the next handoff. Historical results never replace a fresh test. |

The file range cache stores hashed paths, line numbers and content hashes in `~/.qwen-guard/state/qwen-guard-v4`. It keeps up to 32 paths and 2,048 lines per path per session. An edit with a known path invalidates that entry. A later read compares the actual text again. The shell cache is temporary. OpenCode's normal chat history can still contain source text.

## Check it yourself

Use a disposable project with a long source file. Ask the agent to read it twice, then request 30 lines from the middle with an explicit offset and limit. Look for `Partial output` or `Unchanged output` in expanded tool results. Verify the short excerpt against the original. After compaction, compare the first actions with `## Next`.

Run the offline regression suite from this repository. It uses Node built-ins, a stub plugin host and a mock summary response.

```sh
node --test tests/ranges.test.mjs tests/handoff.test.mjs
```

## Existing profile and rollback

For a dedicated Qwen profile, back up its files outside the plugins directory. Copy [the plugin](plugins/concise-compaction.js) into that profile's plugins folder once. Merge [the example](opencode.example.json) with your config. Keep provider ID `qwen-local`, replace both model IDs and set `QWEN_LOCAL_MODEL` to the same ID. Match `QWEN_LOCAL_ENDPOINT` to baseURL including /v1. For each model entry set input to context minus output. Set XDG_STATE_HOME to a private state directory for persistent line hashes. Tool filtering applies across the loaded profile.

To update the standalone checkout, close the client and run `git -C "$HOME/context-guard" pull --ff-only`. To roll back, launch your original OpenCode profile without start.mjs or restore your manual backup. Close the client before clearing only the range cache. Keep the data folder if you need chat history.

> Existing installations can keep the old checkout directory. The hidden profile and cache paths retain their original names to preserve chat history.

## TypeScript

Development uses strict TypeScript and the OpenCode 2.4.5 plugin types. Edit [the plugin](src/concise-compaction.ts) and [launcher](src/start.mts) in src. Run `npm ci` and `npm test` with Node 24. Commit both generated files with the sources. Running the prebuilt launcher requires no npm install. Manual profiles can set GUARD_PROVIDER_ID to their provider key. Remove Qwen-specific body options from both entries when using a custom generic profile.
