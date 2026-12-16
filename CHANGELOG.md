# Changelog

Releases follow [Semantic Versioning](https://semver.org/). Git tags use
`vMAJOR.MINOR.PATCH`. The package version, lockfile and release heading must agree.
Earlier snapshots were unversioned.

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
