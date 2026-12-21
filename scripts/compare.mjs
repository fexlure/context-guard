// Sends only the generated fixture below to a loopback OpenAI-compatible server.
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { performance } from "node:perf_hooks"
import assert from "node:assert/strict"
delete process.env.XDG_STATE_HOME
const endpoint = process.env.QWEN_LOCAL_ENDPOINT || "http://127.0.0.1:18080/v1"
assert.match(endpoint, /^http:\/\/(127\.0\.0\.1|localhost):\d+\/v1$/)
process.env.QWEN_LOCAL_ENDPOINT = endpoint
const model =
  process.env.QWEN_LOCAL_MODEL ??
  (await (await fetch(endpoint + "/models")).json()).data[0].id
const file = "plugins/concise-compaction.js"
const versions = {
  off: null,
  v1: execFileSync("git", ["show", "v1.2.0:" + file], { encoding: "utf8" }),
  v2: readFileSync(file, "utf8"),
}
const task =
  "Read the diagnostic output. Return only the failing test name and expected and actual integer values, separated by spaces. No markdown."
const tools = [
  {
    type: "function",
    function: {
      name: "shell",
      description: "Run command",
      parameters: {
        type: "object",
        properties: { command: { type: "string" } },
      },
    },
  },
]
async function trial(name, iteration) {
  const hooks = {},
    hook = (key, fn) => (hooks[key] = fn)
  if (versions[name]) {
    const src = versions[name].replace(
      'import { Plugin } from "@opencode/plugin"',
      "const Plugin={define:x=>x}",
    )
    const m = await import(
      "data:text/javascript;base64," + Buffer.from(src).toString("base64")
    )
    await m.default.setup({ tool: { hook }, session: { hook } })
  }
  const sessionID = "bench",
    messages = [{ role: "user", content: task }]
  const command = "node --test"
  const target = ["checkInvoice", "checkSession", "checkRoute"][iteration]
  const value = 31 + iteration
  const lines = Array.from(
    { length: 260 },
    (_, i) => "✔ passes scenario " + i + " (" + ((i % 13) + 1) + " ms)",
  )
  lines.splice(
    99,
    0,
    "FAIL " + target,
    "expected " + value,
    "actual " + (value + 1),
  )
  const content = lines.join("\n") + "\n# pass 260\n# fail 1"
  const event = {
    sessionID,
    tool: "shell",
    status: "completed",
    input: { command },
    result: {
      metadata: { exit: 1 },
      content: [{ type: "text", text: content }],
    },
  }
  const start = performance.now()
  await hooks["execute.after"]?.(event)
  messages.push(
    {
      role: "assistant",
      content: null,
      tool_calls: [
        {
          id: "call_diag",
          type: "function",
          function: { name: "shell", arguments: JSON.stringify({ command }) },
        },
      ],
    },
    {
      role: "tool",
      tool_call_id: "call_diag",
      content: event.result.content[0].text,
    },
  )
  const context = { sessionID, system: [], messages }
  await hooks.context?.(context)
  if (context.system.length)
    messages.unshift({
      role: "system",
      content: context.system.map((x) => x.text).join("\n"),
    })
  const body = {
    model,
    messages,
    tools,
    tool_choice: "none",
    temperature: 0,
    max_tokens: 96,
    chat_template_kwargs: { enable_thinking: false },
    reasoning_budget_tokens: 0,
  }
  const ev = {
    sessionID,
    kind: "primary",
    request: new Request(endpoint + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  }
  await hooks["http.request"]?.(ev)
  const response = await fetch(ev.request, {
    signal: AbortSignal.timeout(60000),
  })
  if (!response.ok) throw Error("HTTP " + response.status)
  const result = await response.json()
  const answer = result.choices[0].message.content.trim()
  const row = {
    name,
    iteration,
    ms: Math.round(performance.now() - start),
    input: result.usage.prompt_tokens,
    output: result.usage.completion_tokens,
    exact: answer === target + " " + value + " " + (value + 1),
    answer,
  }
  console.log(JSON.stringify(row))
}
const order = Object.keys(versions)
for (let i = 0; i < 3; i++) {
  for (const name of order) await trial(name, i)
  order.push(order.shift())
}
