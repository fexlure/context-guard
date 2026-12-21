import { test } from "node:test"
import assert from "node:assert/strict"
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
} from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { realpathSync } from "node:fs"
const src = readFileSync("plugins/concise-compaction.js", "utf8").replace(
  'import { Plugin } from "@opencode/plugin"',
  "const Plugin={define:x=>x}",
)
const m = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
)
const sessionID = "replay"
const answer = {
  type: "assistant",
  content: [{ type: "text", text: "Продолжаю" }],
}
const open = { pending: ["M1"], missing: [], acceptance: 0 }
const closed = { pending: [], missing: [], acceptance: 0 }
test("explicit prompt only, blockers, empty promises and no-progress bound", () => {
  assert.equal(m.mission("Review guard:auto M0-M6"), undefined)
  const task = m.mission("guard:auto M0–M6")
  assert.equal(task.range.length, 7)
  for (const text of ["GUARD:BLOCKED", "Нужно разрешение", "Какой адрес?"])
    assert.equal(m.resumeReason(task, { text }, open), undefined)
  assert.equal(m.resumeReason(task, { text: "Done" }, closed), undefined)
  assert.equal(m.resumeReason(task, answer, closed), undefined)
  assert.ok(m.resumeReason(m.mission("guard:auto repair"), answer, closed))
  assert.ok(m.resumeReason(task, answer, open))
  assert.equal(m.resumeReason(task, answer, open), undefined)
  task.resumes = 12
  assert.equal(m.resumeReason(task, answer, open), undefined)
})
test("incomplete tool requests a smaller edit once, never an automatic retry", () => {
  const task = m.mission("guard:auto repair")
  const cut = {
    content: [
      {
        type: "tool",
        state: { status: "error", error: { type: "tool.input-incomplete" } },
      },
    ],
  }
  assert.match(m.resumeReason(task, cut, closed), /smaller edits/)
  assert.equal(m.resumeReason(task, cut, closed), undefined)
})
test("multiple planned commands and paths", () => {
  assert.equal(
    m.planMatch("cargo fmt and cargo clippy", {
      tool: "shell",
      input: { command: "cargo clippy --all-targets" },
    }),
    "aligned",
  )
  assert.equal(
    m.planMatch("inspect a.ts and b.rs", {
      tool: "read",
      input: { path: "b.rs" },
    }),
    "aligned",
  )
})
test("only requested rows, external excluded, direct quality checks, interruption boundary", async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "mission-")))
  process.env.XDG_STATE_HOME = root
  t.after(() => {
    delete process.env.XDG_STATE_HOME
    rmSync(root, { recursive: true, force: true })
  })
  mkdirSync(join(root, "docs"))
  writeFileSync(
    join(root, "WORK_STATE.md"),
    "| M1 | x | doing |\n| M2 | y | external |\n| M3 | z | todo |",
  )
  writeFileSync(join(root, "docs/ACCEPTANCE.md"), "| a | x | todo | — | — |")
  writeFileSync(join(root, "AGENTS.md"), "cargo test cargo fmt cargo clippy")
  const q = "guard:auto M1-M2"
  assert.deepEqual(m.progress(root, m.mission(q)).pending, ["M1"])
  assert.deepEqual(
    m.progress(root, m.mission(q + " guard:acceptance")).pending,
    ["M1", "acceptance=1"],
  )
  const sent = [],
    h = {},
    hook = (k, f) => (h[k] = f)
  await m.default.setup({
    location: { directory: root },
    session: { hook, context: () => [answer], synthetic: (x) => sent.push(x) },
    tool: { hook },
  })
  const idle = (background = []) =>
    h["experimental.idle"]({ sessionID, background })
  h.prompt({ sessionID, prompt: { text: q } })
  await idle([{}])
  assert.equal(sent.length, 0)
  const tool = (tool, input, exit = 0) =>
    h["execute.after"]({
      sessionID,
      tool,
      status: "completed",
      input,
      result: {
        metadata: { exit },
        content: [
          { type: "text", text: "test result: ok. 2 passed; 0 failed" },
        ],
      },
    })
  tool("edit", { path: "a.rs" })
  tool("shell", { command: "cargo test --workspace | tail" })
  tool("shell", { command: "cargo fmt --all -- --check" })
  tool(
    "shell",
    { command: "cargo clippy --workspace --all-targets -- -D warnings" },
    1,
  )
  await idle()
  assert.equal(sent.length, 1)
  assert.match(sent[0].text, /cargo test --workspace/)
  assert.match(sent[0].text, /cargo clippy/)
  assert.doesNotMatch(sent[0].text, /cargo fmt/)
  await idle()
  assert.equal(sent.length, 1)
  h.prompt({ sessionID, prompt: { text: "стоп" } })
  await idle()
  assert.equal(sent.length, 1)
})
test("live workspace gate retains only direct successful checks across status writes", async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "proof-")))
  process.env.XDG_STATE_HOME = root
  t.after(() => {
    delete process.env.XDG_STATE_HOME
    rmSync(root, { recursive: true, force: true })
  })
  writeFileSync(join(root, "AGENTS.md"), "cargo test cargo fmt cargo clippy")
  const sent = [],
    h = {},
    hook = (k, f) => (h[k] = f)
  await m.default.setup({
    location: { directory: root },
    session: {
      hook,
      context: () => [{ type: "assistant", text: "Done" }],
      synthetic: (x) => sent.push(x),
    },
    tool: { hook },
  })
  h.prompt({ sessionID, prompt: { text: "продолжай без остановок M1-M6" } })
  const tool = (tool, input) =>
    h["execute.after"]({
      sessionID,
      tool,
      status: "completed",
      input,
      result: {
        metadata: { exit: 0 },
        content: [
          {
            type: "text",
            text: "test math_negative ... ok\ntest result: ok. 1 passed; 0 failed",
          },
        ],
      },
    })
  tool("edit", { path: "a.rs" })
  for (const command of [
    "cargo fmt --all -- --check",
    "cargo clippy --workspace --all-targets -- -D warnings",
    "cargo test --workspace",
  ])
    tool("shell", { command })
  tool("edit", { path: "WORK_STATE.md" })
  await h["experimental.idle"]({ sessionID, background: [] })
  const dir = join(root, "guard-reviews")
  const report = JSON.parse(
    readFileSync(join(dir, readdirSync(dir)[0]), "utf8"),
  )
  assert.equal(report.negativeTitleSeen, true)
  assert.deepEqual(report.gaps, [])
  assert.deepEqual(report.status.missing, [])
  assert.equal(sent.length, 0)
})
