import { copyFileSync } from "node:fs"
copyFileSync("build/concise-compaction.js", "plugins/concise-compaction.js")
copyFileSync("build/start.mjs", "start.mjs")
