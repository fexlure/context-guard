# Changelog

Releases follow [Semantic Versioning](https://semver.org/). Git tags use
`vMAJOR.MINOR.PATCH`. The package version, lockfile and release heading must agree.
Earlier snapshots were unversioned.

## [2.3.0] — 2026-12-22

- Keep an explicit goal through short follow-ups. Check up to eight actions per plan. Trace requirement IDs to tests, recognize repeated sequences, compact dense logs and measure time and reasoning budgets.
- Короткое «продолжай» сохраняет активную цель. Guard сверяет план с восемью действиями, связывает требования с тестами, замечает циклы, сокращает логи и измеряет время и бюджеты рассуждений.
- 简短的「继续」保留当前目标。最多核对八步操作，关联需求与测试，识别循环，压缩日志并统计耗时及推理预算。

## [2.2.1] — 2026-12-21

- Keep stale test runs out of handoffs. Preserve current failures and pending jobs. Treat wrapped checkpoints as history, keeping generated lists out of the user request.
- Устаревшие тесты сводятся к одной строке. Текущие ошибки и фоновые проверки остаются видны. Предыдущее резюме больше не попадает в запрос пользователя.
- 过期测试记录合并为一行，保留当前失败和后台任务。历史摘要不再被当作用户请求。

## [2.2.0] — 2026-12-21

- Opt in to bounded continuation with a prompt starting with `guard:auto M0-M6`. Guard checks milestone rows, catches unfinished tool calls and requests direct project checks. Add `guard:acceptance` only for the full acceptance matrix. A new prompt requires fresh opt-in.
- Для ограниченного автопродолжения начните запрос с `guard:auto M0-M6`. Guard сверяет этапы, распознаёт оборванные вызовы и просит запустить проверки отдельно. Добавьте `guard:acceptance` только для всей матрицы приёмки. Новый запрос требует повторного включения.
- 以 `guard:auto M0-M6` 开始请求可启用有限自动续跑。Guard 核对阶段、识别中断的工具调用并要求单独执行项目检查。仅在需要完整验收矩阵时添加 `guard:acceptance`。新请求需重新启用。
- Set the example primary output ceiling to 8,192. Adjust thinking after incomplete inputs, match multiple plan targets and retain evidence across status-only edits.

## [2.1.0] — 2026-12-21

- Check explicit requests against fresh test evidence. Flag empty suites, simulations and unsupported completion claims.
- Сверка требований со свежими результатами тестов. Guard отмечает пустые наборы тестов, имитации и неподтверждённые заявления.
- 将明确需求与最新测试结果对照，标记空测试集、模拟客户端及缺乏依据的完成声明。

## [2.0.2] — 2026-12-21

- Keep the latest user request in compacted history. Separate requirement IDs from common protocols and version strings.
- Сохраняем последний запрос пользователя при сжатии. Убрали ложные номера задач из названий протоколов и версий.
- 压缩时保留用户的最新请求，减少将协议名称和版本号误识别为任务编号的情况。

## [2.0.1] — 2026-12-21

- Recover scoped test evidence from retained messages. Stabilize old WebFetch excerpts and preserve TypeScript diagnostics. Allow explicit per-session folder bindings.
- Восстановление тестов из оставшейся истории, стабильные выдержки WebFetch, диагностика TypeScript и привязка папки к чату.
- 从保留的历史中恢复测试记录，稳定网页摘要，保留 TypeScript 诊断并支持为单个会话绑定目录。

## [2.0.0] — 2026-12-21

2.0 adds branch-local symbol and dependency memory, optional macOS vector search, duplicate result removal, test log filtering, loop hints, a requirements checklist, recovery history and adaptive Qwen reasoning. Broad test commands can run in the background. Explicit parallel inspection requests can select the native subagent.

Версия 2.0 запоминает символы и зависимости по веткам, ищет по смыслу на macOS, сокращает повторные результаты и тестовые логи, замечает циклы, сохраняет требования и историю исправлений, меняет бюджет рассуждений Qwen. Общие тесты могут идти в фоне. Для явного запроса на параллельный анализ Guard может выбрать штатного субагента.

2.0 增加分支级符号和依赖记忆、可选的 macOS 语义检索、重复内容和测试日志压缩、循环提示、需求核对、修复历史以及动态推理预算。常见测试可在后台运行。明确要求并行检查时可选用原生子代理。

[Details](docs/V2.md) · Session storage schema 2 imports v1 line hashes and counters. Unscoped legacy test summaries are discarded. Back up state before switching.

## [1.2.0] — 2026-12-18

### English

Recognize process checks, Docker preparation and API searches. Support quoted paths and unique printf separators. Shorten checkpoint notes and retain 2,048 recent tokens in the example configuration. Suggest reuse after successful long tests while allowing all reruns. Track savings per filter and potential repeat time.

### Русский

Guard распознаёт проверку процессов, подготовку Docker и поиск API. Добавлена поддержка путей в кавычках и уникальных разделителей printf. Сократили заметки и оставили 2 048 последних токенов в примере настройки. После успешного долгого теста Guard предлагает использовать результат. Повторы доступны всегда. Добавили статистику экономии по фильтрам и времени повторов.

### 简体中文

识别进程检查、Docker 准备和 API 查找步骤。支持带引号的路径和唯一的 printf 分隔符。缩短摘要，示例配置保留最近 2,048 个令牌。长测试通过后提示复用结果，始终允许重跑。按过滤器统计节省量并记录可能的重复耗时。

## [1.1.0] — 2026-12-17

### English

- Share line hashes between Read and simple cat, head and sed ranges. Resolve symlink aliases and compare output across commands.
- Split supported inspections at unique echo separators. For tail, report new lines after a clear overlap. Never modify or run shell commands.
- Carry up to five historical file findings into the next summary. Compare the first tool with the proposed target and suggest a course correction when they differ.
- Inspect local counters with stats.mjs. Token savings are estimates, not provider usage.

### Русский

- Общая память строк для Read, cat, head и диапазонов sed. Guard учитывает символические ссылки и сопоставляет вывод разных команд.
- Раздельная фильтрация частей команды с однозначным разделителем echo. Для tail с явным перекрытием передаются новые строки. Guard не выполняет и не меняет команды.
- До пяти предыдущих выводов по файлам сохраняются в резюме как исторические сведения. Если первый инструмент расходится с планом, Guard предлагает сверить задачу.
- Локальная статистика через stats.mjs. Экономия токенов оценивается приблизительно.

### 简体中文

- Read、cat、head 和 sed 范围读取共享行哈希，识别符号链接，并跨命令比较输出。
- 根据唯一的 echo 分隔符分别过滤支持的命令输出。tail 输出明确重叠时仅返回新增行。插件不会执行或改写命令。
- 摘要中保留最多五条历史文件结论，首个工具偏离计划目标时提示复核。
- 使用 stats.mjs 查看本地统计。节省的 token 数为估算值。

## [1.0.0] — 2026-12-17

### English

- When a single next step repeats, keep its target and check what remains. If Git marks the task complete, verify its outcome before reopening it.
- When another step replaces a stale plan, fingerprint the step actually handed off.
- Before the next model turn, suggest using existing evidence after identical inspections or narrowing the search after four consecutive inspections. These hints never rewrite or block commands.
- Keep up to 12 inspection fingerprints per session across 32 sessions in memory. A new prompt or a non-inspection tool resets the trail. Existing line caches and chat history stay intact.

### Русский

- При повторе единственного шага Guard сохраняет цель и предлагает проверить остаток работы. Если в Git задача отмечена выполненной, сначала предлагает проверить результат.
- При замене устаревшего шага Guard запоминает отпечаток выбранного действия.
- Перед следующим запросом к модели Guard напоминает о совпавшем результате или предлагает сузить поиск после четырёх проверок подряд. Подсказки не блокируют и не меняют команды.
- В оперативной памяти хранится до 12 отпечатков проверок на сессию для 32 сессий. Новый запрос пользователя или переход к другим операциям сбрасывает эту историю. Кеш строк и история чата сохраняются.

### 简体中文

- 唯一的下一步重复时保留具体目标，检查剩余工作。若 Git 中已标记完成，先核实结果。
- 用备选步骤取代过时计划时，记录实际交接步骤的指纹。
- 在下一轮生成前提示模型复用相同结果，连续检查四次后建议缩小范围。提示不会拦截或改写命令。
- 内存中最多保留 32 个会话，每个会话最多 12 个检查指纹。新的用户请求或其他类型的操作会重置记录，保留行缓存和聊天历史。

[1.0.0]: https://github.com/fexlure/context-guard/releases/tag/v1.0.0

[1.1.0]: https://github.com/fexlure/context-guard/releases/tag/v1.1.0

[1.2.0]: https://github.com/fexlure/context-guard/releases/tag/v1.2.0

[2.0.0]: https://github.com/fexlure/context-guard/releases/tag/v2.0.0

[2.0.1]: https://github.com/fexlure/context-guard/releases/tag/v2.0.1

[2.0.2]: https://github.com/fexlure/context-guard/releases/tag/v2.0.2

[2.1.0]: https://github.com/fexlure/context-guard/releases/tag/v2.1.0

[2.2.0]: https://github.com/fexlure/context-guard/releases/tag/v2.2.0

[2.2.1]: https://github.com/fexlure/context-guard/releases/tag/v2.2.1

[2.3.0]: https://github.com/fexlure/context-guard/releases/tag/v2.3.0
