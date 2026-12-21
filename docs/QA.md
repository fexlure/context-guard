# Completion review

Guard sends the model a short reminder before generation and writes one local report per session on idle after tracked work. By default the review is advisory. Explicit [auto mode](AUTORUN.md) can request bounded follow-ups in the same session. Existing delegation settings remain independent.

- Only explicit requests define scope. Up to eight bullet or numbered items get separate markers. An exact filename match against the last eight edits or a test command argument is a link for review. It does not certify behaviour.
- The report lists up to six recent checks in this prompt. A tracked edit invalidates earlier evidence. Shell writes and arbitrary custom runners can escape detection.
- Playwright test summaries indicate runner results. Confirm actual browser interactions separately. Node simulation scripts and builds alone cannot demonstrate UI behaviour.
- Failure-case coverage is a hint from recognisable passing test names. Missing hints and phrase matches in English, Russian and Chinese can be wrong. Treat them as review prompts, never as new requirements.
- Inspect the timestamp in `$XDG_STATE_HOME/guard-reviews/<session-hash>.json`. A later review replaces this report. It stores status labels and indices, excluding source, prompt and answer text. The idle hook runs after the answer and cannot retract it.

## Local comparison

Use Node 24 and a checkout with release tags. Run `npm test`, then `node scripts/quality.mjs` and `node scripts/replay.mjs DATABASE SESSION_ID END_SEQ`. No model calls or execution of historical commands. Use a disposable checkout for private work.

| Same inputs | v1.0.0 | v2.0.2 | v2.1.0 |
| --- | ---: | ---: | ---: |
| Expected classifications on targeted fixtures | 5/12 | 6/12 | 12/12 |
| Tool text summed across 247 reconstructed windows | 7,178,002 | 6,343,202 | 6,343,202 |
| System hints added in replay | 7,325 | 16,315 | 37,099 |
| Combined characters | 7,185,327 | 6,359,517 | 6,380,301 |

One recorded session, 321 completed tool calls. Saved outputs may already be filtered. Counts use JS string lengths and include repeated history. Compaction uses a fixed synthetic summary. This measures a portion of prompt volume, excluding other messages, actual tokenization, caching and model time. Fixtures target known cases and cannot measure general coding quality.
