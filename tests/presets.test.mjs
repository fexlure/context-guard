import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import test from "node:test"
const src = readFileSync(
  new URL("../plugins/concise-compaction.js", import.meta.url),
  "utf8",
).replace(
  'import { Plugin } from "@opencode/plugin"',
  "const Plugin={define:x=>x}",
)
for (const preset of ["generic", "qwen"])
  test(preset + " summary request", async (t) => {
    process.env.GUARD_PRESET = preset
    process.env.GUARD_PROVIDER_ID = "local-test"
    process.env.QWEN_LOCAL_MODEL = "example-model"
    process.env.QWEN_LOCAL_ENDPOINT = "http://127.0.0.1:8080/v1"
    const mod = await import(
      "data:text/javascript;base64," +
        Buffer.from(src).toString("base64") +
        "#" +
        preset
    )
    const hooks = {}
    await mod.default.setup({
      tool: { hook: () => {} },
      session: { context: () => [], hook: (name, fn) => (hooks[name] = fn) },
    })
    let body
    t.mock.method(globalThis, "fetch", async (_, opts) => {
      body = JSON.parse(opts.body)
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: "## Goal\nx\n## State\ny\n## Next\nz" },
          },
        ],
      })
    })
    const event = {
      sessionID: "test",
      model: { providerID: "local-test" },
      messages: [{ type: "user", text: "test" }],
    }
    await hooks.compaction(event)
    assert(event.result.metadata.localCompact)
    assert.equal(body.model, "example-model")
    assert.equal("reasoning_budget_tokens" in body, preset === "qwen")
    assert.equal("chat_template_kwargs" in body, preset === "qwen")
  })
