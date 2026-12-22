import { readFileSync, mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import test from "node:test"
const src = readFileSync(
  new URL("../plugins/concise-compaction.js", import.meta.url),
  "utf8",
).replace(
  'import { Plugin } from "@opencode/plugin"',
  "const Plugin={define:x=>x}",
)
const mod = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
)
const root = (process.env.XDG_STATE_HOME = mkdtempSync(join(tmpdir(), "cg-")))
test.after(() => rmSync(root, { recursive: true, force: true }))
const hooks = {}
const hook = (k, f) => (hooks[k] = f)
await mod.default.setup({
  location: { directory: root },
  session: { hook, context: () => [] },
  tool: { hook },
})
function emit(tool, input, text, exit = 0, id = "s") {
  const e = {
    sessionID: id,
    status: "completed",
    tool,
    input,
    result: { metadata: { exit }, content: [{ type: "text", text }] },
  }
  hooks["execute.after"](e)
  return e.result.content[0].text
}
const lines = Array.from(
  { length: 90 },
  (_, i) => "function handler_" + i + "() { return " + i + " }",
)
const body = lines.join("\n")
const read = (path, limit) =>
  emit(
    "read",
    { path, limit },
    "Read file " +
      path +
      ", lines 1-90\n" +
      lines.map((x, i) => i + 1 + ": " + x).join("\n"),
  )
const shell = (command, text, exit, id) =>
  emit("shell", { command }, text, exit, id)
test("read, cat, sed and delimited tail share only delivered content", () => {
  read(join(root, "migration.sql"))
  const cmd = "cat migration.sql; echo ====; tail -25 run.log"
  const log = lines.slice(0, 25)
  const one = shell(cmd, body + "\n====\n" + log.join("\n"))
  assert.match(one, /Unchanged output/)
  assert.ok(one.includes(log.join("\n")))
  const two = shell(
    cmd,
    body.replace("handler_55", "IMPORTANT_CHANGE") +
      "\n====\n" +
      log.slice(1).join("\n") +
      "\nNEW",
  )
  assert.match(two, /IMPORTANT_CHANGE/)
  assert.match(two, /24 overlapping log lines/)
  assert.ok(two.endsWith("NEW"))
  assert.ok(read("migration.sql", 80).includes("handler_55"))
  assert.equal(shell("tail -25 run.log", "rotation"), "rotation")
  assert.equal(shell("cat migration.sql", body, 0, "other"), body)
  shell("sed -n 1,90p b.ts", body)
  assert.match(read("b.ts"), /Unchanged output/)
  const stats = JSON.parse(execFileSync(process.execPath, ["stats.mjs", root]))
  assert.equal(stats.compound, 2)
  assert.equal(stats.logDeltas, 1)
  assert.ok(stats.approxTokensSaved > 0)
})
test("ambiguous separators, mutations, failures and repeated log entries remain visible", () => {
  const mixed = body + "\n====\nabc\n====\nxyz"
  assert.equal(
    shell("cat migration.sql; echo ====; tail -25 run.log", mixed),
    mixed,
  )
  assert.equal(shell("cat migration.sql; echo ====; npm test", body), body)
  assert.equal(shell("cat migration.sql", body, 1), body)
  const repeated = "same log entry\n".repeat(20)
  for (let i = 0; i < 2; i++)
    assert.equal(shell("tail -20 app.log", repeated), repeated)
})
test("retain scoped findings and classify first action", () => {
  const prior =
    "## State\n- src/a.rs validates webhook signatures\n- src/b.rs handles retries\n## Next\nCheck foo"
  const notes = mod.priorFindings(prior, "src/b.rs was edited", [
    "src/a.rs",
    "src/b.rs",
  ])
  assert.match(notes, /signatures/)
  assert.doesNotMatch(notes, /retries/)
  assert.equal(
    mod.planMatch("Run cargo test", { tool: "read", input: { path: "foo" } }),
    "diverged",
  )
  assert.equal(
    mod.planMatch("Run cargo test", {
      tool: "shell",
      input: { command: "cargo test -p sample" },
    }),
    "aligned",
  )
  assert.equal(mod.planMatch("Review changes", { tool: "read" }), "unknown")
})
test("eight actions off target produces one advisory without copying the plan", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content:
              "## Goal\nDemo\n## State\nReady\n## Next\nRun cargo test -p sample",
          },
        },
      ],
    }),
  )
  const ev = {
    sessionID: "plan",
    model: { providerID: "qwen-local" },
    messages: [{ type: "user", text: "Test the package" }],
  }
  await hooks.compaction(ev)
  shell("cat unrelated.rs", body, 0, "plan")
  const e = { sessionID: "plan", system: [] }
  hooks.context(e)
  assert.doesNotMatch(e.system[0].text, /Recent actions differ/)
  for (let i = 0; i < 7; i++)
    shell("cat unrelated" + i + ".rs", body, 0, "plan")
  e.system = []
  hooks.context(e)
  assert.match(e.system[0].text, /Recent actions differ/)
  assert.doesNotMatch(e.system[0].text, /sample/)
  e.system = []
  hooks.context(e)
  assert.doesNotMatch(e.system[0].text, /Recent actions differ/)
})
test("symlink and absolute paths share only unchanged ranges", async (t) => {
  const fs = await import("node:fs")
  const file = join(root, "real.rs")
  fs.writeFileSync(file, body)
  try {
    fs.symlinkSync(file, join(root, "alias.rs"))
  } catch (e) {
    if (e.code === "EPERM") return t.skip("symlink permission")
    throw e
  }
  read(file)
  assert.match(shell("cat alias.rs", body), /Unchanged output/)
})

test("related setup steps are recognized without matching unrelated targets", () => {
  for (const [plan, tool, input] of [
    ["Обновить OpenAPI", "grep", { pattern: "partner-api.yaml" }],
    ["Проверить процесс scripts/check.sh", "shell", { command: "ps -p 28129" }],
    ["Запустить smoke на Docker", "shell", { command: "docker ps" }],
    ["Review api.yaml", "glob", { pattern: "**/api.yaml" }],
  ])
    assert.equal(mod.planMatch(plan, { tool, input }), "aligned")
  assert.notEqual(
    mod.planMatch("Обновить OpenAPI", {
      tool: "read",
      input: { path: "notes.md" },
    }),
    "aligned",
  )
})
test("long repeats need a prior pass and matching revision, scope and session", () => {
  let t = 0
  const r = mod.runs(() => t)
  const run = (rev, ok = true, ms = 32000) => {
    r.begin("call", "session", "npm test", root, rev)
    t += ms
    return r.finish("call", ok)
  }
  assert.equal(run("a"), 0)
  assert.equal(r.take("session"), true)
  assert.equal(run("a"), 32000)
  assert.equal(run("b"), 0)
  assert.equal(run("b", false), 32000)
  assert.equal(run("b"), 0)
  r.reset("session", "три прогона подряд для стабильности")
  r.reset("session")
  assert.equal(run("b"), 0)
  assert.equal(run("b"), 0)
  r.reset("session", "check")
  assert.equal(run("b", true, 10), 0)
  assert.equal(run("b"), 0)
  assert.equal(run(undefined), 0)
})
test("git snapshot distinguishes changed content with the same dirty path", async () => {
  const { writeFileSync } = await import("node:fs")
  const dir = mkdtempSync(join(root, "repo-"))
  const git = (...args) => execFileSync("git", args, { cwd: dir })
  git("init", "-q")
  const write = (x) => writeFileSync(join(dir, "item"), x)
  write("a")
  git("add", "item")
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "test",
  )
  write("b")
  const before = await mod.revision(dir)
  assert.ok(before)
  write("c")
  assert.notEqual(before, await mod.revision(dir))
  writeFileSync(join(dir, "unknown"), "x")
  assert.equal(await mod.revision(dir), undefined)
})
test("printf separator with spaces in quoted paths and net accounting", () => {
  const cmd = "cat 'source file.ts' && printf '====\\n' && cat x.ts"
  const text = body + "\n====\n" + body
  shell(cmd, text, 0, "printf")
  assert.match(shell(cmd, text, 0, "printf"), /Unchanged output/)
  const stats = JSON.parse(execFileSync(process.execPath, ["stats.mjs", root]))
  assert.ok(stats.rangeSaved > 0)
  assert.equal(stats.unattributedChars, 0)
})
