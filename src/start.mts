// Run from the target project. Never put API credentials in the model ID.
import { spawn } from "node:child_process"
import {
  copyFileSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"

const [model, size, ...args] = process.argv.slice(2)
const context = Number(size)
if (!model || !Number.isSafeInteger(context) || context < 16384) {
  console.error(
    "Usage: node start.mjs MODEL_ID CONTEXT [OpenCode options] (minimum 16384 for this preset)",
  )
  process.exit(2)
}
const url = new URL(
  process.env.QWEN_LOCAL_ENDPOINT || "http://127.0.0.1:8080/v1",
)
if (
  !["http:", "https:"].includes(url.protocol) ||
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
  url.username ||
  url.password ||
  url.search ||
  url.hash
)
  throw Error("Use a loopback API URL without credentials, query or fragment")
const endpoint = url.href.replace(/\/+$/, "")
type Entry = {
  modelID: string
  name: string
  body?: Record<string, unknown>
  limit: { context: number; input: number; output: number }
}
type Profile = {
  providers: Record<
    string,
    {
      name: string
      settings: { baseURL: string }
      models: Record<string, Entry>
    }
  >
}
const preset = process.env.GUARD_PRESET || "qwen"
if (!["qwen", "generic"].includes(preset))
  throw Error("Expected GUARD_PRESET=qwen or generic")
const config: Profile = JSON.parse(
  readFileSync(new URL("./opencode.example.json", import.meta.url), "utf8"),
)
const provider = config.providers["qwen-local"]
provider.settings.baseURL = endpoint
if (preset === "generic") provider.name = "Local API"
for (const entry of Object.values(provider.models)) {
  if (preset === "generic") {
    entry.name = model + (entry.name.endsWith("summary") ? " summary" : "")
    delete entry.body
  }
  entry.modelID = model
  entry.limit.context = context
  entry.limit.input = context - entry.limit.output
}
const profile = mkdtempSync(join(tmpdir(), "context-guard-"))
try {
  mkdirSync(join(profile, "plugins"))
  copyFileSync(
    new URL("./plugins/concise-compaction.js", import.meta.url),
    join(profile, "plugins", "concise-compaction.js"),
  )
  const cfg = join(profile, "opencode.json")
  writeFileSync(cfg, JSON.stringify(config), { mode: 0o600 })
  const env: NodeJS.ProcessEnv = {
    GUARD_PRESET: preset,
    GUARD_PROVIDER_ID: "qwen-local",
    ...process.env,
    OPENCODE_CONFIG: cfg,
    OPENCODE_CONFIG_DIR: profile,
    QWEN_LOCAL_ENDPOINT: endpoint,
    QWEN_LOCAL_MODEL: model,
  }
  delete env.OPENCODE_CONFIG_CONTENT
  for (const key of ["CONFIG", "STATE", "CACHE", "DATA"])
    env["XDG_" + key + "_HOME"] = join(
      homedir(),
      ".qwen-guard",
      key.toLowerCase(),
    )
  const child = spawn(
    process.env.OPENCODE_BIN || "opencode",
    ["--standalone", ...args],
    { env, stdio: "inherit" },
  )
  process.exitCode = await new Promise<number>((resolve, reject) => {
    child.once("error", reject)
    child.once("exit", (code) => resolve(code ?? 1))
  })
} finally {
  rmSync(profile, { recursive: true, force: true })
}
