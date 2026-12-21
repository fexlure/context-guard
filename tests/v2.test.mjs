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
async function setup(root) {
  const h = {},
    hook = (k, f) => (h[k] = f)
  await m.default.setup({
    location: { directory: root },
    session: { hook, context: () => [] },
    tool: { hook },
  })
  return h
}
function temp(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "guard-")))
  process.env.XDG_STATE_HOME = root
  t.after(() => {
    delete process.env.XDG_STATE_HOME
    rmSync(root, { recursive: true, force: true })
  })
  return root
}
test("Go background result beats tail exit, stays separate from pytest across restart", async (t) => {
  const root = temp(t)
  let h = await setup(root)
  function shell(command, workdir, text, metadata) {
    h["execute.after"]({
      sessionID,
      tool: "shell",
      input: { command, workdir },
      status: "completed",
      result: { content: [{ type: "text", text }], metadata },
    })
  }
  shell("go test ./... | tail -10", "sdk/go", "moved to the background", {
    status: "running",
    shellID: "sh_1",
  })
  shell("pytest -q", "sdk/python", "9 passed, 4 failed", { exit: 1 })
  shell("pytest -q", "sdk/python", "13 passed", { exit: 0 })
  h = await setup(root)
  const messages = [
    { type: "user", text: "- Implement app.ts\n- Check tests" },
    {
      type: "assistant",
      content: [
        {
          type: "tool",
          name: "write",
          state: {
            input: { path: "app.ts" },
            status: "error",
            error: { type: "tool.input-incomplete" },
          },
        },
      ],
    },
  ]
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content:
              "## Goal\nSDK\n## State\nPending\n## Next\nRe-run go test because 4 failed",
          },
        },
      ],
    }),
  )
  async function compact() {
    const ev = { sessionID, model: { providerID: "qwen-local" }, messages }
    await h.compaction(ev)
    return ev.result.summary
  }
  const s = await compact()
  assert.match(s, /sdk\/go .*PENDING sh_1/)
  assert.match(s, /sdk\/python .*REPORTED PASS \(13 passed/)
  assert.match(s, /Interrupted write .*app.ts/)
  assert.match(s, /unverified: - Implement app.ts/)
  assert.doesNotMatch(s, /4 failed/)
  messages.push({
    type: "synthetic",
    metadata: { source: "shell", state: "completed", shellID: "sh_1", exit: 0 },
    text: "FAIL\tpackage\nFAIL",
  })
  const done = await compact()
  assert.match(done, /sdk\/go .*FAIL/)
  assert.doesNotMatch(done, /4 failed|PENDING/)
})
test("Go cached, truncated and piped evidence cannot prove completion", () => {
  assert.match(
    m.testEvidence("go test ./...", "ok pkg (cached)", 0),
    /UNVERIFIED/,
  )
  assert.match(
    m.testEvidence("go test -v", "--- PASS: TestOne (0s)", 0),
    /REPORTED PASS/,
  )
  assert.match(
    m.testEvidence("go test -v | tail", "--- PASS: TestOne (0s)", 0),
    /UNVERIFIED/,
  )
  assert.match(m.testEvidence("go test ./...", "panic: timed out", 0), /FAIL/)
  assert.match(m.testEvidence("pytest", "1 passed, 1 error", 0), /FAIL/)
})
test("compress known successes only, keep unmarked diagnostics", () => {
  const text =
    "✔ ok sample\n".repeat(680) +
    "row 32 diverged\n" +
    "✔ ok sample\n".repeat(700)
  assert.match(m.trimLog(text), /row 32 diverged/)
  assert.ok(m.trimLog(text).length < 500)
  assert.equal(m.trimLog("trace\n".repeat(800)), "trace\n".repeat(800))
})
test("discard older identical reads only and preserve latest and edited bytes", () => {
  const wire = []
  for (const [id, body] of ["a", "b", "a"].entries()) {
    wire.push(
      {
        role: "assistant",
        tool_calls: [
          { id, function: { name: "read", arguments: '{"path":"app.ts"}' } },
        ],
      },
      { role: "tool", tool_call_id: id, content: body.repeat(1200) },
    )
  }
  assert.ok(m.projectContext(wire) > 1000)
  assert.equal(wire[3].content, "b".repeat(1200))
  assert.equal(wire[5].content, "a".repeat(1200))
})
test("branch memory verifies contents, remembers symbols without literals and rechecks changes", async (t) => {
  const root = temp(t)
  mkdirSync(join(root, ".git"))
  const head = join(root, ".git/HEAD")
  writeFileSync(head, "ref: refs/heads/main")
  writeFileSync(
    join(root, "money.ts"),
    'import {a} from "./api"\nexport function processInvoice(){return "do-not-store"}',
  )
  let project = m.projectMemory(root)
  project.remember("money.ts")
  project = m.projectMemory(root)
  assert.match(await project.lookup("оплата"), /processInvoice:2/)
  const dir = join(root, "guard-projects")
  assert.ok(
    !readFileSync(join(dir, readdirSync(dir)[0]), "utf8").includes(
      "do-not-store",
    ),
  )
  writeFileSync(head, "ref: refs/heads/another")
  assert.equal(await project.lookup("оплата"), "")
  writeFileSync(head, "ref: refs/heads/main")
  const j = { key: "t", result: "FAIL" }
  project.history(j, [])
  project.history({ ...j, result: "REPORTED PASS" }, ["money.ts"])
  assert.match(project.history(j, []), /after changes money.ts/)
  writeFileSync(join(root, "money.ts"), "function replaced(){}")
  assert.equal(await project.lookup("оплата"), "")
})
test("automatic test dispatch preserves explicit options and excludes compound commands", async (t) => {
  const h = await setup(temp(t))
  for (const [input, expected] of [
    [{ command: "node --test" }, true],
    [{ command: "pytest", background: false }, false],
    [{ command: "pytest", timeout: 50 }, undefined],
    [{ command: "pytest && echo ok" }, undefined],
  ]) {
    await h["execute.before"]({
      sessionID,
      agent: "build",
      tool: "shell",
      input,
    })
    assert.equal(input.background, expected)
  }
})
test("hint delegation once, reset repeating shell and budget after a new request", async () => {
  const h = await setup()
  function context() {
    const ev = {
      sessionID,
      agent: "build",
      tools: { subagent: {} },
      messages: [{ role: "user", content: "Параллельно проверь модули" }],
      system: [],
    }
    h.context(ev)
    return ev.system.map((x) => x.text).join()
  }
  assert.match(context(), /explore subagent/)
  assert.doesNotMatch(context(), /explore subagent/)
  for (let i = 0; i < 3; i++)
    h["execute.after"]({
      sessionID,
      tool: "shell",
      input: { command: "go version" },
      status: "completed",
      result: { content: [{ type: "text", text: "go1.25" }] },
    })
  assert.match(context(), /Repeated action/)
  h.prompt({ sessionID })
  assert.doesNotMatch(context(), /Repeated action/)
  assert.equal(m.thinking("Покажи список файлов"), 384)
  assert.equal(m.thinking("Проведи аудит"), 1536)
  assert.equal(m.thinking("Покажи список файлов", true), 1536)
  assert.equal(m.thinking("напиши код"), 1024)
})
test("Go pending does not replace an independent Python step", () => {
  assert.equal(
    m.nextStep(
      "Run pytest tests",
      [{ label: "go test @ go", result: "PENDING" }],
      "",
    ),
    "Run pytest tests",
  )
})
test("large web output is complete on arrival, older excerpts keep focus", () => {
  const text =
    "line without anything\n".repeat(900) +
    "\ntransport invariant\n" +
    "another sample\n".repeat(900)
  const wire = []
  function append(name, id, content) {
    wire.push(
      {
        role: "assistant",
        tool_calls: [
          { id, function: { name, arguments: '{"path":"transport.go"}' } },
        ],
      },
      { role: "tool", tool_call_id: id, content },
    )
  }
  append("webfetch", "a", text)
  assert.equal(m.projectContext(wire), 0)
  append("read", "b", "one")
  append("read", "c", "two")
  assert.ok(m.projectContext(wire) > 0)
  assert.match(wire[1].content, /transport invariant/)
})
test(
  "local semantic helper finds related code without a shared keyword",
  { skip: !process.env.GUARD_SEARCH_BIN },
  async (t) => {
    const root = temp(t)
    mkdirSync(join(root, ".git"))
    writeFileSync(join(root, ".git/HEAD"), "ref: refs/heads/main")
    const index = m.projectMemory(root)
    for (const name of [
      "NetworkConnection",
      "PaymentBillingInvoice",
      "UserLogin",
    ]) {
      writeFileSync(join(root, name + ".ts"), "class " + name + " {}")
      index.remember(name + ".ts")
    }
    const picked = await index.lookup("money transfer")
    assert.match(picked, /^PaymentBillingInvoice/)
  },
)
