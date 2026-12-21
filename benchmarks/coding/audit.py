"""Rescore first submissions offline. Arguments: temporary directory and JSONL path."""

import json
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

tasks = json.loads(Path(__file__).with_name("tasks.json").read_text())
judge = """
const assert = require('node:assert/strict')
const solve = require('./solution.cjs')
const failed = []
JSON.parse(process.argv[1]).forEach(([input, expected], index) => {
  const snapshot = structuredClone(input)
  try {
    assert.deepEqual(solve(input), expected)
    assert.deepEqual(input, snapshot)
  } catch {
    failed.push(index + 1)
  }
})
console.log(JSON.stringify(failed))
"""


def score(source, cases):
    with tempfile.TemporaryDirectory() as work:
        Path(work, "solution.cjs").write_text(source)
        result = subprocess.run(
            [
                "node",
                "--permission",
                "--allow-fs-read=.",
                "-e",
                judge,
                json.dumps(cases),
            ],
            cwd=work,
            capture_output=True,
            timeout=5,
        )
        if result.returncode:
            raise RuntimeError("Cannot load submission")
        return json.loads(result.stdout)


def audit(root, row):
    run = root / (str(row["round"]) + row["task"] + str(row["guard"]))
    path = run / "data/opencode/opencode.db"
    db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    records = db.execute(
        "SELECT data FROM session_part WHERE type='tool' ORDER BY time_created, ordinal"
    )
    tools = [json.loads(data) for (data,) in records]
    writes = []
    tests = []
    for i, tool in enumerate(tools):
        state = tool["state"]
        args = state.get("input", {})
        if state["status"] != "completed":
            continue
        if (
            tool["name"] in ("write", "edit")
            and Path(args.get("path", "")).name == "solution.cjs"
        ):
            writes.append((i, tool["name"], args))
        if tool["name"] == "shell" and "node --test example.test.cjs" in args.get(
            "command", ""
        ):
            tests.append((i, state.get("metadata", {}).get("exit")))
    _, kind, first = writes[0]
    source = first.get("content") if kind == "write" else first.get("newString")
    if (
        kind == "edit"
        and first.get("oldString", "").strip()
        != "module.exports = function solve(input) { return null }"
    ):
        source = None
    cases = tasks[row["task"]]["cases"]
    row["first_failed"] = score(source, cases) if source else None
    row["final_failed"] = score((run / "project/solution.cjs").read_text(), cases)
    assert row["passed"] == len(cases) - len(row["final_failed"])
    row["tested_after_edit"] = bool(
        tests and tests[-1][1] == 0 and tests[-1][0] > writes[-1][0]
    )
    row["compactions"] = db.execute(
        "SELECT count(*) FROM session_message WHERE type='compaction'"
    ).fetchone()[0]
    row["review"] = bool(list((run / "state/guard-reviews").glob("*.json")))
    db.close()
    return row


if __name__ == "__main__":
    for line in Path(sys.argv[2]).read_text().splitlines():
        print(json.dumps(audit(Path(sys.argv[1]).resolve(), json.loads(line))))
