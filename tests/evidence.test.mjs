import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs"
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
test("A zero exit cannot overrule a visible skip or a failed test", () => {
  const cmd = "cargo test -p demo"
  const ok = "test result: ok. 1 passed; 0 failed; 0 ignored"
  assert.match(mod.testEvidence(cmd, ok, 0), /REPORTED PASS/)
  assert.match(mod.testEvidence(cmd, "тест гейта пропущен\n" + ok, 0), /SKIP/)
  assert.match(mod.testEvidence(cmd, ok, 1), /FAIL/)
  assert.match(mod.testEvidence(cmd + " | tail", ok, 0), /UNVERIFIED/)
  assert.match(mod.testEvidence("pytest", "4 passed, 1 skipped", 0), /SKIP/)
  assert.match(mod.testEvidence("node --test", "# pass 8\n# fail 1", 0), /FAIL/)
  assert.match(
    mod.testEvidence(cmd, "test result: ok. 0 passed; 0 failed", 0),
    /UNVERIFIED/,
  )
})
test("Plan normalization preserves changed task numbers and explicit review", () => {
  const previous = "## Next\n- Проверить задачу 1.5 в status.ts"
  assert.match(
    mod.chooseAction("Проверить задачу 1.5 в status.ts!", previous, []).reason,
    /Repeated/,
  )
  assert(
    !mod.chooseAction("Проверить задачу 1.6 в status.ts", previous, []).reason,
  )
  assert(!mod.chooseAction("Verify A3", previous, ["A3"]).reason)
})
test("Git evidence, dirty checkout, restart and stale Next", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "guard-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const cwd = join(root, "project")
  const git = (...args) => execFileSync("git", args, { cwd })
  execFileSync("git", ["init", "-q", cwd])
  writeFileSync(join(cwd, "TASKS.md"), "- [x] A3 Ship\n- [ ] A4 Verify\n")
  git("add", "TASKS.md")
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "A4",
  )
  assert.deepEqual((await mod.gitFacts(cwd)).done, ["A3"])
  const hooks = {}
  process.env.XDG_STATE_HOME = root
  const setup = () =>
    mod.default.setup({
      location: { directory: cwd },
      session: { context: () => [], hook: (k, f) => (hooks[k] = f) },
      tool: { hook: (k, f) => (hooks[k] = f) },
    })
  await setup()
  hooks["execute.after"]({
    sessionID: "test",
    status: "completed",
    tool: "shell",
    input: { command: "cargo test -p demo" },
    result: {
      metadata: { exit: 0 },
      content: [
        {
          type: "text",
          text: "test skipped\ntest result: ok. 1 passed; 0 failed",
        },
      ],
    },
  })
  await setup()
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content:
              "## Goal\nWork\n## State\nPending\n## Next\n- Implement A3\n- Verify A4",
          },
        },
      ],
    }),
  )
  const event = {
    sessionID: "test",
    model: { providerID: "qwen-local" },
    messages: [{ type: "user", text: "Work on A3 and A4" }],
  }
  await hooks.compaction(event)
  assert.match(event.result.summary, /Git HEAD/)
  assert.match(event.result.summary, /SKIP/)
  assert.equal(event.result.summary.split("## Next\n")[1], "- Verify A4")
  writeFileSync(join(cwd, "TASKS.md"), "- [ ] A3 reopened")
  assert.deepEqual((await mod.gitFacts(cwd)).done, [])
  assert.equal(await mod.gitFacts(root), undefined)
})
