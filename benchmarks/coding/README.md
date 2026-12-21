# Paired coding test · Context Guard 2.2.0

**Question.** Does adding Guard to the same OpenCode agent produce more correct code on four small tasks? The primary outcome is the number of hidden cases passed by the final solution. A complete solution passes all ten. A status update is not a correctness check.

| Task | Contract | Edge cases |
|:--|:--|:--|
| replay | Apply consecutive revisions | Gaps, duplicates, conflicting payloads, stale events |
| billing | Union of billable intervals per app | Window clipping, overlaps, rounding, key order |
| queue | Fair scheduling by tenant | Expiry, eligibility, duplicate IDs, stable ties |
| batch | Greedy JSON batching by UTF-8 bytes | Escaping, emoji, rejected items, exact limits |

## Protocol

1. Start a fresh standalone OpenCode profile and workspace for each attempt. Supply the same prompt, starter function, two pending milestones and one visible example in both arms. Only the Guard arm loads the plugin. Both see the same literal guard:auto prefix.
2. Run each pair serially. Round one starts without Guard on replay and queue and with Guard on billing and batch. Reverse the order in round two. A 300-second timeout applies per attempt.
3. After the agent exits, evaluate the submitted CommonJS function against ten fixed cases outside its workspace. Compare both the return value and the original input using deep strict equality. The agent gets no hidden-test feedback. The cases are public here for reproducibility.
4. Count generated tokens as OpenCode output plus reasoning. Elapsed time includes CLI startup, generation, queueing and tool use, excluding hidden scoring. The test flag records a successful invocation of the requested example command. The verified flag is a literal count of two lowercase “verified” markers. Other status words can also indicate completion.

The two rounds repeat the same cases. They are **40 unique cases per arm**, not 80 independent tasks. This is a local case study, not a population estimate. Host load, caching and model sampling may vary. Concurrent development used the same server, so elapsed time is descriptive only. No human rating of maintainability, security or production readiness is included.

## Reproduce

Use a disposable, isolated development environment without credentials or access to private projects. This runs an agent and generated JavaScript. Separate working directories, prompt restrictions and Node file permissions are not a security sandbox.

- Install Node.js 24 and Python 3.9 or newer. Put OpenCode 2.4.5 on PATH.
- Use this repository at the results commit. The built plugin and example configuration are included.
- Serve a trusted local OpenAI-compatible endpoint. Adjust the loopback address and model alias in [run.py](run.py) for your environment. Keep the same server and limits for both arms. Remove unrelated global overrides.
- Run the following from the repository root. The runner prints its temporary directory on stderr. Inspect logs there before removing that directory.

```sh
python3 benchmarks/coding/run.py > paired-results.jsonl
```

The runner stops on an infrastructure error, timeout, modified public test or failure to load a submission. Report interrupted attempts separately. Check the per-run logs and session databases for unexpected commands. Do not select only successful runs.

## Environment

OpenCode 2.4.5 on macOS, Node.js 24.11.0, local Qwen4 35B A3B Balance on Strata with an RTX 3070. Both arms use the same local alias, requested temperature 0, context 70,144, output limit 8,192 and initial reasoning budget 1,024. Guard can adjust reasoning within the profile. It is the entire plugin that is compared, not one individual mechanism.

## Observed results · 21 December 2026

[12 completed runs](results.jsonl) cover four tasks in round one, then replay and billing in reverse order in round two. The operator stopped the experiment to free the shared server. The interrupted queue run and the remaining unstarted attempts are excluded. Both arms have the same six attempts.

| Final checks | Off | Guard |
|:--|--:|--:|
| replay × 2 | 20/20 | 20/20 |
| billing × 2 | 20/20 | 20/20 |
| queue | 10/10 | 10/10 |
| batch | 10/10 | 5/10 |
| Total | 60/60 | 55/60 |
| All checks passed | 6/6 | 5/6 |
| Generated tokens | 33,305 | 30,184 |
| Total seconds | 615.5 | 583.1 |

In batch the Guard run checked the encoded string length without two array brackets. With a limit of 3 bytes an empty string fits alone but its single-element JSON array needs 4 bytes. The visible example passed in both arms. Five failures stem from that one bug. The data do not establish that Guard caused it.

After the runs we also checked the first write against the same cases. It passed 52/60 without Guard and 48/60 with Guard. Both modes ran the example successfully after their last edit in all six attempts. The audit includes commands prefixed by a directory change. No compaction or automatic continuation occurred. These results do not measure long-session recovery.

Run the optional [audit](audit.py) in the same disposable environment. It executes generated code again. Failed case numbers start at 1.

```sh
python3 benchmarks/coding/audit.py /path/to/temporary-directory paired-results.jsonl
```
