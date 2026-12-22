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
test("restart restores historical jobs, without treating stale PIDs as live", () => {
  const shell = (command, metadata, content) => ({
    role: "assistant",
    content: [
      {
        type: "tool",
        name: "shell",
        state: { status: "completed", input: { command }, metadata, content },
      },
    ],
  })
  const history = [
    shell(
      "cd 'sdk/go' && go test ./... | tail",
      { status: "running", shellID: "sh_11" },
      "",
    ),
    shell("cd sdk/python && pytest", { exit: 0 }, "13 passed"),
    shell("node --test", { status: "running", shellID: "sh_12" }, ""),
    {
      type: "synthetic",
      metadata: {
        source: "shell",
        shellID: "sh_11",
        exit: 0,
        state: "completed",
      },
      text: "FAIL\tpackage",
    },
  ]
  const jobs = m.recoverJobs(history, "/tmp/demo")
  assert.equal(jobs.length, 3)
  assert.match(jobs.find((j) => j.id === "sh_11").result, /^FAIL/)
  assert.match(jobs.find((j) => j.id === "sh_12").result, /UNKNOWN/)
  assert.match(
    jobs.find((j) => j.label.includes("sdk/python")).result,
    /13 passed/,
  )
  assert.equal(m.recoverJobs([{ role: "user", text: "FAIL" }]).length, 0)
})
test("compiler errors survive shell exit zero and preserve every source location", () => {
  const detail = "  Invalid types between source and destination".repeat(4)
  const log =
    Array.from(
      { length: 25 },
      (_, i) => "src/app.ts(" + i + ",1): error TS2345: invalid\n" + detail,
    ).join("\n") + "\nexit: 2"
  const short = m.compilerLog(log)
  assert.ok(short.length < log.length / 2)
  assert.equal(short.match(/error TS2345/g).length, 25)
  assert.ok(short.includes(detail))
  assert.match(
    m.testEvidence('npx tsc --noEmit; echo "exit: $?"', log, 0),
    /FAIL.*printed exit 2.*TS2345/,
  )
  assert.match(m.testEvidence("npx tsc | tail", "", 0), /UNVERIFIED/)
  assert.match(m.testEvidence("npx tsc", "", 0), /BUILD OK/)
  assert.equal(m.testEvidence("cat >file <<EOF\npytest\nEOF", "", 0), undefined)
})
test("an older web excerpt stays identical through unrelated turns", () => {
  const wire = []
  const add = (name, term, content) => {
    const id = String(wire.length)
    wire.push(
      {
        role: "assistant",
        tool_calls: [
          { id, function: { name, arguments: JSON.stringify({ path: term }) } },
        ],
      },
      { role: "tool", tool_call_id: id, content },
    )
  }
  add(
    "webfetch",
    "target",
    "unrelated ".repeat(1200) + "target useful value " + "footer ".repeat(1800),
  )
  add("read", "target", "one")
  add("read", "target", "two")
  const project = () => {
    const copy = structuredClone(wire)
    m.projectContext(copy)
    return copy[1].content
  }
  const first = project()
  for (let i = 0; i < 8; i++) add("read", "footer", "more")
  assert.equal(first, project())
  assert.match(first, /target useful value/)
  assert.match(first, /excerpt/)
})
test("exact requirement path boundaries", () => {
  assert.ok(m.matchesTarget("/root/src/app.ts", "src/app.ts"))
  assert.ok(!m.matchesTarget("/root/notapp.ts", "app.ts"))
  assert.ok(!m.matchesTarget("/root/lib/app.ts", "src/app.ts"))
})
test("a folder binding cannot expose sibling files, other sessions or stale content", async (t) => {
  const root = temp(t),
    id = "ses_local",
    path = join(root, "project")
  mkdirSync(path)
  const file = m.bindingFile(id)
  mkdirSync(join(root, "guard-bindings"))
  writeFileSync(file, JSON.stringify({ path }))
  writeFileSync(join(path, "billing.ts"), "class PaymentHandler {}")
  writeFileSync(join(root, "secret.ts"), "class OtherInvoice {}")
  const index = m.sessionProject(root, id).index
  index.remember(join(path, "billing.ts"))
  index.remember(join(root, "secret.ts"))
  const hits = await m.sessionProject(root, id).index.lookup("оплата")
  assert.match(hits, /PaymentHandler/)
  assert.doesNotMatch(hits, /OtherInvoice/)
  assert.equal(
    await m.sessionProject(root, "ses_other").index.lookup("оплата"),
    "",
  )
  writeFileSync(join(path, "billing.ts"), "")
  assert.equal(await index.lookup("оплата"), "")
})
test("path and symbol matches outrank imports", () => {
  const items = ["app.ts", "transport.ts", "router.ts"].map((path, i) => ({
    path,
    symbols: i === 2 ? ["TransportChannel"] : [],
    imports: i === 0 ? ["transport"] : [],
  }))
  assert.deepEqual(
    m.rank("канал связи", items).map((x) => x.path),
    ["transport.ts", "router.ts", "app.ts"],
  )
})
test("protocols and versions are not requirements", () => {
  const noise =
    "X25519 CMV1 PBKDF2 6.1 SHA256 SHA-256 ES2022 V24 V1 PKCS8 HKDFSHA256 N-1"
  assert.deepEqual(m.requirementIds(noise), [])
  assert.deepEqual(
    m.requirementIds("Задача A3 и FR-08, TASK-7, NFR-02, SHA-256, V24"),
    ["A3", "FR-08", "TASK-7", "NFR-02"],
  )
})
test("preserve latest deliverable across compactions and replace it on a new request", async (t) => {
  temp(t)
  const h = await setup()
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: "## Goal\nTest\n## State\nDraft\n## Next\nCheck SDK",
          },
        },
      ],
    }),
  )
  async function compact(messages) {
    const e = { sessionID, model: { providerID: "qwen-local" }, messages }
    await h.compaction(e)
    return e.result.summary
  }
  const first = await compact([
    { type: "user", text: "FR-01" },
    { type: "user", text: "Сделай мессенджер на Go и React" },
    {
      role: "user",
      metadata: { source: "shell" },
      content: "X25519 6.1 FR-99",
    },
  ])
  assert.match(first, /Сделай мессенджер/)
  assert.doesNotMatch(first, /Requirements to verify|FR-99/)
  const next = await compact([{ type: "compaction", summary: first }])
  assert.match(next, /Сделай мессенджер/)
  const changed = await compact([
    { type: "compaction", summary: next },
    { type: "user", text: "Теперь задача A4" },
  ])
  assert.match(changed, /Requirements to verify .*A4/)
  assert.doesNotMatch(changed, /Сделай мессенджер/)
})
test("an older Guard checklist cannot reintroduce bogus requirement IDs", () => {
  const prompt = m.checkpointInput([
    {
      type: "compaction",
      summary:
        "## Goal\nDeliver app\nRequirements to verify (IDs only, no inferred completion): SHA256, V24\n## Next\nBuild",
    },
  ])
  assert.doesNotMatch(prompt, /SHA256|V24/)
  assert.match(prompt, /Deliver app/)
})

test("empty, partial and simulated runs cannot verify browser behaviour", () => {
  assert.match(
    m.testEvidence("go test ./...", "? demo [no test files]", 0),
    /NO TESTS/,
  )
  assert.match(m.testEvidence("pytest", "no tests ran", 5), /NO TESTS/)
  assert.match(
    m.testEvidence(
      "go test -v ./...",
      "--- PASS: A (0s)\n? foo [no test files]",
      0,
    ),
    /PARTIAL/,
  )
  assert.match(
    m.testEvidence("node e2e-test.mjs", "PASS: 2 clients", 0),
    /script.*UNVERIFIED/,
  )
  assert.match(
    m.testEvidence("npx playwright test", "2 passed (1s)", 0),
    /playwright.*REPORTED PASS/,
  )
  assert.match(
    m.testEvidence("npx playwright test --list", "2 passed", 0),
    /UNVERIFIED/,
  )
  assert.match(
    m.testEvidence("npm test", "Tests: 2 failed, 4 passed", 0),
    /FAIL/,
  )
})
test("review separates requirements from recommendations and rejects unsupported claims", async (t) => {
  const h = await setup(temp(t))
  const messages = [{ type: "user", text: "1. Реализуй a.go\n2. Добавь b.tsx" }]
  const context = () => {
    const e = { sessionID, messages, system: [] }
    h.context(e)
    return e.system.map((x) => x.text).join()
  }
  context()
  const run = (tool, input, text) =>
    h["execute.after"]({
      sessionID,
      tool,
      status: "completed",
      input,
      result: { metadata: { exit: 0 }, content: [{ type: "text", text }] },
    })
  run("write", { path: "a.go" }, "")
  run("shell", { command: "go test ./..." }, "? demo [no test files]")
  run("shell", { command: "node e2e-test.mjs" }, "PASS: simulated")
  const s = context()
  assert.match(s, /#1 edit seen/)
  assert.match(s, /#2 unverified/)
  assert.match(s, /optional/)
  assert.match(s, /NO TESTS/)
  assert.match(s, /script/)
  assert.doesNotMatch(s, /Реализуй/)
  run("shell", { command: "npx playwright test" }, "3 passed")
  assert.match(context(), /playwright.*REPORTED PASS/)
  run("edit", { path: "b.tsx" }, "")
  assert.doesNotMatch(context(), /REPORTED PASS/)
  h.prompt({ sessionID })
  assert.equal(context(), "")
})
test("postflight flags conflicting claims and keeps private text out of reports", async (t) => {
  const root = temp(t)
  const h = {},
    hook = (k, f) => (h[k] = f)
  await m.default.setup({
    location: { directory: root },
    session: {
      hook,
      context: async () => [
        {
          type: "assistant",
          content: [
            {
              type: "text",
              text: "Тесты прошли. Проверил в браузере. PRIVATE",
            },
          ],
        },
      ],
    },
    tool: { hook },
  })
  h["execute.after"]({
    sessionID,
    tool: "shell",
    status: "completed",
    input: { command: "pytest" },
    result: {
      metadata: { exit: 1 },
      content: [{ type: "text", text: "1 failed PRIVATE" }],
    },
  })
  await h["experimental.idle"]({ sessionID, background: [] })
  const dir = join(root, "guard-reviews"),
    raw = readFileSync(join(dir, readdirSync(dir)[0]), "utf8")
  assert.doesNotMatch(raw, /PRIVATE/)
  assert.deepEqual(JSON.parse(raw).gaps, [
    "no-confirmed-pass",
    "incomplete-or-conflicting-results",
    "browser-run-unconfirmed",
    "failing-suite",
  ])
  assert.deepEqual(
    m.claimGaps("Не все тесты прошли. Не проверял в браузере.", []),
    [],
  )
  assert.deepEqual(
    m.claimGaps("All tests passed", ["pytest REPORTED PASS"]),
    [],
  )
})
test("negative test names count only on a fresh passing run", () => {
  const jobs = m.recoverJobs([
    {
      type: "assistant",
      content: [
        {
          name: "shell",
          type: "tool",
          state: {
            status: "completed",
            input: { command: "go test -v" },
            metadata: { exit: 0 },
            content: "--- PASS: TestInvalidName (0.01s)",
          },
        },
      ],
    },
  ])
  assert.equal(jobs[0].negative, true)
})
test("an explicit test target links only its own checklist item", async (t) => {
  const h = await setup(temp(t))
  const ev = {
    sessionID,
    system: [],
    messages: [{ type: "user", text: "- Check alpha.py\n- Check beta.py" }],
  }
  h.context(ev)
  h["execute.after"]({
    sessionID,
    tool: "shell",
    status: "completed",
    input: { command: "pytest alpha.py" },
    result: {
      metadata: { exit: 0 },
      content: [{ type: "text", text: "3 passed" }],
    },
  })
  h.context(ev)
  const text = ev.system.at(-1).text
  assert.match(text, /#1 unverified \/ pytest REPORTED PASS/)
  assert.doesNotMatch(text, /#2 unverified \//)
})

test("stale suites collapse to one line, current failures and running jobs survive", () => {
  const stale = Array.from({ length: 24 }, (_, i) => ({
    label: "cargo test @ demo #" + i,
    result: "FAIL (0 passed, 9 failed)",
    stale: true,
  }))
  assert.equal(
    m.jobNotes(stale),
    "\nTests: stale after edits. No current result.",
  )
  assert.doesNotMatch(
    m.nextStep("cargo test because 9 failed", stale, ""),
    /9 failed/,
  )
  const active = { label: "go test @ demo #new", result: "PENDING", id: "sh_3" }
  const fail = {
    label: "cargo test @ demo #bad",
    result: "FAIL (0 passed, 2 failed, 0 reported skips)",
  }
  const ok = {
    label: "pytest @ demo #ok",
    result: "REPORTED PASS (4 passed, 0 failed)",
  }
  const note = m.jobNotes([...stale, fail, ok, active])
  assert.match(note, /PENDING sh_3/)
  assert.match(note, /FAIL \(0 passed, 2 failed\)/)
  assert.match(note, /REPORTED PASS/)
  assert.doesNotMatch(note, /9 failed|inputs may have changed/)
  assert.equal(note.trim().split("\n").length, 1)
})

test("three wrapped compactions never turn the last checkpoint into the user goal", async (t) => {
  temp(t)
  const h = await setup()
  const wrap = (summary) => ({
    role: "user",
    content: [
      {
        type: "text",
        text:
          "<conversation-checkpoint>Historical record <summary>" +
          summary +
          "</summary><recent-context>tool data</recent-context></conversation-checkpoint>",
      },
    ],
  })
  let summary =
    "## Goal\nBoard\n## State\n- M1 closed\nTest ledger (historical):\nOLD_SUITE\nUser checklist (evidence only):\nunverified: - A9\nLatest user request (quoted, verify before acting): Implement FR-08\nPlan fingerprint OLD_HASH\n## Next\nBuild board"
  const prompts = []
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    prompts.push(JSON.parse(opts.body).messages[1].content)
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content:
              "## Goal\nBoard\n## State\n- M1 closed\n## Next\nBuild board",
          },
        },
      ],
    })
  })
  for (let i = 0; i < 3; i++) {
    const e = {
      sessionID,
      model: { providerID: "qwen-local" },
      messages: [wrap(summary)],
    }
    await h.compaction(e)
    summary = e.result.summary
    assert.match(summary, /Implement FR-08/)
    assert.doesNotMatch(
      summary,
      /conversation-checkpoint|User checklist|OLD_SUITE|OLD_HASH|tool data/,
    )
  }
  assert.equal(prompts.length, 3)
  for (const prompt of prompts) {
    assert.match(prompt, /Build board/)
    assert.match(prompt, /Implement FR-08/)
    assert.doesNotMatch(
      prompt,
      /conversation-checkpoint|User checklist|OLD_SUITE|OLD_HASH|tool data/,
    )
  }
})
