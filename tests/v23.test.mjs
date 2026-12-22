import test from "node:test"
import assert from "node:assert/strict"
import {
  mkdtempSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  rmSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
process.env.QWEN_LOCAL_ENDPOINT = "http://127.0.0.1:8181"
const src = readFileSync("plugins/concise-compaction.js", "utf8").replace(
  'import { Plugin } from "@opencode/plugin"',
  "const Plugin={define:x=>x}",
)
const m = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
)
function temp(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "guard23-")))
  process.env.XDG_STATE_HOME = root
  t.after(() => {
    delete process.env.XDG_STATE_HOME
    rmSync(root, { recursive: true, force: true })
  })
  return root
}
test("explicit goal survives follow-up without escalation or renewed limits", () => {
  const task = m.mission("guard:auto M2-M3 fix")
  task.resumes = 11
  assert.equal(m.nextMission(undefined, "продолжай работу"), undefined)
  assert.equal(m.nextMission(task, "продолжай работу"), task)
  const changed = m.nextMission(task, "guard:update also run tests")
  assert.match(changed.goal, /fix\nalso run tests/)
  assert.equal(changed.resumes, 11)
  assert.equal(
    m.nextMission(changed, "guard:update guard:acceptance").paused,
    true,
  )
  const stop = m.nextMission(task, "стоп")
  assert.equal(m.nextMission(stop, "продолжай").paused, true)
  assert.equal(m.nextMission(stop, "guard:resume").paused, false)
  assert.equal(m.nextMission(task, "а что с моделью?").paused, true)
  assert.equal(m.nextMission(task, "guard:cancel"), undefined)
  assert.equal(
    m.nextMission(task, "guard:auto M4-M5 new").goal,
    "guard:auto M4-M5 new",
  )
})
test("seven preparatory reads can precede a matching command", () => {
  const action = m.planWindow("run cargo test --workspace")
  for (let i = 0; i < 7; i++)
    assert.equal(
      action({ tool: "shell", input: { command: "git status" } }),
      undefined,
    )
  assert.equal(
    action({ tool: "shell", input: { command: "cargo test --workspace" } }),
    "aligned",
  )
})
test("recognize suites but never infer individual success from chains", () => {
  const ok = "test result: ok. 7 passed; 0 failed"
  assert.deepEqual(
    m.suitePlan("cd packages && cargo test | tail -4 && npm run test"),
    ["cargo test", "npm run test"],
  )
  assert.deepEqual(m.suitePlan("echo 'a && pytest'"), [])
  assert.deepEqual(m.suitePlan("cat <<END\npytest\nEND"), [])
  assert.match(
    m.testEvidence("cd packages && cargo test 2>&1", ok, 0),
    /REPORTED PASS/,
  )
  assert.match(
    m.testEvidence("RUST_BACKTRACE=1 cargo +stable test | tail", ok, 0),
    /UNVERIFIED/,
  )
  assert.match(m.testEvidence("npm run test", "# pass 7\n✖ fail 1", 0), /FAIL/)
  assert.match(
    m.testEvidence("cargo test | tail", "error[E0308]: mismatch\n" + ok, 0),
    /FAIL/,
  )
  assert.match(m.testEvidence("cargo test && npm test", ok, 0), /UNVERIFIED/)
})
test("trace requires fresh evidence and matrix artifact, never just a green suite", (t) => {
  const root = temp(t)
  writeFileSync(
    join(root, "ACCEPTANCE.md"),
    "| [FR-01](SPEC.md) | x | verified | tests/a.rs | OK |\n| FR-02 | y | partial | — | todo |",
  )
  const job = { ids: ["FR-01", "FR-02"], result: "REPORTED PASS" }
  const trace = m.coverage(root, ["FR-01", "FR-02", "FR-03"], [job])
  assert.deepEqual(
    trace.map((x) => x.review),
    [false, true, true],
  )
  for (const j of [
    { ...job, stale: true },
    { ...job, ids: [] },
    { ...job, result: "FAIL" },
  ])
    assert.equal(m.coverage(root, ["FR-01"], [j])[0].review, true)
})
test("cycles require contiguous repeated blocks", () => {
  assert.equal(m.cycle(["a", "b", "a", "b"]), 2)
  assert.equal(m.cycle(["a", "a", "a"]), 1)
  assert.equal(m.cycle(["a", "b", "c", "a", "b", "c"]), 3)
  assert.equal(m.cycle(["a", "b", "a", "c", "a"]), 0)
})
test("project lookup rediscovers numbered decision pointers and rejects stale files", async (t) => {
  const root = temp(t)
  mkdirSync(join(root, ".git"))
  writeFileSync(join(root, ".git/HEAD"), "ref: refs/heads/main")
  mkdirSync(join(root, "docs/adr"), { recursive: true })
  const file = join(root, "docs/adr/0007-state.md")
  writeFileSync(file, "# Choice\nsecret text")
  const a = m.projectMemory(root)
  a.remember(file)
  const b = m.projectMemory(root)
  const hits = await b.lookup("решение ADR-7")
  assert.match(hits, /ADR0007:1/)
  assert.doesNotMatch(hits, /secret/)
  writeFileSync(file, "changed")
  assert.equal(await b.lookup("ADR-7"), "")
})
test("dense filtered output retains unmarked diagnostics, headers, failures and totals", () => {
  const body =
    "✔ simple case 123\n".repeat(65) + "ошибка 500\nFAIL test\n# fail 1"
  const wire = [
    {
      role: "assistant",
      tool_calls: [
        {
          id: "x",
          function: {
            name: "shell",
            arguments: JSON.stringify({ command: "npm run test | tail -70" }),
          },
        },
      ],
    },
    { role: "tool", tool_call_id: "x", content: body },
  ]
  assert.ok(m.projectContext(wire) > 300)
  assert.match(wire[1].content, /ошибка 500\nFAIL test\n# fail 1/)
})
test("Build hooks preserve scope, request missing evidence, account for tool time and thinking", async (t) => {
  const root = temp(t),
    h = {},
    sent = [],
    sessionID = "metrics"
  const hook = (k, f) => (h[k] = f)
  await m.default.setup({
    location: { directory: root },
    tool: { hook },
    session: {
      hook,
      context: () => [{ type: "assistant", text: "Done" }],
      synthetic: (e) => sent.push(e),
    },
  })
  const prompt = (text) => h.prompt({ sessionID, prompt: { text } })
  prompt("guard:auto guard:verify FR-01 audit")
  prompt("продолжай работу")
  h.context({
    sessionID,
    agent: "build",
    system: [],
    messages: [{ type: "user", text: "продолжай работу" }],
  })
  const request = new Request(
    process.env.QWEN_LOCAL_ENDPOINT + "/chat/completions",
    {
      method: "POST",
      body: JSON.stringify({
        reasoning_budget_tokens: 1024,
        messages: [{ role: "user", content: "продолжай работу" }],
      }),
    },
  )
  const ev = { kind: "primary", sessionID, request }
  await h["http.request"](ev)
  const payload = await ev.request.json()
  assert.equal(payload.reasoning_budget_tokens, 1536)
  assert.match(payload.messages[0].content, /FR-01/)
  const shell = {
    sessionID,
    id: "x",
    tool: "shell",
    input: { command: "node --test | tail" },
  }
  await h["execute.before"](shell)
  h["execute.after"]({
    ...shell,
    status: "completed",
    result: {
      metadata: { exit: 0 },
      content: [{ type: "text", text: "# pass 2" }],
    },
  })
  await h["experimental.idle"]({ sessionID, background: [] })
  assert.equal(sent.length, 1)
  assert.match(sent[0].text, /FR-01/)
  const dir = join(root, "qwen-guard-v4")
  const stats = JSON.parse(
    readFileSync(join(dir, readdirSync(dir)[0]), "utf8"),
  ).stats
  for (const key of [
    "goalKeeps",
    "think1536",
    "projectionAttempts",
    "timedTools",
    "testUnknown",
    "chainedTests",
    "resumes",
    "qualityGaps",
  ])
    assert.equal(stats[key], 1, key)
  prompt("стоп")
  await h["experimental.idle"]({ sessionID, background: [] })
  assert.equal(sent.length, 1)
})

test("respect custom npm scripts and explicit non-test modes", () => {
  assert.equal(
    m.testEvidence("npm run test:fixtures", "2 passed", 0),
    undefined,
  )
  assert.match(
    m.testEvidence("npm run test -- --collect-only", "2 passed", 0),
    /UNVERIFIED/,
  )
  assert.match(
    m.testEvidence("cd packages && npm run test | tail", "2 passed", 0),
    /UNVERIFIED/,
  )
})
test("an observed loop boosts two requests and respects a custom budget", async (t) => {
  const root = temp(t),
    h = {},
    sessionID = "loop",
    hook = (k, f) => (h[k] = f)
  await m.default.setup({
    location: { directory: root },
    tool: { hook },
    session: { hook },
  })
  const query = "read index.ts"
  h.context({
    sessionID,
    agent: "build",
    system: [],
    messages: [{ type: "user", text: query }],
  })
  for (const command of ["git status", "git diff", "git status", "git diff"]) {
    h["execute.after"]({
      sessionID,
      tool: "shell",
      input: { command },
      status: "completed",
      result: {
        metadata: { exit: 0 },
        content: [{ type: "text", text: "unchanged" }],
      },
    })
  }
  async function request(budget) {
    const ev = {
      sessionID,
      kind: "primary",
      request: new Request(
        process.env.QWEN_LOCAL_ENDPOINT + "/chat/completions",
        {
          method: "POST",
          body: JSON.stringify({
            reasoning_budget_tokens: budget,
            messages: [{ role: "user", content: query }],
          }),
        },
      ),
    }
    await h["http.request"](ev)
    return (await ev.request.json()).reasoning_budget_tokens
  }
  assert.equal(await request(700), 700)
  assert.equal(await request(1024), 1536)
  assert.equal(await request(1024), 1536)
  assert.equal(await request(1024), 384)
})
