import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
const root = process.argv[2] || process.env.XDG_STATE_HOME
if (!root)
  throw Error(
    "Pass the OpenCode XDG_STATE_HOME directory as the first argument",
  )
const dir = join(root, "qwen-guard-v4")
const total = {
  builds: 0,
  goalKeeps: 0,
  goalPauses: 0,
  resumes: 0,
  loops: 0,
  toolMs: 0,
  timedTools: 0,
  shellMs: 0,
  testMs: 0,
  repeatCandidateMs: 0,
  testPass: 0,
  testFail: 0,
  testPartial: 0,
  testUnknown: 0,
  testPending: 0,
  testEmpty: 0,
  chainedTests: 0,
  think384: 0,
  think1024: 0,
  think1536: 0,
  thinkCustom: 0,
  projectionAttempts: 0,
  qualityGaps: 0,
  adrHits: 0,
  logAttempts: 0,
  rangeSaved: 0,
  logSaved: 0,
  generalSaved: 0,
  repeatMs: 0,
  longRepeats: 0,
  calls: 0,
  projectedCharsSaved: 0,
  projectedRequests: 0,
  originalChars: 0,
  returnedChars: 0,
  compound: 0,
  logDeltas: 0,
  aligned: 0,
  diverged: 0,
  unknown: 0,
}
let sessions = 0
for (const name of readdirSync(dir)) {
  if (!/^[a-f0-9]{24}\.json$/.test(name)) continue
  const stats = JSON.parse(readFileSync(join(dir, name), "utf8")).stats
  if (!stats) continue
  sessions++
  for (const key of Object.keys(total)) total[key] += stats[key] ?? 0
}
const pct = (n, d) => (d ? +((100 * n) / d).toFixed(2) : null)
const tests =
  total.testPass +
  total.testFail +
  total.testPartial +
  total.testUnknown +
  total.testEmpty +
  total.testPending
const saved = total.originalChars - total.returnedChars
console.log(
  JSON.stringify(
    {
      sessions,
      ...total,
      testLaunches: tests,
      unverifiedPercent: pct(total.testUnknown, tests),
      suspectedRepeatPercent: pct(total.repeatCandidateMs, total.toolMs),
      plannedThinkingTokens:
        384 * total.think384 + 1024 * total.think1024 + 1536 * total.think1536,
      averageToolMs: total.timedTools
        ? Math.round(total.toolMs / total.timedTools)
        : null,
      unattributedChars:
        saved - total.rangeSaved - total.logSaved - total.generalSaved,
      netCharsSaved: saved,
      approxTokensSaved: Math.round(saved / 4),
      percent: total.originalChars
        ? +((100 * saved) / total.originalChars).toFixed(2)
        : 0,
    },
    null,
    2,
  ),
)
