// Fixed bilingual retrieval check. Does not read the user's repository.
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  realpathSync,
} from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { performance } from "node:perf_hooks"
const root = realpathSync(mkdtempSync(join(tmpdir(), "guard-map-")))
try {
  process.env.XDG_STATE_HOME = root
  const src = readFileSync("plugins/concise-compaction.js", "utf8").replace(
    'import { Plugin } from "@opencode/plugin"',
    "const Plugin={define:x=>x}",
  )
  const mod = await import(
    "data:text/javascript;base64," + Buffer.from(src).toString("base64")
  )
  mkdirSync(join(root, ".git"))
  writeFileSync(join(root, ".git", "HEAD"), "ref: refs/heads/test")
  const paths = [
    "UserLogin",
    "PaymentBillingInvoice",
    "NetworkConnection",
    "SessionStorage",
    "Cache",
    "ErrorHandler",
    "TestRunner",
    "Permission",
    "Token",
  ]
  const queries = [
    ["авторизация", 0],
    ["оплата", 1],
    ["канал связи", 2],
    ["сеанс", 3],
    ["кэш", 4],
    ["ошибка", 5],
    ["проверка", 6],
    ["права", 7],
    ["токен", 8],
    ["money transfer", 1],
    ["sign in to account", 0],
    ["connect to host", 2],
    ["purchase order", 1],
    ["credentials", 0],
    ["exception handling", 5],
  ]
  const index = mod.projectMemory(root)
  for (const name of paths) {
    writeFileSync(join(root, name + ".ts"), "class " + name + " {}")
    index.remember(name + ".ts")
  }
  const bin = process.env.GUARD_SEARCH_BIN
  for (const mode of ["names", "index", ...(bin ? ["index+vectors"] : [])]) {
    process.env.GUARD_SEARCH_BIN = mode === "index+vectors" ? bin : ""
    const search = mod.projectMemory(root)
    const missed = []
    const times = []
    for (const [query, target] of queries) {
      const t = performance.now()
      const hit =
        mode === "names"
          ? paths.find((x) => x.toLowerCase().includes(query))
          : await search.lookup(query)
      times.push(performance.now() - t)
      if (!hit?.startsWith(paths[target])) missed.push(query)
    }
    console.log({
      mode,
      hits: queries.length - missed.length,
      total: queries.length,
      medianMs: +times.sort((a, b) => a - b)[7].toFixed(2),
      missed,
    })
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}
