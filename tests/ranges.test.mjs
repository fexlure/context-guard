import fs from "node:fs"
import os from "node:os"
import assert from "node:assert/strict"
const dir = fs.mkdtempSync(os.tmpdir() + "/qwen-check-")
process.env.XDG_STATE_HOME = dir
const src = fs
  .readFileSync(
    new URL("../plugins/concise-compaction.js", import.meta.url),
    "utf8",
  )
  .replace(
    'import { Plugin } from "@opencode/plugin"',
    "const Plugin={define:x=>x}",
  )
const mod = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
)
const hooks = {}
async function restart() {
  await mod.default.setup({
    tool: { hook: (k, f) => (hooks[k] = f) },
    session: { hook: (k, f) => (hooks[k] = f), context: () => [] },
  })
}
await restart()
const lines = Array.from(
  { length: 400 },
  (_, i) => i + 1 + ": pub fn something_" + i + "() { /* secret-source */ }",
)
const event = (tool, input, text = "", sessionID = "demo") => {
  const e = {
    tool,
    sessionID,
    input,
    status: "completed",
    result: { metadata: { exit: 0 }, content: [{ type: "text", text }] },
  }
  hooks["execute.after"](e)
  return e.result.content[0].text
}
function read(path, a = 1, b = 100, limit, session) {
  return event(
    "read",
    { path, offset: a, limit },
    "Read file " +
      path +
      ", lines " +
      a +
      "-" +
      b +
      "\n" +
      lines.slice(a - 1, b).join("\n"),
    session,
  )
}
assert(read("a.rs").includes(lines[32]))
assert(read("b.rs").includes(lines[32]))
assert(read("a.rs", 60, 150).includes("60-100"))
assert(read("a.rs", 60, 100, 41).includes(lines[65]))
event("edit", { path: "a.rs" })
assert(read("a.rs").includes(lines[32]))
assert(read("b.rs").includes("Unchanged output"))
await restart()
assert(read("b.rs").includes("Unchanged output"))
assert(read("b.rs", 1, 100, undefined, "other").includes(lines[32]))
lines[56] = "57: NEW CONTENT"
assert(read("b.rs").includes(lines[56]))
assert(!read("c.rs", 1, 400).includes(lines[200]))
assert(read("c.rs", 170, 250).includes(lines[200]))
const test = "test result: ok. 21 passed; 0 failed;"
assert.equal(event("shell", { command: "cargo test -p demo" }, test), test)
globalThis.fetch = async () =>
  Response.json({
    choices: [
      {
        finish_reason: "stop",
        message: { content: "## Goal\nx\n## State\ny\n## Next\n- verify" },
      },
    ],
  })
const e = {
  sessionID: "demo",
  model: { providerID: "qwen-local" },
  messages: [{ type: "user", text: "test" }],
}
await hooks.compaction(e)
assert(e.result.summary.includes("b.rs 1-100"))
assert(e.result.summary.includes("21 passed"))
for (const name of fs.readdirSync(dir + "/qwen-guard-v4"))
  assert(
    !/secret-source|b\.rs/.test(
      fs.readFileSync(dir + "/qwen-guard-v4/" + name, "utf8"),
    ),
  )
fs.rmSync(dir, { recursive: true })
console.log(
  "file isolation, edits, range overlap, restart, sessions, external change, clipping, test history, disk privacy passed",
)
