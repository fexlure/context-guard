// Local read-only replay on Node 24. No model calls, no execution of recorded commands.
import { DatabaseSync } from "node:sqlite"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
const [path, id, end] = process.argv.slice(2)
if (!path || !id?.startsWith("ses_"))
  throw Error("Usage: node scripts/replay.mjs DATABASE SESSION_ID [END_SEQ]")
delete process.env.XDG_STATE_HOME
const db = new DatabaseSync(path, { readOnly: true })
const rows = db
  .prepare(
    "select id,type,data,seq from session_message where session_id=? and seq<=? order by seq",
  )
  .all(id, Number(end || Number.MAX_SAFE_INTEGER))
const parts = db.prepare(
  "select data from session_part where message_id=? and type='tool' order by ordinal",
)
const file = "plugins/concise-compaction.js"
const mock =
  "## Goal\nSDK\n## State\nWIP\n## Next\nRe-run go test because 4 failed"
globalThis.fetch = async () =>
  Response.json({
    choices: [{ finish_reason: "stop", message: { content: mock } }],
  })
for (const version of ["off", "1.0.0", "1.2.0", "2.0.2", "candidate"]) {
  const src = (
    version === "candidate"
      ? readFileSync(file, "utf8")
      : execFileSync(
          "git",
          ["show", "v" + (version === "off" ? "1.0.0" : version) + ":" + file],
          { encoding: "utf8" },
        )
  ).replace(
    'import { Plugin } from "@opencode/plugin"',
    "const Plugin={define:x=>x}",
  )
  const mod = await import(
    "data:text/javascript;base64," + Buffer.from(src).toString("base64")
  )
  const h = {},
    hook = (k, f) => (h[k] = f)
  if (version !== "off")
    await mod.default.setup({
      session: { hook, context: () => [] },
      tool: { hook },
    })
  const sessionID = "replay",
    messages = [],
    wire = [],
    checks = []
  let chars = 0,
    delivered = 0,
    hintChars = 0,
    after = 0,
    calls = 0,
    total = 0,
    windows = 0,
    rewrites = 0,
    suffixChars = 0,
    previous = []
  for (const row of rows) {
    const msg = { ...JSON.parse(row.data), type: row.type }
    if (row.type === "user" && !msg.metadata?.source)
      await h.prompt?.({ sessionID, prompt: msg.text })
    if (row.type === "assistant") {
      const ev = { sessionID, messages, system: [], agent: "build" }
      await h.context?.(ev)
      hintChars += ev.system.reduce((n, x) => n + (x.text?.length || 0), 0)
      msg.content = parts.all(row.id).map((x) => JSON.parse(x.data))
      for (const { name, state, id } of msg.content) {
        if (state.status !== "completed") continue
        const result = structuredClone(state)
        const input = state.input || {}
        const body = () =>
          typeof result.content === "string"
            ? result.content
            : result.content?.map?.((x) => x.text || "").join("\n") || ""
        chars += body().length
        calls++
        h["execute.after"]?.({
          id,
          sessionID,
          tool: name,
          input,
          status: state.status,
          result,
        })
        wire.push(
          {
            role: "assistant",
            tool_calls: [
              { id, function: { name, arguments: JSON.stringify(input) } },
            ],
          },
          { role: "tool", tool_call_id: id, content: body() },
        )
        delivered += body().length
        after += body().length
      }
      const copy = wire.map((x) => ({ ...x }))
      total +=
        after - (version === "off" ? 0 : (mod.projectContext?.(copy) ?? 0))
      const current = copy
        .filter((m) => m.role === "tool")
        .map((m) => m.content)
      const idx = previous.findIndex((value, i) => value !== current[i])
      if (idx >= 0) {
        rewrites++
        for (let i = idx; i < previous.length; i++)
          suffixChars += current[i].length
      }
      previous = current
      windows++
    }
    if (row.type === "compaction" || row.type === "idle") {
      const e = {
        sessionID,
        model: { providerID: "qwen-local" },
        messages: [...messages],
      }
      await h.compaction?.(e)
      const s = e.result?.summary ?? ""
      checks.push({
        seq: row.seq,
        pending: s.match(/go test @ .*? PENDING/g)?.length || 0,
        failedBackground: s.match(/go test @ .*? FAIL .*sh_/g)?.length || 0,
        python13: s.includes("13 passed"),
        interrupted: s.includes("Interrupted write"),
        incorrectNext: s.includes("Re-run go test because 4 failed"),
      })
      if (row.type === "compaction") {
        messages.length = 0
        previous = []
        wire.length = 0
        after = 0
        if (s) messages.push({ type: "compaction", summary: s })
      }
    } else messages.push(msg)
  }
  console.log(
    JSON.stringify({
      version,
      chars,
      delivered,
      hintChars,
      calls,
      windows,
      total,
      rewrites,
      suffixChars,
      checks,
    }),
  )
}
db.close()
