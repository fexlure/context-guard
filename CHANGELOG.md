# Changelog

Releases follow [Semantic Versioning](https://semver.org/). Git tags use
`vMAJOR.MINOR.PATCH`. The package version, lockfile and release heading must agree.
Earlier snapshots were unversioned.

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
