// Offline evaluator. Never send prompts, load user config, or execute commands from history.
import { DatabaseSync } from "node:sqlite"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
const [path, id, cutoff] = process.argv.slice(2)
if (!path || !id?.startsWith("ses_") || !Number.isSafeInteger(Number(cutoff)))
  throw Error("Usage: node scripts/guard-audit.mjs DATABASE SESSION_ID END_SEQ")
const db = new DatabaseSync(path, { readOnly: true })
const messages = db.prepare(
  "SELECT id,type,data FROM session_message WHERE session_id=? AND seq<=? ORDER BY seq",
)
const parts = db.prepare(
  "SELECT data FROM session_part WHERE message_id=? AND type='tool' ORDER BY ordinal",
)
const file = "plugins/concise-compaction.js"
for (const version of ["v2.2.1", "candidate"]) {
  const src = (
    version === "candidate"
      ? readFileSync(file, "utf8")
      : execFileSync("git", ["show", version + ":" + file], {
          encoding: "utf8",
        })
  ).replace(
    'import { Plugin } from "@opencode/plugin"',
    "const Plugin={define:x=>x}",
  )
  const m = await import(
    "data:text/javascript;base64," + Buffer.from(src).toString("base64")
  )
  let next,
    plan,
    wire = [],
    n = 0,
    projected = 0,
    hiddenFailures = 0,
    caught = 0,
    rewrites = 0,
    prev = []
  const plans = {},
    tests = {}
  function count(obj, key) {
    obj[key] = (obj[key] || 0) + 1
  }
  for (const row of messages.iterate(id, Number(cutoff))) {
    if (row.type === "compaction") {
      if (next) count(plans, "unfinished")
      plan = JSON.parse(row.data)
        .summary?.split(/^## Next$/m)[1]
        ?.trim()
        .slice(0, 1200)
      next = plan && (m.planWindow?.(plan) ?? ((e) => m.planMatch(plan, e)))
      wire = []
      prev = []
      continue
    }
    if (row.type !== "assistant") continue
    for (const p of parts.all(row.id)) {
      const { name: tool, state: s, id: call } = JSON.parse(p.data)
      if (s?.status !== "completed") continue
      const input = s.input ?? {},
        cmd = input.command ?? ""
      if (next) {
        const label = next({ tool, input })
        if (label) {
          count(plans, label)
          next = null
        }
      }
      const text =
        typeof s.content === "string"
          ? s.content
          : (s.content ?? []).map((x) => x.text ?? "").join("\n")
      if (
        tool === "shell" &&
        /(?:^|&&|;)\s*(?:cargo\s+test|node\s+--test|npm\s+test|(?:npx\s+)?playwright test)\b/.test(
          cmd,
        ) &&
        !cmd.includes("<<") &&
        !cmd.includes("\n")
      ) {
        const label =
          m
            .testEvidence(cmd, text, s.metadata?.exit)
            ?.match(
              /REPORTED PASS|UNVERIFIED|FAIL|SKIP\/PARTIAL|NO TESTS/,
            )?.[0] ?? "unknown"
        count(tests, label)
        if (
          /test result: FAILED|error: could not compile|^[ℹ# ]*fail [1-9]/m.test(
            text,
          ) &&
          s.metadata?.exit === 0
        ) {
          hiddenFailures++
          if (label === "FAIL") caught++
        }
      }
      wire.push(
        {
          role: "assistant",
          tool_calls: [
            {
              id: call,
              function: { name: tool, arguments: JSON.stringify(input) },
            },
          ],
        },
        { role: "tool", tool_call_id: call, content: text },
      )
    }
    const copy = wire.map((x) => ({ ...x }))
    projected += m.projectContext(copy)
    if (prev.some((v, i) => v !== copy[i].content)) rewrites++
    prev = copy.map((x) => x.content)
    n++
  }
  if (next) count(plans, "unfinished")
  console.log(
    JSON.stringify({
      version,
      windows: n,
      plans,
      tests,
      hiddenFailures,
      caught,
      projected,
      rewrites,
    }),
  )
}
db.close()
