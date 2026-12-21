import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
const root = process.argv[2] || process.env.XDG_STATE_HOME
if (!root)
  throw Error(
    "Pass the OpenCode XDG_STATE_HOME directory as the first argument",
  )
const dir = join(root, "qwen-guard-v4")
const total = {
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
const saved = total.originalChars - total.returnedChars
console.log(
  JSON.stringify(
    {
      sessions,
      ...total,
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
