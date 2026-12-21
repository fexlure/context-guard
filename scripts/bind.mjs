// Explicit, local opt-in. A session started above the project may use only this subtree.
import { DatabaseSync } from "node:sqlite"
import {
  mkdirSync,
  realpathSync,
  writeFileSync,
  renameSync,
  statSync,
  rmSync,
} from "node:fs"
import { dirname, resolve } from "node:path"
import { homedir } from "node:os"
import { bindingFile, projectMemory } from "../plugins/concise-compaction.js"
const [database, id, folder] = process.argv.slice(2)
if (!database || !id || !folder)
  throw Error(
    "Usage: XDG_STATE_HOME=... node scripts/bind.mjs DATABASE SESSION_ID PROJECT_OR_--remove",
  )
const output = bindingFile(id)
if (!output) throw Error("Check XDG_STATE_HOME and session ID")
if (folder === "--remove") {
  rmSync(output, { force: true })
  process.exit(0)
}
const db = new DatabaseSync(database, { readOnly: true })
const session = db
  .prepare("SELECT directory FROM session_v2 WHERE id=?")
  .get(id)
if (!session) throw Error("Unknown session")
const root = realpathSync(session.directory),
  path = realpathSync(folder)
if (
  !path.startsWith(root + "/") ||
  !statSync(path).isDirectory() ||
  path === homedir()
)
  throw Error("Select a project below the session directory")
const files = db
  .prepare(
    `select distinct coalesce(json_extract(data,'$.state.input.filePath'),json_extract(data,'$.state.input.path')) as file from session_part where session_id=? and type='tool' and json_extract(data,'$.name') in ('read','write','edit') and json_extract(data,'$.state.status')='completed'`,
  )
  .all(id)
db.close()
const observed = files.filter(
  ({ file }) =>
    typeof file === "string" && resolve(root, file).startsWith(path + "/"),
)
if (!observed.length) throw Error("No observed files in project")
const index = projectMemory(path, id)
if (!index) throw Error("Memory disabled")
for (const { file } of observed) {
  try {
    index.remember(resolve(root, file))
  } catch (e) {
    if (e.code !== "ENOENT") throw e
  }
}
mkdirSync(dirname(output), { recursive: true, mode: 0o700 })
const tmp = output + "." + process.pid
writeFileSync(tmp, JSON.stringify({ path }), { flag: "wx", mode: 0o600 })
renameSync(tmp, output)
console.log("Bound one session. Previously observed paths:", observed.length)
