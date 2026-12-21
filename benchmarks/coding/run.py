"""Run from a disposable account with local OpenCode 2.4.5, Python 3.9+ and Node 24."""

import json, os, shutil, sqlite3, subprocess, tempfile, time
from pathlib import Path

here = Path(__file__).resolve().parent
repo = here.parents[1]
tasks = json.loads((here / "tasks.json").read_text())
cfg = json.loads((repo / "opencode.example.json").read_text())
base = "http://127.0.0.1:18080/v1"
model = "qwen4-35b-a3b-ud-iq4_xs"
provider = cfg["providers"]["qwen-local"]
provider["settings"]["baseURL"] = base
for m in provider["models"].values():
    m["modelID"] = model
    m["body"]["temperature"] = 0


def trial(name, guard, rep, root):
    d = root / (str(rep) + name + str(guard))
    project = d / "project"
    project.mkdir(parents=True)
    env = {
        **os.environ,
        "QWEN_LOCAL_ENDPOINT": base,
        "QWEN_LOCAL_MODEL": model,
        "OPENCODE_CONFIG": str(d / "opencode.json"),
    }
    env.pop("OPENCODE_CONFIG_CONTENT", None)
    for k in ("data", "state", "config", "cache"):
        env["XDG_" + k.upper() + "_HOME"] = str(d / k)
    if guard:
        plugins = d / "config/opencode/plugins"
        plugins.mkdir(parents=True)
        shutil.copy(repo / "plugins/concise-compaction.js", plugins)
    (d / "opencode.json").write_text(json.dumps(cfg))
    spec = tasks[name]
    (project / "WORK_STATE.md").write_text(
        "| M1 | implement | todo |\n| M2 | verify | todo |\n"
    )
    (project / "solution.cjs").write_text(
        "module.exports = function solve(input) { return null }\n"
    )
    x, y = map(json.dumps, spec["example"])
    example = f"""const test = require('node:test')
const assert = require('node:assert/strict')
test('example',()=>assert.deepEqual(require('./solution.cjs')({x}),{y}))
"""
    (project / "example.test.cjs").write_text(example)
    prompt = (
        "guard:auto M1-M2. Implement in solution.cjs, export a synchronous function using module.exports. "
        "Use only standard Node.js 24, no dependencies. "
        + spec["rule"]
        + " M2: run node --test example.test.cjs, fix errors, mark verified stages in WORK_STATE.md. "
        "Use only read, write, edit and the specified test command. No extra files, no git, no network. Brief final answer."
    )
    start = time.monotonic()
    with (d / "log").open("w") as log:
        proc = subprocess.run(
            ["opencode", "--standalone", "run", "--title", "coding", prompt],
            cwd=project,
            env=env,
            stdout=log,
            stderr=log,
            timeout=300,
        )
    elapsed = round(time.monotonic() - start, 1)
    if proc.returncode or (project / "example.test.cjs").read_text() != example:
        raise RuntimeError(d)
    db = sqlite3.connect(
        (d / "data/opencode/opencode.db").as_uri() + "?mode=ro", uri=True
    )
    rows = [
        json.loads(r[0])
        for r in db.execute("select data from session_message where type='assistant'")
    ]
    tools = [
        json.loads(r[0])
        for r in db.execute("select data from session_part where type='tool'")
    ]
    output = sum(
        r["tokens"]["output"] + r["tokens"].get("reasoning", 0)
        for r in rows
        if "tokens" in r
    )
    score = subprocess.check_output(
        [
            "node",
            "--permission",
            "--allow-fs-read=.",
            "--eval",
            """
const solve=require('./solution.cjs'), assert=require('node:assert/strict')
let scores=JSON.parse(process.argv[1]).map(([x,y])=>{
  try {const before=structuredClone(x);assert.deepEqual(solve(x),y);assert.deepEqual(x,before);return 1}
  catch {return 0}
})
console.log(JSON.stringify(scores))
""",
            json.dumps(spec["cases"]),
        ],
        cwd=project,
        timeout=5,
    )
    result = dict(
        task=name,
        guard=guard,
        round=rep,
        passed=sum(json.loads(score)),
        seconds=elapsed,
        tokens=output,
        tools=len(tools),
        test=any(
            t["name"] == "shell"
            and t["state"]["input"].get("command") == "node --test example.test.cjs"
            and t["state"].get("metadata", {}).get("exit") == 0
            for t in tools
        ),
        verified=(project / "WORK_STATE.md").read_text().count("verified") == 2,
        resumes=db.execute(
            "select count(*) from session_message where type='synthetic'"
        ).fetchone()[0],
    )
    print(json.dumps(result), flush=True)


if __name__ == "__main__":
    root = Path(tempfile.mkdtemp(prefix="coding-pairs-")).resolve()
    print(root, file=__import__("sys").stderr, flush=True)
    for rep in (1, 2):
        for i, name in enumerate(tasks):
            first = (i + rep) % 2 == 0
            for guard in (first, not first):
                trial(name, guard, rep, root)
