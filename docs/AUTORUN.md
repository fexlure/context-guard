# Context Guard 2.3 · OpenCode 2.4.5

## English

Start a Build prompt with `guard:auto M1-M6 Continue implementation and verify each milestone.` Use `guard:acceptance` in the same prompt only when the whole matrix is in scope. Use a short, explicit goal. The plugin retains up to 2,000 characters in memory through compaction. Use [follow-up controls](V23.md) within a session. Restarting requires fresh opt-in. Set `GUARD_AUTORUN=0` before launch to disable it.

The idle hook can request up to 12 follow-ups. It stops on unchanged progress, a recognized blocker (`GUARD:BLOCKED`), a final question or an interruption. It waits during background work. It does not grant tool permissions. It asks for smaller edits after incomplete tool input. It never directly executes the truncated call. A follow-up costs model tokens.

## Русский

Пример запроса в режиме Build

```text
guard:auto M1-M6 Продолжай разработку с текущего этапа. Сверяй результаты с планом, запускай проверки отдельно. При реальном препятствии напиши GUARD:BLOCKED и причину.
```

Можно начать с «Продолжай без остановок M1–M6». Для полной матрицы добавьте в запрос `guard:acceptance`. Цель хранится в памяти до 2 000 символов и переживает сжатие. В одной сессии используйте [управление задачей](V23.md). После перезапуска включите режим заново. Для отключения задайте `GUARD_AUTORUN=0`.

Лимит составляет 12 продолжений. При повторе без прогресса, распознанном блокере, вопросе в конце ответа или прерывании Guard останавливается. Фоновые задачи ждут завершения. Сохраняются штатные разрешения OpenCode. Оборванную запись Guard просит проверить и разделить на небольшие правки. Каждый новый ход расходует токены.

## 简体中文

在 Build 模式下输入 `guard:auto M1-M6 继续当前开发，逐项验证。` 仅当整个验收表都在范围内时，才添加 `guard:acceptance`。目标在压缩期间保留在内存中，最多 2,000 个字符。同一会话可[继续或暂停](V23.md)，重启后需要重新启用。设置 `GUARD_AUTORUN=0` 可禁用。

最多自动继续 12 次。进度不变、遇到明确阻碍（`GUARD:BLOCKED`）、末尾提问或手动中断时停止。后台任务运行时等待。保留 OpenCode 权限。工具输入被截断时，要求模型核实并拆分编辑。每次继续都消耗模型令牌。

## File conventions / Формат файлов / 文件格式

| File | Columns / Столбцы / 列 |
|---|---|
| WORK_STATE.md | M1, …, todo / doing / verified / external |
| docs/ACCEPTANCE.md or ACCEPTANCE.md | ID, description, todo / doing / verified, … |
| AGENTS.md or scripts/check.sh | cargo fmt, cargo clippy, cargo test, npm run lint, npm run format:check, npm run test |

The limited parser reads literal commands and Markdown tables up to 512,000 bytes per file. npm scripts must exist in the root package. Only direct foreground checks in the project root count towards the requested checks. Tool edits reset these checks except for status files. Shell edits may escape detection. These are reminders, not CI or independent proof of completion. Review the local report under `$XDG_STATE_HOME/guard-reviews/`. Missing or unrecognized rows do not authorize new tasks.

## Output limit experiment

One deterministic request per cell on local Strata. The prompt asked for an array of consecutive integers. Validation parsed the JSON and compared every value. Times are wall-clock seconds.

| Integers | 4,096 tokens | 8,192 tokens |
|---|---|---|
| 1–1,300 | truncated · 28.06 s | exact · 5,797 tokens · 39.47 s |
| 1–1,800 | truncated · 27.92 s | stopped · 8,103 tokens · failed validation · 56.46 s |

The example reserves 8,192 of 70,144 tokens for output, leaving 61,952 for input before other buffers. Summary limits remain unchanged. This test measures one output format, not coding performance.
