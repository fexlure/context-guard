delete process.env.XDG_STATE_HOME
import fs from "node:fs"
import assert from "node:assert/strict"
const src = fs
  .readFileSync(
    new URL("../plugins/concise-compaction.js", import.meta.url),
    "utf8",
  )
  .replace(
    'import { Plugin } from "@opencode/plugin"',
    "const Plugin={define:x=>x}",
  )
  .replace('"node:crypto"', '"node:crypto"')
const mod = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
)
let guard
await mod.default.setup({
  tool: { hook: (k, f) => (guard = f) },
  session: { hook: () => {} },
})
const send = (x = {}, text = "pub fn test() {}\n" + "a".repeat(3000)) => {
  const e = {
    sessionID: "a",
    tool: "read",
    input: { path: "a.rs" },
    result: { content: [{ type: "text", text }] },
    status: "completed",
    ...x,
  }
  guard(e)
  return !!e.result.output
}
assert(!send())
assert(send())
assert(!send({ sessionID: "b" }))
assert(!send({}, "b".repeat(3000)))
assert(!send({ input: { path: "a.rs", limit: 40 } }))
assert(send({ tool: "shell", input: { command: "cat a.rs" } }))
assert(send({ tool: "shell", input: { command: "cat a.rs" } }))
assert(!send({ status: "error" }))
assert(
  mod
    .checkpointInput([
      { type: "user", text: "test" },
      {
        type: "assistant",
        content: [
          {
            type: "tool",
            name: "read",
            state: {
              status: "completed",
              input: { path: "a.rs" },
              content: [{ type: "text", text: "pub fn test() {}" }],
            },
          },
        ],
      },
    ])
    .includes("pub fn test"),
)
const code = Array.from(
  { length: 400 },
  (_, i) => "pub fn unique_" + i + "() { /* test content */ }",
)
function run(command, lines, exit = 0) {
  const e = {
    sessionID: "probe",
    tool: "shell",
    status: "completed",
    input: { command },
    result: {
      metadata: { exit },
      content: [{ type: "text", text: lines.join("\n") }],
    },
  }
  guard(e)
  return e.result.content[0].text
}
const first = run("cat src.rs", code)
assert(!first.includes("unique_200("))
const middle = run("sed -n 180,230p src.rs", code.slice(179, 230))
assert(middle.includes("unique_200("))
const changed = code.slice(179, 230)
changed[20] = "IMPORTANT_CHANGE"
const next = run("head -230 src.rs | tail -51", changed)
assert(next.includes("IMPORTANT_CHANGE") && next.includes("unchanged block"))
for (const command of [
  "cargo test",
  "cat src.rs && npm run build",
  "pytest",
  "git diff",
  "make",
])
  assert.equal(run(command, code), code.join("\n"))
assert.equal(run("cat src.rs", code, 1), code.join("\n"))
let compact
await mod.default.setup({
  tool: { hook: () => {} },
  session: {
    hook: (k, f) => {
      if (k === "compaction") compact = f
    },
    context: () => [],
  },
})
globalThis.fetch = async () =>
  Response.json({
    choices: [
      {
        finish_reason: "stop",
        message: { content: "## Goal\nx\n## State\ny\n## Next\nz" },
      },
    ],
  })
const ev = {
  model: { providerID: "qwen-local" },
  messages: [
    { type: "user", text: "task" },
    {
      type: "assistant",
      content: [
        {
          type: "tool",
          name: "shell",
          state: {
            status: "completed",
            input: { command: "cat src/http.rs" },
            content: "abc",
          },
        },
      ],
    },
  ],
}
await compact(ev)
assert(ev.result.summary.includes("src/http.rs"))
let after
await mod.default.setup({
  tool: { hook: (k, f) => (after = f) },
  session: {
    hook: (k, f) => {
      if (k === "compaction") compact = f
    },
    context: () => [],
  },
})
after({
  sessionID: "xx",
  tool: "shell",
  status: "completed",
  input: { command: "cd demo && sed -n 1,20p src/file.rs" },
})
const short = {
  ...ev,
  sessionID: "xx",
  messages: ev.messages.slice(0, 1),
  result: null,
}
await compact(short)
assert(short.result.summary.includes("src/file.rs"))
const hooks = {}
await mod.default.setup({
  tool: { hook: (k, f) => (hooks[k] = f) },
  session: { hook: (k, f) => (hooks[k] = f), context: () => [] },
})
globalThis.fetch = async () =>
  Response.json({
    choices: [
      {
        finish_reason: "stop",
        message: {
          content:
            "## Goal\nx\n## State\ny\n## Next\n- Verify src/a.rs symbol foo\n- Check bar",
        },
      },
    ],
  })
const trigger = async () => {
  const x = { ...short, result: null }
  await hooks.compaction(x)
  assert.equal(
    x.result.summary.split("## Next")[1].trim(),
    "- Verify src/a.rs symbol foo",
  )
  assert(x.result.summary.includes("Check bar"))
}
const context = (sessionID = "xx") => {
  const e = { sessionID, system: [] }
  hooks.context(e)
  return e.system[0]?.text ?? ""
}
await trigger()
assert(!context("other"))
assert(context().includes("Resume checkpoint"))
for (let i = 0; i < 2; i++)
  hooks["execute.after"]({ sessionID: "xx", tool: "read" })
assert(context().includes("Further inspection"))
hooks["execute.after"]({ sessionID: "xx", tool: "edit" })
assert(!context())
await trigger()
hooks.prompt({ sessionID: "xx" })
assert(!context())
await trigger()
for (let i = 0; i < 4; i++) assert(context())
assert(!context())
